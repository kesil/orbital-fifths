(function (global) {
  'use strict';

  var NS = (global.OrbitalFifths = global.OrbitalFifths || {});
  var Theory = NS.Theory;
  var Audio = NS.Audio;

  var STEPS_PER_BAR = 8;
  var rollFocusPos = null;
  var pianoFocusMidi = null;

  var PIANO_KEY_BINDINGS = [
    { key: 'a', offset: 0, label: 'A' },
    { key: 'w', offset: 1, label: 'W' },
    { key: 's', offset: 2, label: 'S' },
    { key: 'e', offset: 3, label: 'E' },
    { key: 'd', offset: 4, label: 'D' },
    { key: 'f', offset: 5, label: 'F' },
    { key: 't', offset: 6, label: 'T' },
    { key: 'g', offset: 7, label: 'G' },
    { key: 'y', offset: 8, label: 'Y' },
    { key: 'h', offset: 9, label: 'H' },
    { key: 'u', offset: 10, label: 'U' },
    { key: 'j', offset: 11, label: 'J' },
    { key: 'k', offset: 12, label: 'K' },
    { key: 'o', offset: 13, label: 'O' },
    { key: 'l', offset: 14, label: 'L' },
    { key: 'p', offset: 15, label: 'P' },
    { key: ';', offset: 16, label: ';' },
    { key: '\'', offset: 17, label: '\'' }
  ];

  var BLACK_PCS = { 1: true, 3: true, 6: true, 8: true, 10: true };

  function setTipAttrs(el, tip) {
    if (!el || !tip) return;
    if (tip.title) el.setAttribute('data-tip-title', tip.title);
    if (tip.badge) el.setAttribute('data-tip-badge', tip.badge);
    if (tip.tone) el.setAttribute('data-tip-tone', tip.tone);
    if (tip.body) el.setAttribute('data-tip-body', tip.body);
    if (tip.meta) el.setAttribute('data-tip-meta', tip.meta);
    if (tip.hint) el.setAttribute('data-tip-hint', tip.hint);
  }

  function isBlackPc(pc) {
    return Boolean(BLACK_PCS[Theory.mod12(pc)]);
  }

  function midiLabel(midi, preferFlats) {
    var pc = Theory.mod12(midi);
    var oct = Math.floor(midi / 12) - 1;
    return Theory.getNoteName(pc, preferFlats) + oct;
  }

  function getScaleDegreeLabel(pc, tonicPc, modeKey) {
    var mode = Theory.MODES[modeKey] || Theory.MODES.major;
    var rel = Theory.mod12(pc - tonicPc);
    var idx = mode.scale.indexOf(rel);
    return idx !== -1 ? String(idx + 1) : '';
  }

  function getRangeBounds(octaveShift) {
    var shift = (octaveShift || 0) * 12;
    return {
      lowMidi: 60 + shift,  // C4 default
      highMidi: 76 + shift  // E5 default (17 rows)
    };
  }

  function closestMidiWithPc(targetPc, nearMidi, lowMidi, highMidi) {
    var best = null;
    var bestDist = 999;
    for (var m = lowMidi; m <= highMidi; m++) {
      if (Theory.mod12(m) === Theory.mod12(targetPc)) {
        var d = Math.abs(m - nearMidi);
        if (d < bestDist) {
          bestDist = d;
          best = m;
        }
      }
    }
    return best !== null ? best : Math.max(lowMidi, Math.min(highMidi, nearMidi));
  }

  function pickClosestInPool(pool, targetMidi) {
    if (!pool || pool.length === 0) return targetMidi;
    var pick = pool[0];
    var bestD = 999;
    for (var z = 0; z < pool.length; z++) {
      var dist = Math.abs(pool[z] - targetMidi);
      if (dist < bestD) {
        bestD = dist;
        pick = pool[z];
      }
    }
    return pick;
  }

  function buildLocalScalePcs(chordObj, scalePcs, modeKey) {
    var base = Array.isArray(scalePcs) ? scalePcs.slice() : [0, 2, 4, 5, 7, 9, 11];
    if (!chordObj || !Array.isArray(chordObj.chordTonePcs) || chordObj.chordTonePcs.length === 0) {
      return base;
    }
    var cTones = chordObj.chordTonePcs;
    for (var i = 0; i < cTones.length; i++) {
      var ct = Theory.mod12(cTones[i]);
      if (base.indexOf(ct) !== -1) continue;
      var replacedIdx = -1;
      // Pass 1: replace a chromatic neighbor that already clashes with the chord (e.g. A -> Ab on Fm, B -> Bb on C7)
      for (var j = 0; j < base.length; j++) {
        var cur = base[j];
        if (cTones.indexOf(cur) !== -1) continue;
        if ((Theory.mod12(cur - ct) === 1 || Theory.mod12(ct - cur) === 1) && !isSafeTensionForChord(cur, chordObj, modeKey)) {
          replacedIdx = j;
          break;
        }
      }
      // Pass 2: fallback to any non-chord +/-1 semitone neighbor
      if (replacedIdx === -1) {
        for (var j2 = 0; j2 < base.length; j2++) {
          var cur2 = base[j2];
          if (cTones.indexOf(cur2) !== -1) continue;
          if (Theory.mod12(cur2 - ct) === 1 || Theory.mod12(ct - cur2) === 1) {
            replacedIdx = j2;
            break;
          }
        }
      }
      if (replacedIdx !== -1) base[replacedIdx] = ct;
      else base.push(ct);
    }
    return base;
  }

  function isSafeTensionForChord(pc, chordObj, modeKey) {
    var p = Theory.mod12(pc);
    if (!chordObj || !Array.isArray(chordObj.chordTonePcs) || chordObj.chordTonePcs.length === 0) {
      return true;
    }
    var tones = chordObj.chordTonePcs;
    if (tones.indexOf(p) !== -1) return true;

    // Avoid harsh minor-2nd / b9 rub a semitone above any active chord tone
    for (var i = 0; i < tones.length; i++) {
      if (Theory.mod12(p - tones[i]) === 1) return false;
    }
    // Suspended 4th chords omit the 3rd cleanly; avoid m3/M3 clashing against the sus4
    if (chordObj.ext === 'sus4' || chordObj.ext === '7sus4') {
      if (p === Theory.mod12(chordObj.rootPc + 3) || p === Theory.mod12(chordObj.rootPc + 4)) return false;
    } else if (chordObj.ext !== '5') {
      // Avoid split-3rd clash (minor 3rd over major triad, or major 3rd over minor/dim triad)
      if (chordObj.baseQuality === 'maj' && p === Theory.mod12(chordObj.rootPc + 3)) return false;
      if ((chordObj.baseQuality === 'min' || chordObj.baseQuality === 'dim') && p === Theory.mod12(chordObj.rootPc + 4)) return false;
    }
    // Avoid major-7th clash on minor, diminished, or dominant-7th chords
    var hasDom7 = tones.indexOf(Theory.mod12(chordObj.rootPc + 10)) !== -1;
    if ((chordObj.baseQuality === 'min' || chordObj.baseQuality === 'dim' || hasDom7) && p === Theory.mod12(chordObj.rootPc + 11)) {
      return false;
    }
    // Avoid exposed #11 tritone outside Lydian mode
    if (modeKey !== 'lydian' && p === Theory.mod12(chordObj.rootPc + 6)) return false;
    return true;
  }

  function scaleFitForChords(tonicPc, modeKey, chordList) {
    var sc = Theory.getScalePcs(tonicPc, modeKey);
    var inScale = 0;
    var total = 0;
    for (var i = 0; i < chordList.length; i++) {
      var tones = chordList[i].chordTonePcs;
      for (var j = 0; j < tones.length; j++) {
        total++;
        if (sc.indexOf(Theory.mod12(tones[j])) !== -1) inScale++;
      }
    }
    return total ? inScale / total : 1;
  }

  // The melody must follow the chords that actually sound, not a stale UI key.
  // Keep the user's key/mode when the progression fits it; otherwise use the key detected from the chords.
  function resolveHarmonicKey(chords, keyInfo) {
    var tonicPc = keyInfo && typeof keyInfo.tonicPc === 'number' ? Theory.mod12(keyInfo.tonicPc) : 0;
    var modeKey = keyInfo && keyInfo.modeKey ? keyInfo.modeKey : 'major';
    var list = (chords || []).map(function (c) {
      return typeof c === 'string' ? Theory.parseChord(c) : c;
    }).filter(function (c) {
      return c && Array.isArray(c.chordTonePcs) && c.chordTonePcs.length > 0;
    });
    if (list.length === 0 || !Theory.detectKeyFromChords) {
      return { tonicPc: tonicPc, modeKey: modeKey };
    }
    var curFit = scaleFitForChords(tonicPc, modeKey, list);
    if (curFit >= 0.999) return { tonicPc: tonicPc, modeKey: modeKey };
    var det = Theory.detectKeyFromChords(list);
    if (det && typeof det.tonicPc === 'number') {
      var detFit = scaleFitForChords(det.tonicPc, det.modeKey || 'major', list);
      if (detFit > curFit + 0.0001) {
        return { tonicPc: Theory.mod12(det.tonicPc), modeKey: det.modeKey || 'major' };
      }
    }
    return { tonicPc: tonicPc, modeKey: modeKey };
  }

  // Locate the chord slot sounding at an eighth-step (wrapping when the melody is longer than the progression)
  function chordSlotAtStep(layout, step, chordCount) {
    var total = layout && layout.items && layout.items.length
      ? layout.items[layout.items.length - 1].endEighth
      : Math.max(1, chordCount) * STEPS_PER_BAR;
    var base = Math.floor(step / total) * total;
    var local = step - base;
    if (layout && layout.items && layout.items.length && Theory.findChordIndexAtEighth) {
      var idx = Theory.findChordIndexAtEighth(layout, local);
      var it = layout.items[idx];
      return { idx: idx, start: base + it.startEighth, end: base + it.endEighth };
    }
    var bar = Math.floor(local / STEPS_PER_BAR);
    return { idx: bar % Math.max(1, chordCount), start: base + bar * STEPS_PER_BAR, end: base + (bar + 1) * STEPS_PER_BAR };
  }

  // A pitch that rubs against the chord: unsafe tension, or a long-held note a semitone under a chord tone (sour maj7 on triads).
  function isRubAgainstChord(pc, chordObj, modeKey, heldSteps) {
    if (!chordObj || !Array.isArray(chordObj.chordTonePcs) || chordObj.chordTonePcs.length === 0) return false;
    var tones = chordObj.chordTonePcs;
    var p = Theory.mod12(pc);
    if (tones.indexOf(p) !== -1) return false;
    if (!isSafeTensionForChord(p, chordObj, modeKey)) return true;
    if (heldSteps >= 2) {
      for (var i = 0; i < tones.length; i++) {
        if (Theory.mod12(tones[i] - p) === 1) return true;
      }
    }
    return false;
  }

  // Final consonance pass: re-voice any note that clashes with the chord under it and
  // cut sustains that would ring into a following chord they clash with.
  function polishMelodyConsonance(notes, chords, chordBeats, keyInfo, octaveShift) {
    if (!Array.isArray(notes) || notes.length === 0 || !chords || chords.length === 0) return notes || [];
    var chordObjs = chords.map(function (c) { return typeof c === 'string' ? Theory.parseChord(c) : c; });
    if (chordObjs.some(function (c) { return !c; })) return notes;
    var hk = resolveHarmonicKey(chordObjs, keyInfo);
    var scalePcs = Theory.getScalePcs(hk.tonicPc, hk.modeKey);
    var layout = Theory.getChordStepLayout ? Theory.getChordStepLayout(chordObjs.length, chordBeats) : null;
    var bounds = getRangeBounds(octaveShift);
    var lowMidi = bounds.lowMidi;
    var highMidi = bounds.highMidi;
    for (var b = 0; b < notes.length; b++) {
      if (notes[b].midi < lowMidi) lowMidi = Math.max(36, notes[b].midi);
      if (notes[b].midi > highMidi) highMidi = Math.min(96, notes[b].midi);
    }
    var sorted = notes.map(function (n) { return Object.assign({}, n); }).sort(function (a, b) { return a.step - b.step; });
    for (var i = 0; i < sorted.length; i++) {
      var n = sorted[i];
      var len = Math.max(1, n.len || 1);
      var slot = chordSlotAtStep(layout, n.step, chordObjs.length);
      var ch = chordObjs[slot.idx % chordObjs.length];
      var chordEnd = slot.end;
      var heldInChord = Math.min(len, chordEnd - n.step);
      if (isRubAgainstChord(n.midi, ch, hk.modeKey, heldInChord)) {
        var info = getCandidatePitchesForStep(ch, scalePcs, lowMidi, highMidi, hk.tonicPc, hk.modeKey);
        var isStrong = n.step === slot.start || n.step % 4 === 0 || heldInChord >= 2;
        var pool = (isStrong ? info.chordMidis : info.pentMidis).filter(function (m) {
          return !isRubAgainstChord(m, ch, hk.modeKey, heldInChord);
        });
        if (pool.length === 0) pool = info.chordMidis;
        n.midi = pickClosestInPool(pool, n.midi);
      }
      // Never let a sustain ring into a following chord it clashes with
      var end = n.step + len;
      if (end > chordEnd) {
        var nextSlot = chordSlotAtStep(layout, chordEnd, chordObjs.length);
        var nextCh = chordObjs[nextSlot.idx % chordObjs.length];
        if (isRubAgainstChord(n.midi, nextCh, hk.modeKey, end - chordEnd)) {
          len = Math.max(1, chordEnd - n.step);
        }
      }
      n.len = len;
    }
    return sorted;
  }

  function isSectionHarmonyEnabled(sec, globalHarmonyVoice) {
    if (sec && sec.harmonyBoost === 'on') return true;
    if (sec && sec.harmonyBoost === 'off') return false;
    return Boolean(globalHarmonyVoice);
  }

  // Shared subtle backing harmony rule used by live playback, WAV export, and MIDI export:
  // - Only harmonizes held notes (quarter-note or longer: len >= 2 on the 8th-note grid), skipping quick 8th passing notes
  // - Uses the chords' real key (resolveHarmonicKey) rather than a stale UI key
  // - Guards against held-note semitone rubs and chord-boundary clash overhangs
  // - Scales velocity to ~35% of the lead note so the backing voice supports rather than competes
  function buildSubtleHarmonyNotes(melodyNotes, chords, chordBeats, keyInfo, opts) {
    if (!Array.isArray(melodyNotes) || melodyNotes.length === 0 || !Theory || !Theory.getDiatonicHarmonyMidi) {
      return [];
    }
    var chordObjs = (chords || []).map(function (c) {
      return typeof c === 'string' ? Theory.parseChord(c) : c;
    }).filter(Boolean);
    var hk = resolveHarmonicKey(chordObjs, keyInfo);
    var scalePcs = Theory.getScalePcs(hk.tonicPc, hk.modeKey);
    var layout = (Theory.getChordStepLayout && chordObjs.length > 0)
      ? Theory.getChordStepLayout(chordObjs.length, chordBeats)
      : null;
    var maxSteps = (opts && typeof opts.maxSteps === 'number' && opts.maxSteps > 0)
      ? opts.maxSteps
      : (layout ? layout.totalEighthSteps : 0);

    var out = [];
    for (var i = 0; i < melodyNotes.length; i++) {
      var n = melodyNotes[i];
      if (!n || typeof n.step !== 'number' || typeof n.midi !== 'number') continue;
      if (maxSteps > 0 && n.step >= maxSteps) continue;
      var rawLen = Math.max(1, Math.round(Number(n.len) || 1));
      var effLen = maxSteps > 0 ? Math.min(rawLen, maxSteps - n.step) : rawLen;
      if (effLen < 2) continue;

      var slot = chordObjs.length > 0 ? chordSlotAtStep(layout, n.step, chordObjs.length) : null;
      var ch = slot ? chordObjs[slot.idx % chordObjs.length] : null;
      var cSym = ch ? (ch.normalizedSymbol || ch.symbol || '') : '';
      var hMidi = Theory.getDiatonicHarmonyMidi(n.midi, 2, hk.tonicPc, hk.modeKey, cSym);

      if (ch && slot) {
        var heldInChord = Math.min(effLen, slot.end - n.step);
        if (isRubAgainstChord(hMidi, ch, hk.modeKey, heldInChord)) {
          var lowH = Math.max(36, n.midi - 12);
          var highH = Math.min(96, n.midi + 12);
          var info = getCandidatePitchesForStep(ch, scalePcs, lowH, highH, hk.tonicPc, hk.modeKey);
          var safeChord = info.chordMidis.filter(function (m) {
            return Theory.mod12(m) !== Theory.mod12(n.midi) && Math.abs(m - n.midi) >= 2;
          });
          var aboveChord = safeChord.filter(function (m) { return m > n.midi; });
          if (aboveChord.length > 0) hMidi = pickClosestInPool(aboveChord, hMidi);
          else if (safeChord.length > 0) hMidi = pickClosestInPool(safeChord, hMidi);
        }
        var endStep = n.step + effLen;
        if (endStep > slot.end) {
          var nextSlot = chordSlotAtStep(layout, slot.end, chordObjs.length);
          var nextCh = chordObjs[nextSlot.idx % chordObjs.length];
          if (isRubAgainstChord(hMidi, nextCh, hk.modeKey, endStep - slot.end)) {
            effLen = Math.max(1, slot.end - n.step);
            if (effLen < 2) continue;
          }
        }
      }

      var baseVel = (typeof n.vel === 'number' && Number.isFinite(n.vel)) ? n.vel : 0.82;
      out.push({
        step: n.step,
        midi: Math.max(36, Math.min(96, hMidi)),
        len: effLen,
        vel: Math.max(0.10, Math.min(0.42, baseVel * 0.35))
      });
    }
    return out;
  }

  function getCandidatePitchesForStep(chordObj, scalePcs, lowMidi, highMidi, tonicPc, modeKey) {
    var chordPcs = (chordObj && chordObj.chordTonePcs && chordObj.chordTonePcs.length) ? chordObj.chordTonePcs : scalePcs;
    var localScalePcs = buildLocalScalePcs(chordObj, scalePcs, modeKey);
    var isMinorFlavor = modeKey === 'minor' || modeKey === 'dorian' || modeKey === 'phrygian';
    var pentIntervals = isMinorFlavor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
    var keyPentPcs = pentIntervals.map(function (iv) { return Theory.mod12((tonicPc || 0) + iv); });
    var rawPentSet = {};
    for (var kp = 0; kp < keyPentPcs.length; kp++) {
      if (localScalePcs.indexOf(keyPentPcs[kp]) !== -1) {
        rawPentSet[keyPentPcs[kp]] = true;
      }
    }
    for (var cp = 0; cp < chordPcs.length; cp++) {
      rawPentSet[Theory.mod12(chordPcs[cp])] = true;
    }

    var chordMidis = [];
    var pentMidis = [];
    var scaleMidis = [];
    for (var m = lowMidi; m <= highMidi; m++) {
      var pc = Theory.mod12(m);
      var inChord = chordPcs.indexOf(pc) !== -1;
      var safeForChord = isSafeTensionForChord(pc, chordObj, modeKey);
      if (inChord) chordMidis.push(m);
      if (rawPentSet[pc] && safeForChord) pentMidis.push(m);
      if (localScalePcs.indexOf(pc) !== -1 && safeForChord) scaleMidis.push(m);
    }
    var safeChordMidis = chordMidis.length ? chordMidis : (scaleMidis.length ? scaleMidis : [lowMidi + 7]);
    return {
      chordMidis: safeChordMidis,
      pentMidis: pentMidis.length ? pentMidis : safeChordMidis,
      scaleMidis: scaleMidis.length ? scaleMidis : safeChordMidis
    };
  }

  function pickCadenceMidi(lastChord, info, tonicPc, targetMidi, lowMidi, highMidi) {
    var tPc = Theory.mod12(tonicPc || 0);
    if (lastChord && lastChord.chordTonePcs && lastChord.chordTonePcs.indexOf(tPc) !== -1) {
      var hasTonicInRange = false;
      for (var m = lowMidi; m <= highMidi; m++) {
        if (Theory.mod12(m) === tPc) {
          hasTonicInRange = true;
          break;
        }
      }
      if (hasTonicInRange) {
        return closestMidiWithPc(tPc, targetMidi, lowMidi, highMidi);
      }
    }
    return pickClosestInPool(info && info.chordMidis ? info.chordMidis : [targetMidi], targetMidi);
  }

  function normalizeSectionMelody(sec) {
    if (!sec) return;
    if (!Array.isArray(sec.melodyNotes)) {
      sec.melodyNotes = [];
      sec.melodyGrid = STEPS_PER_BAR;
      return;
    }
    var shouldDoubleLegacy = (sec.melodyGrid !== undefined && sec.melodyGrid !== null && sec.melodyGrid !== STEPS_PER_BAR);
    var cleaned = [];
    for (var i = 0; i < sec.melodyNotes.length; i++) {
      var n = sec.melodyNotes[i];
      if (!n || typeof n !== 'object') continue;
      var rawMidi = Number(n.midi);
      var rawStep = Number(n.step);
      if (!Number.isFinite(rawMidi) || !Number.isFinite(rawStep)) continue;
      var rawLen = Number(n.len);
      var rawVel = Number(n.vel);
      var stepVal = Math.max(0, Math.round(rawStep) * (shouldDoubleLegacy ? 2 : 1));
      var lenVal = Math.max(1, Math.min(32, (Number.isFinite(rawLen) ? Math.round(rawLen) : 1) * (shouldDoubleLegacy ? 2 : 1)));
      cleaned.push({
        step: stepVal,
        midi: Math.max(24, Math.min(108, Math.round(rawMidi))),
        len: lenVal,
        vel: Number.isFinite(rawVel) ? Math.max(0.05, Math.min(1.0, rawVel)) : 0.84
      });
    }
    sec.melodyNotes = cleaned;
    sec.melodyGrid = STEPS_PER_BAR;
  }

  function remapNotesToChordLayout(rawNotes, chords, scalePcs, lowMidi, highMidi, tonicPc, modeKey, chordBeats) {
    if (!chordBeats || !chords || chords.length === 0) return rawNotes;
    var layout = Theory.getChordStepLayout ? Theory.getChordStepLayout(chords.length, chordBeats) : null;
    if (!layout) return rawNotes;
    var out = [];
    for (var b = 0; b < layout.items.length; b++) {
      var it = layout.items[b];
      var srcStart = b * 8;
      var srcEnd = srcStart + 8;
      var barNotes = rawNotes.filter(function (n) { return n.step >= srcStart && n.step < srcEnd; });
      if (it.eighthSteps === 8) {
        for (var k0 = 0; k0 < barNotes.length; k0++) {
          var n0 = barNotes[k0];
          out.push({ step: it.startEighth + (n0.step - srcStart), midi: n0.midi, len: Math.min(it.eighthSteps - (n0.step - srcStart), n0.len || 1), vel: n0.vel });
        }
      } else if (it.eighthSteps < 8) {
        // Compress cleanly onto 2-beat (4-step) split bars
        for (var k1 = 0; k1 < barNotes.length; k1++) {
          var rel = barNotes[k1].step - srcStart;
          var scaledOff = Math.round((rel * it.eighthSteps) / 8);
          if (scaledOff >= it.eighthSteps) continue;
          var targetStep = it.startEighth + scaledOff;
          if (out.some(function (x) { return x.step === targetStep; })) continue;
          var dur = Math.max(1, Math.min(it.eighthSteps - scaledOff, Math.round(((barNotes[k1].len || 1) * it.eighthSteps) / 8)));
          out.push({ step: targetStep, midi: barNotes[k1].midi, len: dur, vel: barNotes[k1].vel });
        }
      } else {
        // 8-beat sustained chord: keep exact 8th-note grid speed in bar 1 and tile/echo phrase tail into bar 2
        for (var rep = 0; rep * 8 < it.eighthSteps; rep++) {
          var sliceBase = it.startEighth + rep * 8;
          for (var k2 = 0; k2 < barNotes.length; k2++) {
            var off2 = barNotes[k2].step - srcStart;
            if (rep === 1 && off2 >= 6) continue;
            var st2 = sliceBase + off2;
            if (st2 >= it.endEighth) continue;
            out.push({ step: st2, midi: barNotes[k2].midi, len: Math.min(it.endEighth - st2, barNotes[k2].len || 1), vel: rep === 0 ? barNotes[k2].vel : Math.max(0.65, (barNotes[k2].vel || 0.8) - 0.08) });
          }
        }
      }
    }
    return out;
  }

  function generateMelody(style, chords, keyInfo, octaveShift, chordBeats, variationSeed) {
    var hk = resolveHarmonicKey(chords, keyInfo);
    var resultNotes = generateMelodyCore(style, chords, hk, octaveShift, variationSeed);
    if (chordBeats && chords && chords.length > 0 && chordBeats.some(function (b) { return b && b !== 4; })) {
      var bounds = getRangeBounds(octaveShift);
      resultNotes = remapNotesToChordLayout(resultNotes, chords, Theory.getScalePcs(hk.tonicPc, hk.modeKey), bounds.lowMidi, bounds.highMidi, hk.tonicPc, hk.modeKey, chordBeats);
    }
    return polishMelodyConsonance(resultNotes, chords, chordBeats, hk, octaveShift);
  }

  function generateMelodyCore(style, chords, keyInfo, octaveShift, variationSeed) {
    var seed = Math.max(0, Math.floor(Number(variationSeed) || 0));
    var bounds = getRangeBounds(octaveShift);
    var lowMidi = bounds.lowMidi;
    var highMidi = bounds.highMidi;
    var numBars = Math.max(4, chords ? chords.length : 0);
    var totalSteps = numBars * STEPS_PER_BAR;
    var tonicPc = keyInfo ? keyInfo.tonicPc : 0;
    var modeKey = keyInfo ? keyInfo.modeKey : 'major';
    var scalePcs = Theory.getScalePcs(tonicPc, modeKey);

    var activeChords = [];
    for (var b = 0; b < numBars; b++) {
      if (chords && chords.length > 0) {
        activeChords.push(chords[b % chords.length]);
      } else {
        activeChords.push(Theory.parseChord(Theory.getNoteName(tonicPc, false)));
      }
    }

    var notes = [];
    var bar0Info = getCandidatePitchesForStep(activeChords[0], scalePcs, lowMidi, highMidi, tonicPc, modeKey);
    var prevMidi = pickClosestInPool(bar0Info.chordMidis, lowMidi + 9);

    if (style === 'arpeggio') {
      var arpPats = [
        [0, 1, 2, -1, 2, 1, 0, 2],
        [0, 2, 1, -1, 2, 0, 1, 2],
        [1, 0, 2, -1, 1, 2, 0, 1]
      ];
      var pat = arpPats[seed % arpPats.length];
      for (var bar = 0; bar < numBars; bar++) {
        var arpCh = activeChords[bar];
        var arpInfo = getCandidatePitchesForStep(arpCh, scalePcs, lowMidi, highMidi, tonicPc, modeKey);
        var upperCands = arpInfo.chordMidis.filter(function (m) { return m >= lowMidi + 4; });
        var cands = upperCands.length >= 2 ? upperCands : arpInfo.chordMidis;
        var add9Pc = Theory.mod12(arpCh.rootPc + 2);
        var add9Safe = isSafeTensionForChord(add9Pc, arpCh, modeKey) && arpInfo.scaleMidis.some(function (m) { return Theory.mod12(m) === add9Pc; });
        var add9Target = (cands[2] || cands[1] || cands[0] || lowMidi + 7) + 2;
        var add9 = add9Safe
          ? closestMidiWithPc(add9Pc, add9Target, lowMidi, highMidi)
          : pickClosestInPool(arpInfo.pentMidis.filter(function (m) { return m !== cands[0]; }), add9Target);
        for (var s = 0; s < 8; s++) {
          var pitch = pat[s] === -1 ? add9 : cands[pat[s] % cands.length];
          notes.push({ step: bar * 8 + s, midi: pitch, len: 1, vel: (s % 2 === 0) ? 0.88 : 0.72 });
        }
      }
      return notes;
    }

    if (style === 'lyrical') {
      var lowMid = lowMidi + 4;
      var midCeiling = highMidi - 1;
      var l0Info = getCandidatePitchesForStep(activeChords[0], scalePcs, lowMid, midCeiling, tonicPc, modeKey);
      prevMidi = pickClosestInPool(l0Info.chordMidis, lowMidi + 9 + (seed % 3));
      for (var lb = 0; lb < numBars; lb++) {
        var lInfo = getCandidatePitchesForStep(activeChords[lb], scalePcs, lowMid, midCeiling, tonicPc, modeKey);
        var stepPattern = lb % 2 === 0
          ? (seed % 2 === 1 ? [0, 2, 4, 6] : [0, 2, 3, 5])
          : [0, 2, 4];
        for (var idx = 0; idx < stepPattern.length; idx++) {
          var st = stepPattern[idx];
          var pool = (st === 0 || st === 4) ? lInfo.chordMidis : lInfo.scaleMidis;
          var chosen = pool[0];
          var bestScore = 999;
          for (var p = 0; p < pool.length; p++) {
            var diff = Math.abs(pool[p] - prevMidi);
            var penalty = diff === 0 ? 2.2 : (diff <= 3 ? diff : diff * 1.9);
            if (penalty < bestScore) {
              bestScore = penalty;
              chosen = pool[p];
            }
          }
          if (lb === numBars - 1 && idx === stepPattern.length - 1) {
            chosen = pickCadenceMidi(activeChords[lb], lInfo, tonicPc, chosen, lowMid, midCeiling);
          }
          var nextOff = (idx === stepPattern.length - 1) ? 7 : stepPattern[idx + 1];
          var dur = Math.max(1, Math.min(4, nextOff - st));
          notes.push({ step: lb * 8 + st, midi: chosen, len: dur, vel: st === 0 ? 0.88 : 0.76 });
          prevMidi = chosen;
        }
      }
      return notes;
    }

    if (style === 'soul') {
      var soulAnchor = lowMidi + 10 + ((seed % 3) - 1) * 2;
      for (var sb = 0; sb < numBars; sb++) {
        var ch = activeChords[sb];
        var sInfo = getCandidatePitchesForStep(ch, scalePcs, lowMidi, highMidi, tonicPc, modeKey);
        var cTone = pickClosestInPool(sInfo.chordMidis, sb === 0 ? soulAnchor : prevMidi);
        var ninthPc = Theory.mod12(ch.rootPc + 2);
        var ninthSafe = sInfo.scaleMidis.some(function (m) { return Theory.mod12(m) === ninthPc; });
        var ninthMidi = ninthSafe
          ? closestMidiWithPc(ninthPc, cTone + 2, lowMidi, highMidi)
          : pickClosestInPool(sInfo.pentMidis, cTone + 2);

        var hasMaj7Ch = ch.chordTonePcs && ch.chordTonePcs.indexOf(Theory.mod12(ch.rootPc + 11)) !== -1;
        var hasDom7Ch = ch.chordTonePcs && ch.chordTonePcs.indexOf(Theory.mod12(ch.rootPc + 10)) !== -1;
        var sixthPc = Theory.mod12(ch.rootPc + 9);
        var min7Pc = Theory.mod12(ch.rootPc + 10);
        var seventhMidi;
        if (hasMaj7Ch) {
          seventhMidi = closestMidiWithPc(ch.rootPc + 11, cTone - 1, lowMidi, highMidi);
        } else if (hasDom7Ch) {
          seventhMidi = closestMidiWithPc(min7Pc, cTone - 2, lowMidi, highMidi);
        } else if (ch.baseQuality === 'maj' && sInfo.scaleMidis.some(function (m) { return Theory.mod12(m) === sixthPc; })) {
          seventhMidi = closestMidiWithPc(sixthPc, cTone - 2, lowMidi, highMidi);
        } else if (ch.baseQuality === 'min' && sInfo.scaleMidis.some(function (m) { return Theory.mod12(m) === min7Pc; })) {
          seventhMidi = closestMidiWithPc(min7Pc, cTone - 2, lowMidi, highMidi);
        } else {
          seventhMidi = pickClosestInPool(sInfo.chordMidis, cTone - 2);
        }

        var turnStep = sb === numBars - 1
          ? pickCadenceMidi(ch, sInfo, tonicPc, cTone, lowMidi, highMidi)
          : pickClosestInPool(sInfo.pentMidis, cTone + 2);
        var slots = sb % 2 === 0
          ? [
              { offset: 0, midi: cTone, len: 2, vel: 0.88 },
              { offset: 2, midi: ninthMidi, len: 1, vel: 0.80 },
              { offset: 3, midi: turnStep, len: 2, vel: 0.84 },
              { offset: 6, midi: seventhMidi, len: 2, vel: 0.78 }
            ]
          : [
              { offset: 0, midi: cTone, len: 2, vel: 0.86 },
              { offset: 3, midi: seventhMidi, len: 2, vel: 0.82 },
              { offset: 5, midi: turnStep, len: 2, vel: 0.79 }
            ];
        for (var k = 0; k < slots.length; k++) {
          notes.push({ step: sb * 8 + slots[k].offset, midi: slots[k].midi, len: slots[k].len, vel: slots[k].vel });
          prevMidi = slots[k].midi;
        }
      }
      return notes;
    }

    if (style === 'tresillo') {
      // Classic 3-3-2 eighth-note pop bounce (0, 3, 6) grounded cleanly to each bar's chord
      var trefBase = lowMidi + 10 + (seed % 3);
      for (var tb = 0; tb < numBars; tb++) {
        var tCh = activeChords[tb];
        var tInfo = getCandidatePitchesForStep(tCh, scalePcs, lowMidi, highMidi, tonicPc, modeKey);
        var rootHigh = pickClosestInPool(tInfo.chordMidis, trefBase);
        var fifthHigh = pickClosestInPool(tInfo.chordMidis, trefBase + 3);
        var tNinthPc = Theory.mod12(tCh.rootPc + 2);
        var ninthOk = tInfo.scaleMidis.some(function (m) { return Theory.mod12(m) === tNinthPc; });
        var ninthTarget = ninthOk
          ? closestMidiWithPc(tNinthPc, trefBase + 2, lowMidi, highMidi)
          : pickClosestInPool(tInfo.pentMidis, trefBase + 2);
        var patternSteps = (tb === numBars - 1) ? [0, 3, 4] : [0, 3, 6];
        var cadenceNote = pickCadenceMidi(tCh, tInfo, tonicPc, trefBase, lowMidi, highMidi);
        var evenPool = seed % 3 === 1
          ? [fifthHigh, ninthTarget, rootHigh]
          : (seed % 3 === 2 ? [rootHigh, pickClosestInPool(tInfo.pentMidis, trefBase - 2), fifthHigh] : [rootHigh, ninthTarget, fifthHigh]);
        var targets = (tb === numBars - 1)
          ? [pickClosestInPool(tInfo.chordMidis, trefBase), ninthTarget, cadenceNote]
          : (tb % 2 === 0 ? evenPool : [pickClosestInPool(tInfo.chordMidis, prevMidi), fifthHigh, ninthTarget]);

        for (var ti = 0; ti < patternSteps.length; ti++) {
          var stepOff = patternSteps[ti];
          var durLen = (tb === numBars - 1 && ti === patternSteps.length - 1) ? 3 : (ti === patternSteps.length - 1 ? 2 : Math.max(1, patternSteps[ti + 1] - stepOff));
          notes.push({
            step: tb * 8 + stepOff,
            midi: targets[ti],
            len: durLen,
            vel: ti === 0 ? 0.9 : 0.8
          });
          prevMidi = targets[ti];
        }
      }
      return notes;
    }

    if (style === 'pedalAnthem') {
      // One-note hypnotic pedal motif (5 or 1) that inflects smoothly on non-diatonic chords + mode-true Bar 3 lift
      var anchorFive = closestMidiWithPc(tonicPc + 7, lowMidi + 10, lowMidi, highMidi);
      var anchorTonic = closestMidiWithPc(tonicPc, lowMidi + 12, lowMidi, highMidi);
      var mediantPc = Theory.mod12(tonicPc + (scalePcs.length > 2 ? Theory.mod12(scalePcs[2] - tonicPc) : 4));
      var aboveAnchorMidis = [];
      for (var lm = anchorFive + 1; lm <= highMidi; lm++) {
        var lmPc = Theory.mod12(lm);
        var lmRel = Theory.mod12(lmPc - tonicPc);
        if (scalePcs.indexOf(lmPc) !== -1 && lmRel !== 1) {
          aboveAnchorMidis.push(lm);
        }
      }
      var mediantAbove = aboveAnchorMidis.filter(function (m) { return Theory.mod12(m) === mediantPc; });
      var liftPitch = mediantAbove.length
        ? mediantAbove[0]
        : (aboveAnchorMidis.length ? aboveAnchorMidis[Math.min(1, aboveAnchorMidis.length - 1)] : Math.min(highMidi, anchorFive + 3));

      var pedalRhythms = [
        [0, 2, 3, 5, 6],
        [0, 2, 4, 6],
        [0, 1, 3, 5, 6]
      ];
      var normPat = pedalRhythms[seed % pedalRhythms.length];

      for (var hb = 0; hb < numBars; hb++) {
        var hCh = activeChords[hb];
        var hInfo = getCandidatePitchesForStep(hCh, scalePcs, lowMidi, highMidi, tonicPc, modeKey);
        var rawPedal = (seed % 3 === 2) ? anchorTonic : anchorFive;
        // A repeated pedal behaves like a sustained note: it must not sit a semitone under a chord tone (e.g. E over F)
        var pedalSafe = hInfo.scaleMidis.indexOf(rawPedal) !== -1 && !isRubAgainstChord(rawPedal, hCh, modeKey, 2);
        var barPedal = pedalSafe ? rawPedal : pickClosestInPool(hInfo.chordMidis, rawPedal);
        var barLift = hInfo.scaleMidis.indexOf(liftPitch) !== -1 ? liftPitch : pickClosestInPool(hInfo.pentMidis, liftPitch);
        var hPat = (hb % 4 === 3) ? [0, 2, 4] : normPat;
        for (var hi = 0; hi < hPat.length; hi++) {
          var hStep = hPat[hi];
          var hPitch;
          if (hb % 4 === 2) {
            hPitch = (hi === 2 || hi === 3) ? barLift : pickClosestInPool(hInfo.pentMidis, barPedal + 2);
          } else if (hb % 4 === 3 && hi === hPat.length - 1) {
            hPitch = pickCadenceMidi(hCh, hInfo, tonicPc, barPedal - 2, lowMidi, highMidi);
          } else {
            hPitch = (hi === hPat.length - 1) ? pickClosestInPool(hInfo.chordMidis, barPedal) : barPedal;
          }
          var hLen = (hb % 4 === 3 && hi === hPat.length - 1) ? 3 : 1;
          notes.push({ step: hb * 8 + hStep, midi: hPitch, len: hLen, vel: hi === 0 ? 0.9 : 0.78 });
        }
      }
      return notes;
    }

    if (style === 'callResponse') {
      // Bars 1 & 3 syncopated call; Bars 2 & 4 held vocal sigh response
      var crOffset = (seed % 3) * 2;
      for (var cb = 0; cb < numBars; cb++) {
        var crCh = activeChords[cb];
        var cInfo = getCandidatePitchesForStep(crCh, scalePcs, lowMidi, highMidi, tonicPc, modeKey);
        if (cb % 2 === 0) {
          var callSteps = seed % 2 === 1 ? [0, 2, 3, 5] : [0, 1, 3, 4];
          var baseP = pickClosestInPool(cInfo.chordMidis, lowMidi + 9 + (seed % 3));
          var callTargets = [baseP, pickClosestInPool(cInfo.pentMidis, baseP + 2), pickClosestInPool(cInfo.pentMidis, baseP + 4 - crOffset * 0.5), baseP];
          for (var ci = 0; ci < callSteps.length; ci++) {
            var nextC = ci === callSteps.length - 1 ? 6 : callSteps[ci + 1];
            notes.push({ step: cb * 8 + callSteps[ci], midi: callTargets[ci], len: Math.max(1, nextC - callSteps[ci]), vel: ci === 0 ? 0.9 : 0.8 });
          }
        } else {
          var ansTarget = cb === numBars - 1
            ? pickCadenceMidi(crCh, cInfo, tonicPc, lowMidi + 9, lowMidi, highMidi)
            : pickClosestInPool(cInfo.chordMidis, lowMidi + 10);
          var leadIn = pickClosestInPool(cInfo.pentMidis, ansTarget + (seed % 2 === 1 ? -2 : 2));
          notes.push({ step: cb * 8 + 1, midi: leadIn, len: 1, vel: 0.78 });
          notes.push({ step: cb * 8 + 2, midi: ansTarget, len: 5, vel: 0.9 });
        }
      }
      return notes;
    }

    if (style === 'chorusLift') {
      // High-energy upper-register pentatonic lift soaring cleanly above chords
      var upperLow = Math.min(highMidi - 7, lowMidi + 7);
      var liftDirs = [
        [1, 2, 3, 2],
        [2, 3, 1, 2],
        [0, 2, 4, 3]
      ];
      for (var chb = 0; chb < numBars; chb++) {
        var clCh = activeChords[chb];
        var chInfo = getCandidatePitchesForStep(clCh, scalePcs, upperLow, highMidi, tonicPc, modeKey);
        var patSteps = (chb === numBars - 1) ? [0, 2, 4] : [0, 2, 3, 6];
        var arcDir = (chb % 4 === 2) ? [2, 3, 4, 3] : liftDirs[(seed + chb) % liftDirs.length];
        for (var i2 = 0; i2 < patSteps.length; i2++) {
          var pool2 = i2 === 0 ? chInfo.chordMidis : chInfo.pentMidis;
          var scaledIdx = pool2.length > 1 ? Math.round((Math.min(4, arcDir[i2]) / 4) * (pool2.length - 1)) : 0;
          var p2 = pool2[Math.max(0, Math.min(pool2.length - 1, scaledIdx))];
          if (chb === numBars - 1 && i2 === patSteps.length - 1) {
            p2 = pickCadenceMidi(clCh, chInfo, tonicPc, highMidi - 2, upperLow, highMidi);
          }
          var len2 = (i2 === patSteps.length - 1) ? (chb === numBars - 1 ? 3 : 2) : (patSteps[i2 + 1] - patSteps[i2]);
          notes.push({ step: chb * 8 + patSteps[i2], midi: p2, len: Math.max(1, len2), vel: i2 === 0 ? 0.92 : 0.84 });
        }
      }
      return notes;
    }

    // Default: 'hitHook' (Max Martin AA'BA pentatonic + chord-tone structure on 8 steps/bar)
    var motifStepSets = [
      [0, 2, 3, 6],
      [0, 2, 4, 6],
      [0, 1, 3, 6]
    ];
    var contourSets = [
      [0, 2, 4, 2],
      [2, 4, 2, 0],
      [0, 3, 2, -1]
    ];
    var motifSteps = motifStepSets[seed % motifStepSets.length];
    var offsetsA = contourSets[seed % contourSets.length];
    var bar1Pitches = [];
    for (var pb = 0; pb < numBars; pb++) {
      var pInfo = getCandidatePitchesForStep(activeChords[pb], scalePcs, lowMidi, highMidi, tonicPc, modeKey);
      var barIdx4 = pb % 4;

      if (barIdx4 === 0) {
        // Bar A: establish memorable rhythmic + melodic cell in clear topline register
        var anchorA = pickClosestInPool(pInfo.chordMidis, lowMidi + 9 + ((seed % 3) * 2));
        bar1Pitches = [];
        for (var a = 0; a < motifSteps.length; a++) {
          var poolA = a === 0 ? pInfo.chordMidis : pInfo.pentMidis;
          var pickA = pickClosestInPool(poolA, anchorA + offsetsA[a]);
          var durA = a === motifSteps.length - 1 ? 2 : (motifSteps[a + 1] - motifSteps[a]);
          notes.push({ step: pb * 8 + motifSteps[a], midi: pickA, len: durA, vel: a === 0 ? 0.9 : 0.8 });
          bar1Pitches.push(pickA);
        }
      } else if (barIdx4 === 1) {
        // Bar A': exact same rhythm transposed cleanly onto Bar 2's chord tones
        for (var a2 = 0; a2 < motifSteps.length; a2++) {
          var poolB = a2 === 0 ? pInfo.chordMidis : pInfo.pentMidis;
          var targetB = (bar1Pitches[a2] || lowMidi + 9);
          var pickB = pickClosestInPool(poolB, targetB);
          var durB = a2 === motifSteps.length - 1 ? 2 : (motifSteps[a2 + 1] - motifSteps[a2]);
          notes.push({ step: pb * 8 + motifSteps[a2], midi: pickB, len: durB, vel: a2 === 0 ? 0.88 : 0.78 });
        }
      } else if (barIdx4 === 2) {
        // Bar B: melodic peak climax (money note leap in upper register)
        var peakBase = Math.min(highMidi, (bar1Pitches[1] || lowMidi + 11) + 3);
        var climaxSteps = [0, 2, 4, 6];
        var climaxOffsets = [2, 4, 2, 0];
        for (var b3 = 0; b3 < climaxSteps.length; b3++) {
          var poolC = b3 === 0 || b3 === 1 ? pInfo.chordMidis : pInfo.pentMidis;
          var pickC = pickClosestInPool(poolC, peakBase + climaxOffsets[b3] - 2);
          notes.push({ step: pb * 8 + climaxSteps[b3], midi: pickC, len: b3 === 1 ? 2 : 1, vel: b3 === 1 ? 0.94 : 0.82 });
        }
      } else {
        // Bar A/Cadence: chord-safe resolve + breathing space at end of bar 4
        var resolveMidi = pickCadenceMidi(activeChords[pb], pInfo, tonicPc, lowMidi + 10, lowMidi, highMidi);
        var approachMidi = pickClosestInPool(pInfo.pentMidis, resolveMidi + 2);
        notes.push({ step: pb * 8 + 0, midi: approachMidi, len: 2, vel: 0.85 });
        notes.push({ step: pb * 8 + 2, midi: resolveMidi, len: 3, vel: 0.92 });
      }
    }

    return notes.filter(function (n) { return n.step < totalSteps; });
  }

  function generateMelodyFromLyrics(lyricLines, chords, keyInfo, octaveShift, barsPerLine, chordBeats) {
    var lines = (lyricLines || []).filter(function (l) { return l && l.trim(); });
    var bounds = getRangeBounds(octaveShift);
    keyInfo = resolveHarmonicKey(chords, keyInfo);
    var tonicPc = keyInfo.tonicPc;
    var modeKey = keyInfo.modeKey;
    var scalePcs = Theory.getScalePcs(tonicPc, modeKey);
    var bpl = Math.max(1, barsPerLine || 1);

    if (lines.length === 0) {
      return generateMelody('hitHook', chords, keyInfo, octaveShift, chordBeats);
    }

    var notes = [];
    var isMinorFlavorLyr = modeKey === 'minor' || modeKey === 'dorian' || modeKey === 'phrygian';
    var prevMidi = closestMidiWithPc(tonicPc + (isMinorFlavorLyr ? 3 : 4), bounds.lowMidi + 9, bounds.lowMidi, bounds.highMidi);
    var layout = (Theory.getChordStepLayout && chords && chords.length) ? Theory.getChordStepLayout(chords.length, chordBeats) : null;
    var totalBars = Math.max(4, (chords && chords.length) ? chords.length : lines.length * bpl);
    var maxSteps = layout ? layout.totalEighthSteps : (totalBars * 8);

    for (var l = 0; l < lines.length; l++) {
      var lineStartStep = (layout && layout.items[l * bpl]) ? layout.items[l * bpl].startEighth : (l * bpl * 8);
      if (lineStartStep >= maxSteps) break;
      var lineEndStep = maxSteps;
      if (layout && layout.items[(l + 1) * bpl]) {
        lineEndStep = layout.items[(l + 1) * bpl].startEighth;
      } else if (!layout) {
        lineEndStep = Math.min(maxSteps, lineStartStep + bpl * 8);
      }
      var windowSteps = Math.max(2, lineEndStep - lineStartStep);
      var cleanLine = lines[l].replace(/\[[^\]]+\]/g, '').trim();
      var sylCount = (NS.Export && NS.Export.estimateLineSyllables)
        ? NS.Export.estimateLineSyllables(cleanLine)
        : Math.max(1, cleanLine.split(/\s+/).length);
      var noteCount = Math.max(1, Math.min(windowSteps - 1, sylCount));

      // Place last syllable near a strong beat (0 or 4) with breathing room before the next line
      var usableWindow = Math.max(noteCount, windowSteps - (windowSteps >= 8 ? 2 : 1));
      var placedSteps = [];
      for (var s = 0; s < noteCount; s++) {
        var stepOff = noteCount === 1
          ? 0
          : Math.round((s * (usableWindow - 1)) / Math.max(1, noteCount - 1));
        if (placedSteps.length > 0 && stepOff <= placedSteps[placedSteps.length - 1]) {
          stepOff = placedSteps[placedSteps.length - 1] + 1;
        }
        if (stepOff < windowSteps) placedSteps.push(stepOff);
      }

      for (var n = 0; n < placedSteps.length; n++) {
        var gStep = lineStartStep + placedSteps[n];
        var barIdx = layout ? Theory.findChordIndexAtEighth(layout, gStep) : Math.floor(gStep / 8);
        var ch = (chords && chords.length) ? chords[barIdx % chords.length] : null;
        var info = getCandidatePitchesForStep(ch, scalePcs, bounds.lowMidi, bounds.highMidi, tonicPc, modeKey);
        var isFirst = n === 0;
        var isLast = n === placedSteps.length - 1;
        var pool = (isFirst || isLast) ? info.chordMidis : info.pentMidis;

        var archOffset = (n < placedSteps.length * 0.6) ? 2 : -2;
        var target = (l % 4 === 2 && n === Math.floor(placedSteps.length / 2))
          ? prevMidi + 4
          : prevMidi + archOffset;
        var filteredPool = (!isFirst && !isLast && pool.length > 1)
          ? pool.filter(function (m) { return m !== prevMidi; })
          : pool;
        var chosen = pickClosestInPool(filteredPool.length ? filteredPool : pool, target);
        if (isLast && l === lines.length - 1) {
          chosen = pickCadenceMidi(ch, info, tonicPc, chosen, bounds.lowMidi, bounds.highMidi);
        }
        var dur = isLast ? Math.min(4, Math.max(2, windowSteps - placedSteps[n] - 1)) : 1;
        notes.push({
          step: gStep,
          midi: chosen,
          len: Math.max(1, dur),
          vel: isFirst || isLast ? 0.9 : 0.78
        });
        prevMidi = chosen;
      }
    }

    return polishMelodyConsonance(notes, chords, chordBeats, keyInfo, octaveShift);
  }

  function mutateMelody(existingNotes, chords, keyInfo, octaveShift, chordBeats) {
    if (!existingNotes || existingNotes.length === 0) {
      return generateMelody('hitHook', chords, keyInfo, octaveShift, chordBeats);
    }
    var bounds = getRangeBounds(octaveShift);
    keyInfo = resolveHarmonicKey(chords, keyInfo);
    var tonicPc = keyInfo.tonicPc;
    var modeKey = keyInfo.modeKey;
    var scalePcs = Theory.getScalePcs(tonicPc, modeKey);
    var layout = (Theory.getChordStepLayout && chords && chords.length) ? Theory.getChordStepLayout(chords.length, chordBeats) : null;

    var mutated = existingNotes.map(function (n) {
      if (Math.random() > 0.30) return Object.assign({}, n);
      var barIdx = layout ? Theory.findChordIndexAtEighth(layout, n.step) : Math.floor(n.step / 8);
      var ch = (chords && chords.length) ? chords[barIdx % chords.length] : null;
      var info = getCandidatePitchesForStep(ch, scalePcs, bounds.lowMidi, bounds.highMidi, tonicPc, modeKey);
      var isStartMut = layout ? (layout.items[barIdx] && n.step === layout.items[barIdx].startEighth) : (n.step % 8 === 0);
      var isStrongMut = isStartMut || (n.step % 4 === 0);
      var pool = isStrongMut ? info.chordMidis : info.pentMidis;
      var near = pool.filter(function (m) { return m !== n.midi && Math.abs(m - n.midi) <= 4; });
      var chosen = near.length ? near[Math.floor(Math.random() * near.length)] : pickClosestInPool(pool, n.midi);
      return {
        step: n.step,
        midi: chosen || n.midi,
        len: n.len,
        vel: n.vel
      };
    });
    return polishMelodyConsonance(mutated, chords, chordBeats, keyInfo, octaveShift);
  }

  function syncopateMelody(existingNotes, totalSteps) {
    if (!existingNotes || existingNotes.length === 0) return [];
    var sorted = existingNotes.map(function (n) { return Object.assign({}, n); }).sort(function (a, b) { return a.step - b.step; });
    for (var i = 0; i < sorted.length; i++) {
      var cur = sorted[i];
      if (cur.step > 0 && cur.step % 2 === 0 && (cur.step % 8 === 2 || cur.step % 8 === 4 || cur.step % 8 === 6)) {
        var prevEnd = i > 0 ? (sorted[i - 1].step + (sorted[i - 1].len || 1)) : 0;
        if (cur.step - 1 >= prevEnd) {
          cur.step = cur.step - 1;
        }
      }
    }
    return sorted.filter(function (n) { return n.step >= 0 && n.step < (totalSteps || 128); });
  }

  function echoMotifBar1To3(existingNotes, chords, keyInfo, octaveShift, chordBeats) {
    if (!existingNotes || existingNotes.length === 0) return existingNotes || [];
    var bounds = getRangeBounds(octaveShift);
    keyInfo = resolveHarmonicKey(chords, keyInfo);
    var tonicPc = keyInfo.tonicPc;
    var modeKey = keyInfo.modeKey;
    var scalePcs = Theory.getScalePcs(tonicPc, modeKey);
    var layout = (Theory.getChordStepLayout && chords && chords.length) ? Theory.getChordStepLayout(chords.length, chordBeats) : null;
    if (layout && layout.items.length < 3) return existingNotes.slice();
    var item0 = (layout && layout.items[0]) ? layout.items[0] : { startEighth: 0, eighthSteps: 8, endEighth: 8 };
    var item2 = (layout && layout.items[2]) ? layout.items[2] : { startEighth: 16, eighthSteps: 8, endEighth: 24 };

    var bar1 = existingNotes.filter(function (n) { return n.step >= item0.startEighth && n.step < item0.endEighth; }).sort(function (a, b) { return a.step - b.step; });
    if (bar1.length === 0) return existingNotes.slice();

    var ch3 = (chords && chords.length) ? chords[2 % chords.length] : null;
    var info3 = getCandidatePitchesForStep(ch3, scalePcs, bounds.lowMidi, bounds.highMidi, tonicPc, modeKey);
    var firstAnchor3 = pickClosestInPool(info3.chordMidis, bar1[0].midi);
    var baseDelta = firstAnchor3 - bar1[0].midi;

    var echoed = [];
    for (var idx = 0; idx < bar1.length; idx++) {
      var n = bar1[idx];
      var rel = n.step - item0.startEighth;
      var targetRel = item0.eighthSteps === item2.eighthSteps ? rel : Math.round((rel * item2.eighthSteps) / Math.max(1, item0.eighthSteps));
      if (targetRel >= item2.eighthSteps) continue;
      var targetStep = item2.startEighth + targetRel;
      if (echoed.some(function (e) { return e.step === targetStep; })) continue;
      var pool = idx === 0 ? info3.chordMidis : info3.scaleMidis;
      var pitch = pickClosestInPool(pool, n.midi + baseDelta);
      echoed.push({
        step: targetStep,
        midi: pitch,
        len: Math.min(item2.eighthSteps - targetRel, n.len || 1),
        vel: n.vel || 0.84
      });
    }
    for (var ec = 0; ec < echoed.length - 1; ec++) {
      echoed[ec].len = Math.min(echoed[ec].len, Math.max(1, echoed[ec + 1].step - echoed[ec].step));
    }

    var kept = existingNotes.filter(function (n) { return n.step < item2.startEighth || n.step >= item2.endEighth; });
    return polishMelodyConsonance(kept.concat(echoed).sort(function (a, b) { return a.step - b.step; }), chords, chordBeats, keyInfo, octaveShift);
  }

  function snapMelodyToKey(existingNotes, chords, keyInfo, octaveShift, chordBeats) {
    if (!existingNotes || existingNotes.length === 0) return [];
    var bounds = getRangeBounds(octaveShift);
    var minMidi = bounds.lowMidi;
    var maxMidi = bounds.highMidi;
    for (var ei = 0; ei < existingNotes.length; ei++) {
      var em = Number(existingNotes[ei] && existingNotes[ei].midi);
      if (Number.isFinite(em)) {
        if (em < minMidi) minMidi = Math.max(48, em);
        if (em > maxMidi) maxMidi = Math.min(88, em);
      }
    }
    keyInfo = resolveHarmonicKey(chords, keyInfo);
    var tonicPc = keyInfo.tonicPc;
    var modeKey = keyInfo.modeKey;
    var scalePcs = Theory.getScalePcs(tonicPc, modeKey);
    var layout = (Theory.getChordStepLayout && chords && chords.length) ? Theory.getChordStepLayout(chords.length, chordBeats) : null;

    return existingNotes.map(function (n) {
      var barIdx = layout ? Theory.findChordIndexAtEighth(layout, n.step) : Math.floor(n.step / 8);
      var ch = (chords && chords.length) ? chords[barIdx % chords.length] : null;
      var info = getCandidatePitchesForStep(ch, scalePcs, minMidi, maxMidi, tonicPc, modeKey);
      var isStart = layout ? (layout.items[barIdx] && n.step === layout.items[barIdx].startEighth) : (n.step % 8 === 0);
      var isStrong = isStart || (n.step % 4 === 0);
      var pool = isStrong ? info.chordMidis : info.scaleMidis;
      return {
        step: n.step,
        midi: pickClosestInPool(pool, n.midi),
        len: n.len || 1,
        vel: n.vel || 0.84
      };
    });
  }

  function renderPianoRoll(container, state, callbacks) {
    if (!container) return;
    var chords = state.chords || [];
    var layout = Theory.getChordStepLayout
      ? Theory.getChordStepLayout(chords.length, state.chordBeats)
      : { items: [], totalEighthSteps: Math.max(4, chords.length) * STEPS_PER_BAR };
    var totalSteps = layout.totalEighthSteps;
    var notes = state.melodyNotes || [];
    var octaveShift = state.octaveShift || 0;
    var keyInfo = state.keyInfo || { tonicPc: 0, modeKey: 'major', preferFlats: false };
    var scalePcs = Theory.getScalePcs(keyInfo.tonicPc, keyInfo.modeKey);
    var activeStep = typeof state.activeMelodyStep === 'number' ? state.activeMelodyStep : -1;

    var bounds = getRangeBounds(octaveShift);
    var lowMidi = bounds.lowMidi;
    var highMidi = bounds.highMidi;

    var barFilter = (state && state.barFilter !== undefined && state.barFilter !== null) ? String(state.barFilter) : 'all';
    var visStartStep = 0;
    var visEndStep = totalSteps;
    var singleBarIdx = -1;
    if (barFilter !== 'all' && layout.items && layout.items.length > 0) {
      var bIdx = Math.max(0, Math.min(layout.items.length - 1, Number(barFilter) || 0));
      singleBarIdx = bIdx;
      visStartStep = layout.items[bIdx].startEighth;
      visEndStep = Math.min(totalSteps, visStartStep + layout.items[bIdx].eighthSteps);
    }
    var visStepsCount = Math.max(1, visEndStep - visStartStep);

    var noteSpans = {};
    for (var i = 0; i < notes.length; i++) {
      var nt = notes[i];
      if (nt.step >= 0 && nt.step < totalSteps) {
        var len = Math.max(1, nt.len || 1);
        for (var l = 0; l < len && nt.step + l < totalSteps; l++) {
          noteSpans[nt.midi + ':' + (nt.step + l)] = { head: nt, isHead: l === 0, isTail: l === len - 1 };
        }
      }
    }

    var hadRollFocus = container.contains(document.activeElement);
    var activeAnchorMidi = highMidi;
    var activeAnchorStep = visStartStep;
    if (rollFocusPos) {
      activeAnchorMidi = Math.max(lowMidi, Math.min(highMidi, rollFocusPos.midi));
      activeAnchorStep = Math.max(visStartStep, Math.min(Math.max(visStartStep, visEndStep - 1), rollFocusPos.step));
    }
    container.innerHTML = '';

    var gridWrap = document.createElement('div');
    var isSingleCompactBar = singleBarIdx >= 0 && visStepsCount <= 8;
    gridWrap.className = 'roll-grid' + (isSingleCompactBar ? ' is-single-bar' : '');
    var isNarrowPhone = Boolean(global.innerWidth && global.innerWidth <= 680);
    var pitchColW = (isNarrowPhone && isSingleCompactBar) ? '52px' : '74px';
    gridWrap.style.gridTemplateColumns = pitchColW + ' repeat(' + visStepsCount + ', minmax(' + (isSingleCompactBar ? '26px' : '24px') + ', 1fr))';

    var isDraggingPaint = false;
    function endPaintDrag() {
      if (isDraggingPaint) {
        isDraggingPaint = false;
        if (callbacks.onFinishPaint) callbacks.onFinishPaint();
      }
    }
    var docUpHandler = function () {
      document.removeEventListener('pointerup', docUpHandler);
      document.removeEventListener('pointercancel', docUpHandler);
      endPaintDrag();
    };

    // Top chord ruler row
    var corner = document.createElement('div');
    corner.className = 'roll-corner';
    corner.textContent = (isNarrowPhone && isSingleCompactBar) ? 'NOTE' : 'NOTE • DEG';
    gridWrap.appendChild(corner);

    var barStarts = {};
    for (var bar = 0; bar < layout.items.length; bar++) {
      var lItem = layout.items[bar];
      barStarts[lItem.startEighth] = true;
      if (singleBarIdx >= 0 && bar !== singleBarIdx) continue;
      var barHeader = document.createElement('div');
      var hasChord = chords.length > 0 && lItem.chordIdx >= 0;
      barHeader.className = 'roll-bar-header' + (hasChord ? '' : ' is-empty');
      barHeader.style.gridColumn = 'span ' + (singleBarIdx >= 0 ? visStepsCount : lItem.eighthSteps);
      barHeader.textContent = hasChord
        ? ((bar + 1) + '. ' + chords[bar].symbol + (lItem.beats !== 4 ? ' (' + lItem.beats + 'b)' : ''))
        : ('Bar ' + (bar + 1));
      gridWrap.appendChild(barHeader);
    }

    // Pitch rows from top (highMidi) down to lowMidi
    for (var midi = highMidi; midi >= lowMidi; midi--) {
      var pc = Theory.mod12(midi);
      var black = isBlackPc(pc);
      var isTonic = pc === keyInfo.tonicPc;
      var noteTxt = midiLabel(midi, keyInfo.preferFlats);
      var degTxt = getScaleDegreeLabel(pc, keyInfo.tonicPc, keyInfo.modeKey);

      var labelCell = document.createElement('div');
      labelCell.className = 'roll-pitch-label' + (black ? ' is-black' : '') + (isTonic ? ' is-tonic' : '');
      labelCell.innerHTML = '<span>' + noteTxt + '</span>' + (degTxt ? '<span class="roll-deg-tag">' + degTxt + '</span>' : '');
      if (Theory.getNoteTheoryTooltip) {
        setTipAttrs(labelCell, Theory.getNoteTheoryTooltip(midi, keyInfo, chords[0] || null, 'Click to audition ' + noteTxt + ' cleanly in the lead timbre.'));
      }
      (function (mPitch) {
        labelCell.addEventListener('pointerdown', function () {
          Audio.playMelodyNote(mPitch, 0.45);
        });
      })(midi);
      gridWrap.appendChild(labelCell);

      for (var step = visStartStep; step < visEndStep; step++) {
        var barIdx = Theory.findChordIndexAtEighth ? Theory.findChordIndexAtEighth(layout, step) : Math.floor(step / STEPS_PER_BAR);
        var activeChord = chords.length > 0 ? chords[barIdx % chords.length] : null;
        var isChordTone = activeChord ? activeChord.chordTonePcs.indexOf(pc) !== -1 : false;
        var isScaleTone = scalePcs.indexOf(pc) !== -1;
        var spanInfo = noteSpans[midi + ':' + step];
        var isPlayhead = activeStep === step;

        var cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'roll-cell';
        cell.setAttribute('data-step', String(step));
        cell.setAttribute('data-midi', String(midi));
        cell.setAttribute('aria-pressed', spanInfo ? 'true' : 'false');
        cell.tabIndex = (midi === activeAnchorMidi && step === activeAnchorStep) ? 0 : -1;
        if (barStarts[step]) cell.classList.add('is-bar-start');
        else if (step % 2 === 0) cell.classList.add('is-beat-start');
        if (isChordTone) cell.classList.add('is-chord-tone');
        else if (isScaleTone) cell.classList.add('is-scale-tone');
        if (black) cell.classList.add('is-black-row');
        if (isPlayhead) cell.classList.add('is-playhead');

        var stepBeatNum = Math.floor((step % 8) / 2) + 1;
        var beatSubTxt = stepBeatNum + ((step % 2 === 1) ? '&' : '');
        cell.setAttribute('aria-label', noteTxt + ', Bar ' + (barIdx + 1) + ' Beat ' + beatSubTxt +
          (degTxt ? ', degree ' + degTxt : '') +
          (isChordTone ? ' (chord tone)' : (isScaleTone ? ' (in key)' : '')) +
          (spanInfo ? ', active note' : ', empty'));

        if (spanInfo) {
          cell.classList.add('has-note');
          if (spanInfo.isHead) {
            cell.classList.add('is-note-head');
            var tag = document.createElement('span');
            tag.className = 'roll-note-tag';
            tag.setAttribute('aria-hidden', 'true');
            tag.textContent = Theory.getNoteName(pc, keyInfo.preferFlats);
            cell.appendChild(tag);
          }
          if (spanInfo.isTail) cell.classList.add('is-note-tail');
          cell.title = noteTxt + ' (Bar ' + (barIdx + 1) + ' Beat ' + beatSubTxt + ') • Click or Space to remove, Shift+Click to extend';
        } else {
          cell.title = noteTxt + ' (Bar ' + (barIdx + 1) + ' Beat ' + beatSubTxt + ')' + (degTxt ? ' (Scale ' + degTxt + ')' : '') +
            (isChordTone ? ' • Chord tone' : isScaleTone ? ' • In key' : ' • Chromatic');
        }
        if (Theory.getNoteTheoryTooltip) {
          var stepBeat = stepBeatNum;
          var rollContext = (activeChord ? ('Bar ' + (barIdx + 1) + ' (' + activeChord.symbol + '), Beat ' + stepBeat) : ('Bar ' + (barIdx + 1))) +
            (spanInfo ? ' • Click or press Space to remove note, or Shift+Space to stretch length.' : ' • Click, drag, or press Space to paint melody notes.');
          setTipAttrs(cell, Theory.getNoteTheoryTooltip(midi, keyInfo, activeChord, rollContext));
        }

        (function (mVal, sVal, existingSpan, btnEl, nTxt) {
          var touchTrack = null;
          function applyRollTap() {
            rollFocusPos = { midi: mVal, step: sVal };
            if (existingSpan) {
              callbacks.onToggleNote(mVal, existingSpan.head.step, true);
              return;
            }
            Audio.playMelodyNote(mVal, 0.38);
            if (callbacks.onPaintNote) {
              if (callbacks.onPaintNote(mVal, sVal)) {
                btnEl.classList.add('has-note', 'is-note-head', 'is-note-tail');
                btnEl.setAttribute('aria-pressed', 'true');
                if (!btnEl.querySelector('.roll-note-tag')) {
                  var nTag = document.createElement('span');
                  nTag.className = 'roll-note-tag';
                  nTag.setAttribute('aria-hidden', 'true');
                  nTag.textContent = Theory.getNoteName(Theory.mod12(mVal), keyInfo.preferFlats);
                  btnEl.appendChild(nTag);
                }
              }
              if (callbacks.onFinishPaint) callbacks.onFinishPaint();
            } else {
              callbacks.onToggleNote(mVal, sVal, false, 1);
            }
          }
          btnEl.addEventListener('pointerdown', function (ev) {
            rollFocusPos = { midi: mVal, step: sVal };
            if (ev.pointerType !== 'mouse') {
              touchTrack = { x: ev.clientX, y: ev.clientY, moved: false, longFired: false, timer: null };
              if (existingSpan) {
                touchTrack.timer = setTimeout(function () {
                  if (touchTrack && !touchTrack.moved) {
                    touchTrack.longFired = true;
                    callbacks.onExtendNote(existingSpan.head);
                  }
                }, 460);
              }
              return;
            }
            ev.preventDefault();
            btnEl.focus({ preventScroll: true });
            if (ev.shiftKey && existingSpan) {
              callbacks.onExtendNote(existingSpan.head);
              return;
            }
            if (existingSpan) {
              callbacks.onToggleNote(mVal, existingSpan.head.step, true);
              return;
            }
            Audio.playMelodyNote(mVal, 0.38);
            if (callbacks.onPaintNote) {
              isDraggingPaint = true;
              document.addEventListener('pointerup', docUpHandler);
              document.addEventListener('pointercancel', docUpHandler);
              if (callbacks.onPaintNote(mVal, sVal)) {
                btnEl.classList.add('has-note', 'is-note-head', 'is-note-tail');
                btnEl.setAttribute('aria-pressed', 'true');
                if (!btnEl.querySelector('.roll-note-tag')) {
                  var nTag = document.createElement('span');
                  nTag.className = 'roll-note-tag';
                  nTag.setAttribute('aria-hidden', 'true');
                  nTag.textContent = Theory.getNoteName(Theory.mod12(mVal), keyInfo.preferFlats);
                  btnEl.appendChild(nTag);
                }
              }
            } else {
              callbacks.onToggleNote(mVal, sVal, false, 1);
            }
          });
          btnEl.addEventListener('pointermove', function (ev) {
            if (!touchTrack) return;
            if (Math.abs(ev.clientX - touchTrack.x) > 16 || Math.abs(ev.clientY - touchTrack.y) > 16) {
              touchTrack.moved = true;
              if (touchTrack.timer) { clearTimeout(touchTrack.timer); touchTrack.timer = null; }
            }
          });
          btnEl.addEventListener('pointerup', function () {
            if (!touchTrack) return;
            if (touchTrack.timer) { clearTimeout(touchTrack.timer); touchTrack.timer = null; }
            if (Audio && Audio.ensureContext) Audio.ensureContext();
            var shouldApply = !touchTrack.moved && !touchTrack.longFired;
            touchTrack = null;
            if (shouldApply) applyRollTap();
          });
          btnEl.addEventListener('pointercancel', function () {
            if (touchTrack && touchTrack.timer) clearTimeout(touchTrack.timer);
            touchTrack = null;
          });
          btnEl.addEventListener('keydown', function (ev) {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              ev.stopPropagation();
              rollFocusPos = { midi: mVal, step: sVal };
              if (ev.shiftKey && existingSpan) {
                callbacks.onExtendNote(existingSpan.head);
              } else if (existingSpan) {
                callbacks.onToggleNote(mVal, existingSpan.head.step, true);
              } else {
                Audio.playMelodyNote(mVal, 0.38);
                callbacks.onToggleNote(mVal, sVal, false, 1);
              }
            } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight' || ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
              ev.preventDefault();
              var nextStep = sVal + (ev.key === 'ArrowRight' ? 1 : (ev.key === 'ArrowLeft' ? -1 : 0));
              var nextMidi = mVal + (ev.key === 'ArrowUp' ? 1 : (ev.key === 'ArrowDown' ? -1 : 0));
              var nextCell = gridWrap.querySelector('.roll-cell[data-step="' + nextStep + '"][data-midi="' + nextMidi + '"]');
              if (nextCell) {
                rollFocusPos = { midi: nextMidi, step: nextStep };
                btnEl.tabIndex = -1;
                nextCell.tabIndex = 0;
                nextCell.focus();
              }
            }
          });
          btnEl.addEventListener('pointerenter', function () {
            if (!isDraggingPaint || !callbacks.onPaintNote) return;
            if (!btnEl.classList.contains('has-note')) {
              Audio.playMelodyNote(mVal, 0.22);
              if (callbacks.onPaintNote(mVal, sVal)) {
                btnEl.classList.add('has-note', 'is-note-head', 'is-note-tail');
                btnEl.setAttribute('aria-pressed', 'true');
                var pTag = document.createElement('span');
                pTag.className = 'roll-note-tag';
                pTag.setAttribute('aria-hidden', 'true');
                pTag.textContent = Theory.getNoteName(Theory.mod12(mVal), keyInfo.preferFlats);
                btnEl.appendChild(pTag);
              }
            }
          });
        })(midi, step, spanInfo, cell, noteTxt);

        gridWrap.appendChild(cell);
      }
    }

    container.appendChild(gridWrap);
    if (hadRollFocus) {
      var restoreCell = gridWrap.querySelector('.roll-cell[data-step="' + activeAnchorStep + '"][data-midi="' + activeAnchorMidi + '"]');
      if (restoreCell) restoreCell.focus({ preventScroll: true });
    }
  }

  function renderPlayablePiano(container, state, onNoteTrigger) {
    if (!container) return;
    var octaveShift = state.octaveShift || 0;
    var baseMidi = 60 + octaveShift * 12; // C4..C6 (25 keys) or C4..C5 (13 keys)
    var totalKeys = state.compactOctave ? 13 : 25;
    var keyInfo = state.keyInfo || { tonicPc: 0, modeKey: 'major', preferFlats: false };
    var scalePcs = Theory.getScalePcs(keyInfo.tonicPc, keyInfo.modeKey);
    var activeChord = state.activeChordObj;
    var chordPcs = activeChord ? activeChord.chordTonePcs : [];
    var activeMelodyMidis = state.activeMelodyMidis || [];
    var liveMicMidi = typeof state.liveMicMidi === 'number' ? state.liveMicMidi : null;

    var shortcutByOffset = {};
    for (var b = 0; b < PIANO_KEY_BINDINGS.length; b++) {
      shortcutByOffset[PIANO_KEY_BINDINGS[b].offset] = PIANO_KEY_BINDINGS[b].label;
    }

    var pianoLayoutSig = totalKeys + ':' + baseMidi + ':' + (state.compactOctave ? '1' : '0') + ':' + (keyInfo.preferFlats ? '1' : '0');
    var prevWrap = container.querySelector('.piano-keys-stage');
    if (prevWrap && prevWrap.getAttribute('data-layout-sig') === pianoLayoutSig) {
      prevWrap._onNoteTrigger = onNoteTrigger;
      var existKeys = prevWrap.querySelectorAll('.piano-key');
      for (var ek = 0; ek < existKeys.length; ek++) {
        var ekEl = existKeys[ek];
        var em = Number(ekEl.getAttribute('data-midi'));
        var epc = Theory.mod12(em);
        var eOff = em - baseMidi;
        var isBlk = ekEl.classList.contains('is-black');
        var keepPressed = ekEl.classList.contains('is-touch-pressed') ? ' is-touch-pressed' : '';
        ekEl.className = 'piano-key ' + (isBlk ? 'is-black' : 'is-white') +
          (chordPcs.indexOf(epc) !== -1 ? ' is-chord-tone' : '') +
          (scalePcs.indexOf(epc) !== -1 ? ' is-scale-tone' : '') +
          (!isBlk && epc === keyInfo.tonicPc ? ' is-tonic' : '') +
          (activeMelodyMidis.indexOf(em) !== -1 ? ' is-active' : '') +
          (liveMicMidi === em ? ' is-mic-pitch' : '') + keepPressed;
        var fullNameE = Theory.getNoteName(epc, keyInfo.preferFlats) + (Math.floor(em / 12) - 1);
        ekEl.setAttribute('aria-label', 'Play ' + fullNameE +
          (chordPcs.indexOf(epc) !== -1 ? ' (Chord tone)' : (scalePcs.indexOf(epc) !== -1 ? ' (In key)' : '')) +
          (shortcutByOffset[eOff] ? (', keyboard shortcut ' + shortcutByOffset[eOff]) : ''));
        if (Theory.getNoteTheoryTooltip) {
          var eHint = (shortcutByOffset[eOff] ? ('Key "' + shortcutByOffset[eOff] + '" on your keyboard • ') : '') + 'Click or press Space/Enter to play' + (chordPcs.indexOf(epc) !== -1 ? ' (gold chord tone).' : '.');
          setTipAttrs(ekEl, Theory.getNoteTheoryTooltip(em, keyInfo, activeChord, eHint));
        }
      }
      return;
    }

    var hadPianoFocus = container.contains(document.activeElement);
    container.innerHTML = '';
    var whiteWrap = document.createElement('div');
    whiteWrap.className = 'piano-keys-stage' + (state.compactOctave ? ' is-compact' : '');
    whiteWrap.setAttribute('data-layout-sig', pianoLayoutSig);
    whiteWrap._onNoteTrigger = onNoteTrigger;
    var pianoEndMidi = baseMidi + totalKeys - 1;
    var activeFocusMidi = (pianoFocusMidi !== null) ? Math.max(baseMidi, Math.min(pianoEndMidi, pianoFocusMidi)) : null;

    var pianoGliding = false;
    var lastGlideMidi = null;
    var lastPianoTouchPt = { t: 0, x: -999, y: -999 };
    function isSyntheticPianoTouchGhost(ev) {
      return (Date.now() - lastPianoTouchPt.t < 450) &&
        Math.abs(ev.clientX - lastPianoTouchPt.x) < 14 &&
        Math.abs(ev.clientY - lastPianoTouchPt.y) < 14;
    }
    function clearActivePianoStageKeys() {
      var act = whiteWrap.querySelectorAll('.piano-key.is-touch-pressed');
      for (var ak = 0; ak < act.length; ak++) act[ak].classList.remove('is-touch-pressed');
    }
    function triggerPianoKeyAtPoint(x, y, fallbackTarget) {
      var el = document.elementFromPoint(x, y);
      var keyEl = el && el.closest ? el.closest('.piano-key') : null;
      if (!keyEl && fallbackTarget && fallbackTarget.closest) {
        keyEl = fallbackTarget.closest('.piano-key');
      }
      if (!keyEl || !whiteWrap.contains(keyEl)) return;
      var mVal = Number(keyEl.getAttribute('data-midi'));
      if (!Number.isFinite(mVal) || mVal === lastGlideMidi) return;
      lastGlideMidi = mVal;
      pianoFocusMidi = mVal;
      keyEl._lastDirectTriggerAt = Date.now();
      clearActivePianoStageKeys();
      keyEl.classList.add('is-touch-pressed');
      if (whiteWrap._onNoteTrigger) whiteWrap._onNoteTrigger(mVal);
    }
    whiteWrap.addEventListener('pointerdown', function (ev) {
      if (ev.pointerType === 'mouse') return;
      if (ev.cancelable) ev.preventDefault();
      lastPianoTouchPt = { t: Date.now(), x: ev.clientX, y: ev.clientY };
      pianoGliding = true;
      lastGlideMidi = null;
      if (whiteWrap.setPointerCapture) {
        try { whiteWrap.setPointerCapture(ev.pointerId); } catch (e) {}
      }
      triggerPianoKeyAtPoint(ev.clientX, ev.clientY, ev.target);
    });
    whiteWrap.addEventListener('pointermove', function (ev) {
      if (!pianoGliding || ev.pointerType === 'mouse') return;
      triggerPianoKeyAtPoint(ev.clientX, ev.clientY);
    });
    var endPianoGlide = function (ev) {
      if (!pianoGliding) return;
      pianoGliding = false;
      lastGlideMidi = null;
      clearActivePianoStageKeys();
      if (ev && ev.pointerType !== 'mouse') {
        lastPianoTouchPt = { t: Date.now(), x: ev.clientX, y: ev.clientY };
      }
      if (ev && whiteWrap.releasePointerCapture) {
        try { whiteWrap.releasePointerCapture(ev.pointerId); } catch (e) {}
      }
    };
    whiteWrap.addEventListener('pointerup', endPianoGlide);
    whiteWrap.addEventListener('pointercancel', endPianoGlide);
    whiteWrap.addEventListener('lostpointercapture', endPianoGlide);

    function bindKeyInteraction(mVal, btnEl) {
      btnEl.addEventListener('pointerdown', function (ev) {
        if (ev.pointerType !== 'mouse') return;
        if (isSyntheticPianoTouchGhost(ev)) return;
        if (ev.button && ev.button !== 0) return;
        ev.preventDefault();
        pianoFocusMidi = mVal;
        btnEl._lastDirectTriggerAt = Date.now();
        btnEl.focus({ preventScroll: true });
        btnEl.classList.add('is-touch-pressed');
        setTimeout(function () { btnEl.classList.remove('is-touch-pressed'); }, 220);
        if (whiteWrap._onNoteTrigger) whiteWrap._onNoteTrigger(mVal);
      });
      btnEl.addEventListener('click', function (ev) {
        if (btnEl._lastDirectTriggerAt && (Date.now() - btnEl._lastDirectTriggerAt < 450)) return;
        if (isSyntheticPianoTouchGhost(ev)) return;
        pianoFocusMidi = mVal;
        btnEl.classList.add('is-touch-pressed');
        setTimeout(function () { btnEl.classList.remove('is-touch-pressed'); }, 220);
        if (whiteWrap._onNoteTrigger) whiteWrap._onNoteTrigger(mVal);
      });
      btnEl.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          ev.stopPropagation();
          pianoFocusMidi = mVal;
          btnEl._lastDirectTriggerAt = Date.now();
          btnEl.classList.add('is-touch-pressed');
          setTimeout(function () { btnEl.classList.remove('is-touch-pressed'); }, 220);
          if (whiteWrap._onNoteTrigger) whiteWrap._onNoteTrigger(mVal);
        } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
          ev.preventDefault();
          var nxtK = whiteWrap.querySelector('.piano-key[data-midi="' + (mVal + (ev.key === 'ArrowRight' ? 1 : -1)) + '"]');
          if (nxtK) {
            pianoFocusMidi = Number(nxtK.getAttribute('data-midi'));
            nxtK.focus();
          }
        }
      });
    }

    var whiteIdx = 0;
    for (var offset = 0; offset < totalKeys; offset++) {
      var midi = baseMidi + offset;
      var pc = Theory.mod12(midi);
      if (!isBlackPc(pc)) {
        var wBtn = document.createElement('button');
        wBtn.type = 'button';
        wBtn.className = 'piano-key is-white';
        wBtn.setAttribute('data-midi', String(midi));
        if (chordPcs.indexOf(pc) !== -1) wBtn.classList.add('is-chord-tone');
        if (scalePcs.indexOf(pc) !== -1) wBtn.classList.add('is-scale-tone');
        if (pc === keyInfo.tonicPc) wBtn.classList.add('is-tonic');
        if (activeMelodyMidis.indexOf(midi) !== -1) wBtn.classList.add('is-active');
        if (liveMicMidi === midi) wBtn.classList.add('is-mic-pitch');

        var fullWName = Theory.getNoteName(pc, keyInfo.preferFlats) + (Math.floor(midi / 12) - 1);
        wBtn.setAttribute('aria-label', 'Play ' + fullWName +
          (chordPcs.indexOf(pc) !== -1 ? ' (Chord tone)' : (scalePcs.indexOf(pc) !== -1 ? ' (In key)' : '')) +
          (shortcutByOffset[offset] ? (', keyboard shortcut ' + shortcutByOffset[offset]) : ''));

        var noteLbl = document.createElement('span');
        noteLbl.className = 'piano-note-name';
        noteLbl.setAttribute('aria-hidden', 'true');
        noteLbl.textContent = fullWName;
        wBtn.appendChild(noteLbl);

        if (shortcutByOffset[offset]) {
          var kbd = document.createElement('span');
          kbd.className = 'piano-kbd';
          kbd.setAttribute('aria-hidden', 'true');
          kbd.textContent = shortcutByOffset[offset];
          wBtn.appendChild(kbd);
        }
        if (Theory.getNoteTheoryTooltip) {
          var kHint = (shortcutByOffset[offset] ? ('Key "' + shortcutByOffset[offset] + '" on your keyboard • ') : '') + 'Click or press Space/Enter to play' + (chordPcs.indexOf(pc) !== -1 ? ' (gold chord tone).' : '.');
          setTipAttrs(wBtn, Theory.getNoteTheoryTooltip(midi, keyInfo, activeChord, kHint));
        }

        (function (mVal, btnEl) {
          bindKeyInteraction(mVal, btnEl);
        })(midi, wBtn);

        whiteWrap.appendChild(wBtn);
        whiteIdx++;
      }
    }

    var totalWhite = whiteIdx;
    var currentWhiteCount = 0;
    for (var o = 0; o < totalKeys; o++) {
      var m = baseMidi + o;
      var p = Theory.mod12(m);
      if (!isBlackPc(p)) {
        currentWhiteCount++;
      } else {
        var bBtn = document.createElement('button');
        bBtn.type = 'button';
        bBtn.className = 'piano-key is-black';
        bBtn.setAttribute('data-midi', String(m));
        var leftPct = ((currentWhiteCount - 0.34) / totalWhite) * 100;
        bBtn.style.left = leftPct.toFixed(2) + '%';
        bBtn.style.width = ((0.68 / totalWhite) * 100).toFixed(2) + '%';

        if (chordPcs.indexOf(p) !== -1) bBtn.classList.add('is-chord-tone');
        if (scalePcs.indexOf(p) !== -1) bBtn.classList.add('is-scale-tone');
        if (activeMelodyMidis.indexOf(m) !== -1) bBtn.classList.add('is-active');
        if (liveMicMidi === m) bBtn.classList.add('is-mic-pitch');

        var fullBName = Theory.getNoteName(p, keyInfo.preferFlats) + (Math.floor(m / 12) - 1);
        bBtn.setAttribute('aria-label', 'Play ' + fullBName +
          (chordPcs.indexOf(p) !== -1 ? ' (Chord tone)' : (scalePcs.indexOf(p) !== -1 ? ' (In key)' : '')) +
          (shortcutByOffset[o] ? (', keyboard shortcut ' + shortcutByOffset[o]) : ''));

        var bNoteLbl = document.createElement('span');
        bNoteLbl.className = 'piano-black-name';
        bNoteLbl.setAttribute('aria-hidden', 'true');
        bNoteLbl.textContent = Theory.getNoteName(p, keyInfo.preferFlats);
        bBtn.appendChild(bNoteLbl);

        if (shortcutByOffset[o]) {
          var bKbd = document.createElement('span');
          bKbd.className = 'piano-kbd';
          bKbd.setAttribute('aria-hidden', 'true');
          bKbd.textContent = shortcutByOffset[o];
          bBtn.appendChild(bKbd);
        }
        if (Theory.getNoteTheoryTooltip) {
          var bkHint = (shortcutByOffset[o] ? ('Key "' + shortcutByOffset[o] + '" on your keyboard • ') : '') + 'Click or press Space/Enter to play tone.';
          setTipAttrs(bBtn, Theory.getNoteTheoryTooltip(m, keyInfo, activeChord, bkHint));
        }

        (function (mVal, btnEl) {
          bindKeyInteraction(mVal, btnEl);
        })(m, bBtn);

        whiteWrap.appendChild(bBtn);
      }
    }

    container.appendChild(whiteWrap);
    if (hadPianoFocus && activeFocusMidi !== null) {
      var restoreKey = whiteWrap.querySelector('.piano-key[data-midi="' + activeFocusMidi + '"]');
      if (restoreKey) restoreKey.focus({ preventScroll: true });
    }
  }

  function getMidiForKeyboardKey(keyStr, octaveShift) {
    if (!keyStr) return null;
    var k = keyStr.toLowerCase();
    for (var i = 0; i < PIANO_KEY_BINDINGS.length; i++) {
      if (PIANO_KEY_BINDINGS[i].key === k) {
        return 60 + (octaveShift || 0) * 12 + PIANO_KEY_BINDINGS[i].offset;
      }
    }
    return null;
  }

  function updatePlayhead(rollContainer, pianoContainer, activeStep, melodyNotes) {
    if (rollContainer) {
      var cells = rollContainer.querySelectorAll('.roll-cell');
      for (var i = 0; i < cells.length; i++) {
        var s = Number(cells[i].getAttribute('data-step'));
        cells[i].classList.toggle('is-playhead', s === activeStep);
      }
    }
    if (pianoContainer) {
      var activeMidis = {};
      if (activeStep >= 0 && melodyNotes) {
        for (var m = 0; m < melodyNotes.length; m++) {
          var nt = melodyNotes[m];
          if (activeStep >= nt.step && activeStep < nt.step + (nt.len || 1)) {
            activeMidis[nt.midi] = true;
          }
        }
      }
      var keys = pianoContainer.querySelectorAll('.piano-key');
      for (var k = 0; k < keys.length; k++) {
        var midi = keys[k].getAttribute('data-midi');
        keys[k].classList.toggle('is-active', Boolean(activeMidis[midi]));
      }
    }
  }

  NS.Melody = {
    STEPS_PER_BAR: STEPS_PER_BAR,
    buildLocalScalePcs: buildLocalScalePcs,
    isSafeTensionForChord: isSafeTensionForChord,
    resolveHarmonicKey: resolveHarmonicKey,
    polishMelodyConsonance: polishMelodyConsonance,
    isSectionHarmonyEnabled: isSectionHarmonyEnabled,
    buildSubtleHarmonyNotes: buildSubtleHarmonyNotes,
    normalizeSectionMelody: normalizeSectionMelody,
    remapNotesToChordLayout: remapNotesToChordLayout,
    generateMelody: generateMelody,
    generateMelodyFromLyrics: generateMelodyFromLyrics,
    mutateMelody: mutateMelody,
    syncopateMelody: syncopateMelody,
    echoMotifBar1To3: echoMotifBar1To3,
    snapMelodyToKey: snapMelodyToKey,
    renderPianoRoll: renderPianoRoll,
    renderPlayablePiano: renderPlayablePiano,
    updatePlayhead: updatePlayhead,
    getMidiForKeyboardKey: getMidiForKeyboardKey
  };
})(window);
