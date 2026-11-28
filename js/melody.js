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

  function getCandidatePitchesForStep(chordObj, scalePcs, lowMidi, highMidi, tonicPc, modeKey) {
    var chordPcs = chordObj ? chordObj.chordTonePcs : scalePcs;
    var isMinorFlavor = modeKey === 'minor' || modeKey === 'dorian' || modeKey === 'phrygian';
    var pentIntervals = isMinorFlavor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
    var pentPcs = pentIntervals.map(function (iv) { return Theory.mod12((tonicPc || 0) + iv); });

    var chordMidis = [];
    var pentMidis = [];
    var scaleMidis = [];
    for (var m = lowMidi; m <= highMidi; m++) {
      var pc = Theory.mod12(m);
      if (chordPcs.indexOf(pc) !== -1) chordMidis.push(m);
      if (pentPcs.indexOf(pc) !== -1) pentMidis.push(m);
      if (scalePcs.indexOf(pc) !== -1) scaleMidis.push(m);
    }
    return {
      chordMidis: chordMidis.length ? chordMidis : (scaleMidis.length ? scaleMidis : [lowMidi + 4]),
      pentMidis: pentMidis.length ? pentMidis : (scaleMidis.length ? scaleMidis : [lowMidi + 4]),
      scaleMidis: scaleMidis.length ? scaleMidis : [lowMidi + 4, lowMidi + 7]
    };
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

  function generateMelody(style, chords, keyInfo, octaveShift, chordBeats) {
    var resultNotes = generateMelodyCore(style, chords, keyInfo, octaveShift);
    if (chordBeats && chords && chords.length > 0 && chordBeats.some(function (b) { return b && b !== 4; })) {
      var bounds = getRangeBounds(octaveShift);
      var tonicPc = keyInfo ? keyInfo.tonicPc : 0;
      var modeKey = keyInfo ? keyInfo.modeKey : 'major';
      return remapNotesToChordLayout(resultNotes, chords, Theory.getScalePcs(tonicPc, modeKey), bounds.lowMidi, bounds.highMidi, tonicPc, modeKey, chordBeats);
    }
    return resultNotes;
  }

  function generateMelodyCore(style, chords, keyInfo, octaveShift) {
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
    var prevMidi = closestMidiWithPc(tonicPc + 4, lowMidi + 7, lowMidi, highMidi);

    if (style === 'arpeggio') {
      for (var bar = 0; bar < numBars; bar++) {
        var cands = getCandidatePitchesForStep(activeChords[bar], scalePcs, lowMidi, highMidi, tonicPc, modeKey).chordMidis;
        var add9 = closestMidiWithPc(activeChords[bar].rootPc + 2, cands[0] + 2, lowMidi, highMidi);
        var pat = [0, 1, 2, -1, 2, 1, 0, 2];
        for (var s = 0; s < 8; s++) {
          var pitch = pat[s] === -1 ? add9 : cands[pat[s] % cands.length];
          notes.push({ step: bar * 8 + s, midi: pitch, len: 1, vel: (s % 2 === 0) ? 0.88 : 0.72 });
        }
      }
      return notes;
    }

    if (style === 'lyrical') {
      var lowMid = lowMidi + 2;
      var midCeiling = Math.min(highMidi - 3, lowMidi + 11);
      prevMidi = closestMidiWithPc(tonicPc + 4, lowMid + 3, lowMidi, midCeiling);
      for (var lb = 0; lb < numBars; lb++) {
        var lInfo = getCandidatePitchesForStep(activeChords[lb], scalePcs, lowMidi, midCeiling, tonicPc, modeKey);
        var stepPattern = lb % 2 === 0 ? [0, 2, 3, 5] : [0, 2, 4];
        for (var idx = 0; idx < stepPattern.length; idx++) {
          var st = stepPattern[idx];
          var pool = st === 0 ? lInfo.chordMidis : lInfo.scaleMidis;
          var chosen = pool[0];
          var bestScore = 999;
          for (var p = 0; p < pool.length; p++) {
            var diff = Math.abs(pool[p] - prevMidi);
            var penalty = diff === 0 ? 3.2 : (diff <= 3 ? diff : diff * 1.9);
            if (penalty < bestScore) {
              bestScore = penalty;
              chosen = pool[p];
            }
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
      for (var sb = 0; sb < numBars; sb++) {
        var ch = activeChords[sb];
        var sInfo = getCandidatePitchesForStep(ch, scalePcs, lowMidi, highMidi, tonicPc, modeKey);
        var hasMaj7 = ch.ext === 'maj7' || ch.ext === 'maj9' || ch.ext === 'mmaj7' || (ch.intervals && ch.intervals.indexOf(11) !== -1);
        var seventhPc = Theory.mod12(ch.rootPc + (hasMaj7 ? 11 : 10));
        var ninthPc = Theory.mod12(ch.rootPc + 14);
        var cTone = pickClosestInPool(sInfo.chordMidis, lowMidi + 9);
        var ninthMidi = closestMidiWithPc(ninthPc, cTone + 2, lowMidi, highMidi);
        var seventhMidi = closestMidiWithPc(seventhPc, cTone - 2, lowMidi, highMidi);
        var turnStep = pickClosestInPool(sInfo.pentMidis, cTone + 2);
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
      // Classic 3-3-2 eighth-note pop bounce (0, 3, 6) + 9th tensions
      var trefBase = lowMidi + 9;
      for (var tb = 0; tb < numBars; tb++) {
        var tCh = activeChords[tb];
        var tInfo = getCandidatePitchesForStep(tCh, scalePcs, lowMidi, highMidi, tonicPc, modeKey);
        var ninthTarget = closestMidiWithPc(tCh.rootPc + 2, trefBase + 2, lowMidi, highMidi);
        var rootHigh = closestMidiWithPc(tCh.rootPc, trefBase, lowMidi, highMidi);
        var fifthHigh = closestMidiWithPc(tCh.rootPc + 7, trefBase + 4, lowMidi, highMidi);
        var patternSteps = (tb === numBars - 1) ? [0, 3, 4] : [0, 3, 6];
        var targets = (tb === numBars - 1)
          ? [pickClosestInPool(tInfo.chordMidis, trefBase), ninthTarget, closestMidiWithPc(tonicPc, trefBase, lowMidi, highMidi)]
          : (tb % 2 === 0 ? [rootHigh, ninthTarget, fifthHigh] : [pickClosestInPool(tInfo.chordMidis, prevMidi), fifthHigh, ninthTarget]);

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
      // One-note hypnotic pedal motif (1 or 5) across shifting chords with Bar 3 lift
      var anchorFive = closestMidiWithPc(tonicPc + 7, lowMidi + 9, lowMidi, highMidi);
      var anchorTonic = closestMidiWithPc(tonicPc, lowMidi + 12, lowMidi, highMidi);
      var liftPitch = closestMidiWithPc(tonicPc + 4, anchorFive + 3, lowMidi, highMidi);
      if (liftPitch <= anchorFive) liftPitch = closestMidiWithPc(tonicPc + 2, anchorTonic + 2, lowMidi, highMidi);

      for (var hb = 0; hb < numBars; hb++) {
        var hInfo = getCandidatePitchesForStep(activeChords[hb], scalePcs, lowMidi, highMidi, tonicPc, modeKey);
        var hPat = (hb % 4 === 3) ? [0, 2, 4] : [0, 2, 3, 5, 6];
        for (var hi = 0; hi < hPat.length; hi++) {
          var hStep = hPat[hi];
          var hPitch;
          if (hb % 4 === 2) {
            hPitch = hi === 2 || hi === 3 ? liftPitch : pickClosestInPool(hInfo.pentMidis, anchorTonic);
          } else if (hb % 4 === 3 && hi === hPat.length - 1) {
            hPitch = closestMidiWithPc(tonicPc, anchorFive - 2, lowMidi, highMidi);
          } else {
            hPitch = (hi === hPat.length - 1) ? pickClosestInPool(hInfo.chordMidis, anchorFive) : anchorFive;
          }
          var hLen = (hb % 4 === 3 && hi === hPat.length - 1) ? 3 : 1;
          notes.push({ step: hb * 8 + hStep, midi: hPitch, len: hLen, vel: hi === 0 ? 0.9 : 0.78 });
        }
      }
      return notes;
    }

    if (style === 'callResponse') {
      // Bars 1 & 3 syncopated call; Bars 2 & 4 held vocal sigh response
      for (var cb = 0; cb < numBars; cb++) {
        var cInfo = getCandidatePitchesForStep(activeChords[cb], scalePcs, lowMidi, highMidi, tonicPc, modeKey);
        if (cb % 2 === 0) {
          var callSteps = [0, 1, 3, 4];
          var baseP = pickClosestInPool(cInfo.chordMidis, lowMidi + 8);
          var callTargets = [baseP, pickClosestInPool(cInfo.pentMidis, baseP + 2), pickClosestInPool(cInfo.pentMidis, baseP + 4), baseP];
          for (var ci = 0; ci < callSteps.length; ci++) {
            var nextC = ci === callSteps.length - 1 ? 6 : callSteps[ci + 1];
            notes.push({ step: cb * 8 + callSteps[ci], midi: callTargets[ci], len: Math.max(1, nextC - callSteps[ci]), vel: ci === 0 ? 0.9 : 0.8 });
          }
        } else {
          var ansTarget = cb === numBars - 1
            ? closestMidiWithPc(tonicPc, lowMidi + 7, lowMidi, highMidi)
            : pickClosestInPool(cInfo.chordMidis, lowMidi + 10);
          var leadIn = pickClosestInPool(cInfo.pentMidis, ansTarget + 2);
          notes.push({ step: cb * 8 + 1, midi: leadIn, len: 1, vel: 0.78 });
          notes.push({ step: cb * 8 + 2, midi: ansTarget, len: 5, vel: 0.9 });
        }
      }
      return notes;
    }

    if (style === 'chorusLift') {
      // High-energy upper-register pentatonic lift soaring to upper octave tonic
      var upperLow = Math.min(highMidi - 7, lowMidi + 6);
      for (var chb = 0; chb < numBars; chb++) {
        var chInfo = getCandidatePitchesForStep(activeChords[chb], scalePcs, upperLow, highMidi, tonicPc, modeKey);
        var patSteps = (chb === numBars - 1) ? [0, 2, 4] : [0, 2, 3, 6];
        var arcDir = (chb % 4 === 2) ? [0, 2, 4, 3] : [1, 2, 3, 2];
        for (var i2 = 0; i2 < patSteps.length; i2++) {
          var pool2 = i2 === 0 ? chInfo.chordMidis : chInfo.pentMidis;
          var p2 = pool2[Math.min(pool2.length - 1, arcDir[i2] % pool2.length)];
          if (chb === numBars - 1 && i2 === patSteps.length - 1) {
            p2 = closestMidiWithPc(tonicPc, highMidi - 2, upperLow, highMidi);
          }
          var len2 = (i2 === patSteps.length - 1) ? (chb === numBars - 1 ? 3 : 2) : (patSteps[i2 + 1] - patSteps[i2]);
          notes.push({ step: chb * 8 + patSteps[i2], midi: p2, len: Math.max(1, len2), vel: i2 === 0 ? 0.92 : 0.84 });
        }
      }
      return notes;
    }

    // Default: 'hitHook' (Max Martin AA'BA pentatonic + chord-tone structure on 8 steps/bar)
    var motifSteps = [0, 2, 3, 6];
    var bar1Pitches = [];
    for (var pb = 0; pb < numBars; pb++) {
      var pInfo = getCandidatePitchesForStep(activeChords[pb], scalePcs, lowMidi, highMidi, tonicPc, modeKey);
      var barIdx4 = pb % 4;

      if (barIdx4 === 0) {
        // Bar A: establish memorable rhythmic + melodic cell
        var anchorA = pInfo.chordMidis[Math.min(pInfo.chordMidis.length - 1, Math.floor(pInfo.chordMidis.length * 0.45))];
        var offsetsA = [0, 2, 4, 2];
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
          var targetB = (bar1Pitches[a2] || lowMidi + 7);
          var pickB = pickClosestInPool(poolB, targetB);
          var durB = a2 === motifSteps.length - 1 ? 2 : (motifSteps[a2 + 1] - motifSteps[a2]);
          notes.push({ step: pb * 8 + motifSteps[a2], midi: pickB, len: durB, vel: a2 === 0 ? 0.88 : 0.78 });
        }
      } else if (barIdx4 === 2) {
        // Bar B: melodic peak climax (money note leap in upper register)
        var peakBase = Math.min(highMidi, (bar1Pitches[1] || lowMidi + 10) + 4);
        var climaxSteps = [0, 2, 4, 6];
        var climaxOffsets = [2, 4, 2, 0];
        for (var b3 = 0; b3 < climaxSteps.length; b3++) {
          var poolC = b3 === 0 || b3 === 1 ? pInfo.chordMidis : pInfo.pentMidis;
          var pickC = pickClosestInPool(poolC, peakBase + climaxOffsets[b3] - 2);
          notes.push({ step: pb * 8 + climaxSteps[b3], midi: pickC, len: b3 === 1 ? 2 : 1, vel: b3 === 1 ? 0.94 : 0.82 });
        }
      } else {
        // Bar A/Cadence: clean tonic resolve + breathing space at end of bar 4
        var resolveMidi = closestMidiWithPc(tonicPc, lowMidi + 7, lowMidi, highMidi);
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
    var tonicPc = keyInfo ? keyInfo.tonicPc : 0;
    var modeKey = keyInfo ? keyInfo.modeKey : 'major';
    var scalePcs = Theory.getScalePcs(tonicPc, modeKey);
    var bpl = Math.max(1, barsPerLine || 1);

    if (lines.length === 0) {
      return generateMelody('hitHook', chords, keyInfo, octaveShift, chordBeats);
    }

    var notes = [];
    var prevMidi = closestMidiWithPc(tonicPc + 4, bounds.lowMidi + 7, bounds.lowMidi, bounds.highMidi);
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

        var archOffset = (n < placedSteps.length * 0.6) ? 1 : -1;
        var target = (l % 4 === 2 && n === Math.floor(placedSteps.length / 2))
          ? prevMidi + 3
          : prevMidi + archOffset;
        var chosen = pickClosestInPool(pool, target);
        if (isLast && l === lines.length - 1) {
          chosen = closestMidiWithPc(tonicPc, chosen, bounds.lowMidi, bounds.highMidi);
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

    return notes;
  }

  function mutateMelody(existingNotes, chords, keyInfo, octaveShift, chordBeats) {
    if (!existingNotes || existingNotes.length === 0) {
      return generateMelody('hitHook', chords, keyInfo, octaveShift, chordBeats);
    }
    var bounds = getRangeBounds(octaveShift);
    var tonicPc = keyInfo ? keyInfo.tonicPc : 0;
    var modeKey = keyInfo ? keyInfo.modeKey : 'major';
    var scalePcs = Theory.getScalePcs(tonicPc, modeKey);
    var layout = (Theory.getChordStepLayout && chords && chords.length) ? Theory.getChordStepLayout(chords.length, chordBeats) : null;

    return existingNotes.map(function (n) {
      if (Math.random() > 0.35) return Object.assign({}, n);
      var barIdx = layout ? Theory.findChordIndexAtEighth(layout, n.step) : Math.floor(n.step / 8);
      var ch = (chords && chords.length) ? chords[barIdx % chords.length] : null;
      var info = getCandidatePitchesForStep(ch, scalePcs, bounds.lowMidi, bounds.highMidi, tonicPc, modeKey);
      var pool = (n.step % 4 === 0) ? info.chordMidis : info.pentMidis;
      var near = pool.filter(function (m) { return m !== n.midi && Math.abs(m - n.midi) <= 5; });
      var chosen = near.length ? near[Math.floor(Math.random() * near.length)] : pool[Math.floor(Math.random() * pool.length)];
      return {
        step: n.step,
        midi: chosen || n.midi,
        len: n.len,
        vel: n.vel
      };
    });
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
    var tonicPc = keyInfo ? keyInfo.tonicPc : 0;
    var modeKey = keyInfo ? keyInfo.modeKey : 'major';
    var scalePcs = Theory.getScalePcs(tonicPc, modeKey);
    var layout = (Theory.getChordStepLayout && chords && chords.length) ? Theory.getChordStepLayout(chords.length, chordBeats) : null;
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
      var pool = idx === 0 ? info3.chordMidis : info3.scaleMidis;
      var pitch = pickClosestInPool(pool, n.midi + baseDelta);
      echoed.push({
        step: item2.startEighth + targetRel,
        midi: pitch,
        len: Math.min(item2.eighthSteps - targetRel, n.len || 1),
        vel: n.vel || 0.84
      });
    }

    var kept = existingNotes.filter(function (n) { return n.step < item2.startEighth || n.step >= item2.endEighth; });
    return kept.concat(echoed).sort(function (a, b) { return a.step - b.step; });
  }

  function snapMelodyToKey(existingNotes, chords, keyInfo, octaveShift, chordBeats) {
    if (!existingNotes || existingNotes.length === 0) return [];
    var bounds = getRangeBounds(octaveShift);
    var tonicPc = keyInfo ? keyInfo.tonicPc : 0;
    var modeKey = keyInfo ? keyInfo.modeKey : 'major';
    var scalePcs = Theory.getScalePcs(tonicPc, modeKey);
    var layout = (Theory.getChordStepLayout && chords && chords.length) ? Theory.getChordStepLayout(chords.length, chordBeats) : null;

    return existingNotes.map(function (n) {
      var barIdx = layout ? Theory.findChordIndexAtEighth(layout, n.step) : Math.floor(n.step / 8);
      var ch = (chords && chords.length) ? chords[barIdx % chords.length] : null;
      var info = getCandidatePitchesForStep(ch, scalePcs, bounds.lowMidi, bounds.highMidi, tonicPc, modeKey);
      var isStart = layout ? (layout.items[barIdx] && n.step === layout.items[barIdx].startEighth) : (n.step % 8 === 0);
      var pool = isStart ? info.chordMidis : info.scaleMidis;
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

    var hadPianoFocus = container.contains(document.activeElement);
    container.innerHTML = '';
    var whiteWrap = document.createElement('div');
    whiteWrap.className = 'piano-keys-stage' + (state.compactOctave ? ' is-compact' : '');
    var pianoEndMidi = baseMidi + totalKeys - 1;
    var activeFocusMidi = (pianoFocusMidi !== null) ? Math.max(baseMidi, Math.min(pianoEndMidi, pianoFocusMidi)) : null;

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
          var keyTouch = null;
          btnEl.addEventListener('pointerdown', function (ev) {
            pianoFocusMidi = mVal;
            if (ev.pointerType !== 'mouse') {
              keyTouch = { x: ev.clientX, y: ev.clientY, moved: false };
              return;
            }
            ev.preventDefault();
            btnEl.focus({ preventScroll: true });
            btnEl.classList.add('is-active');
            setTimeout(function () { btnEl.classList.remove('is-active'); }, 220);
            onNoteTrigger(mVal);
          });
          btnEl.addEventListener('pointermove', function (ev) {
            if (!keyTouch) return;
            if (Math.abs(ev.clientX - keyTouch.x) > 16 || Math.abs(ev.clientY - keyTouch.y) > 16) {
              keyTouch.moved = true;
            }
          });
          btnEl.addEventListener('pointerup', function () {
            if (!keyTouch) return;
            var hit = !keyTouch.moved;
            keyTouch = null;
            if (hit) {
              pianoFocusMidi = mVal;
              btnEl.classList.add('is-active');
              setTimeout(function () { btnEl.classList.remove('is-active'); }, 220);
              onNoteTrigger(mVal);
            }
          });
          btnEl.addEventListener('pointercancel', function () { keyTouch = null; });
          btnEl.addEventListener('keydown', function (ev) {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              ev.stopPropagation();
              pianoFocusMidi = mVal;
              btnEl.classList.add('is-active');
              setTimeout(function () { btnEl.classList.remove('is-active'); }, 220);
              onNoteTrigger(mVal);
            } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
              ev.preventDefault();
              var nxtK = whiteWrap.querySelector('.piano-key[data-midi="' + (mVal + (ev.key === 'ArrowRight' ? 1 : -1)) + '"]');
              if (nxtK) {
                pianoFocusMidi = Number(nxtK.getAttribute('data-midi'));
                nxtK.focus();
              }
            }
          });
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
          var bTouch = null;
          btnEl.addEventListener('pointerdown', function (ev) {
            pianoFocusMidi = mVal;
            if (ev.pointerType !== 'mouse') {
              bTouch = { x: ev.clientX, y: ev.clientY, moved: false };
              return;
            }
            ev.preventDefault();
            btnEl.focus({ preventScroll: true });
            btnEl.classList.add('is-active');
            setTimeout(function () { btnEl.classList.remove('is-active'); }, 220);
            onNoteTrigger(mVal);
          });
          btnEl.addEventListener('pointermove', function (ev) {
            if (!bTouch) return;
            if (Math.abs(ev.clientX - bTouch.x) > 16 || Math.abs(ev.clientY - bTouch.y) > 16) {
              bTouch.moved = true;
            }
          });
          btnEl.addEventListener('pointerup', function () {
            if (!bTouch) return;
            var hit = !bTouch.moved;
            bTouch = null;
            if (hit) {
              pianoFocusMidi = mVal;
              btnEl.classList.add('is-active');
              setTimeout(function () { btnEl.classList.remove('is-active'); }, 220);
              onNoteTrigger(mVal);
            }
          });
          btnEl.addEventListener('pointercancel', function () { bTouch = null; });
          btnEl.addEventListener('keydown', function (ev) {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              ev.stopPropagation();
              pianoFocusMidi = mVal;
              btnEl.classList.add('is-active');
              setTimeout(function () { btnEl.classList.remove('is-active'); }, 220);
              onNoteTrigger(mVal);
            } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
              ev.preventDefault();
              var nxtK = whiteWrap.querySelector('.piano-key[data-midi="' + (mVal + (ev.key === 'ArrowRight' ? 1 : -1)) + '"]');
              if (nxtK) {
                pianoFocusMidi = Number(nxtK.getAttribute('data-midi'));
                nxtK.focus();
              }
            }
          });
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
    normalizeSectionMelody: normalizeSectionMelody,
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
