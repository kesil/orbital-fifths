(function (global) {
  'use strict';

  var NS = (global.OrbitalFifths = global.OrbitalFifths || {});
  var Theory = NS.Theory;
  var Audio = NS.Audio;

  function slugify(str) {
    return (str || 'orbital-fifths-song')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'orbital-fifths-song';
  }

  function triggerDownload(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      if (a.parentNode) document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 45000);
  }

  // --- Syllable & Rhyme Utilities (shared by Lyrics Lab & Lead Sheet) ---
  function countWordSyllables(word) {
    var w = (word || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!w) return 0;
    if (w.length <= 3) return 1;
    w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '');
    w = w.replace(/^y/, '');
    var groups = w.match(/[aeiouy]{1,2}/g);
    return groups ? Math.max(1, groups.length) : 1;
  }

  function estimateLineSyllables(line) {
    if (!line || !line.trim()) return 0;
    var words = line.trim().split(/\s+/);
    var total = 0;
    for (var i = 0; i < words.length; i++) {
      total += countWordSyllables(words[i]);
    }
    return total;
  }

  function getEndWordRhymeKey(line) {
    if (!line || !line.trim()) return null;
    var words = line.trim().replace(/[^a-zA-Z\s']/g, '').trim().split(/\s+/);
    if (!words.length) return null;
    var last = words[words.length - 1].toLowerCase().replace(/[^a-z]/g, '');
    if (last.length < 2) return null;
    // Extract trailing vowel + coda for approximate rhyme grouping
    var m = /([aeiouy]+[bcdfghjklmnpqrstvwxz]*)$/.exec(last);
    if (m && m[1].length >= 2) return m[1].slice(-3);
    return last.slice(-2);
  }

  // --- MIDI Binary Encoder (SMF Format 1, 480 PPQN) ---
  function writeVarLen(val) {
    var buffer = [val & 0x7f];
    while ((val >>= 7) > 0) {
      buffer.unshift((val & 0x7f) | 0x80);
    }
    return buffer;
  }

  function pushUint32BE(arr, num) {
    arr.push((num >>> 24) & 0xff, (num >>> 16) & 0xff, (num >>> 8) & 0xff, num & 0xff);
  }

  function pushUint16BE(arr, num) {
    arr.push((num >>> 8) & 0xff, num & 0xff);
  }

  function pushStringBytes(arr, str) {
    for (var i = 0; i < str.length; i++) {
      arr.push(str.charCodeAt(i) & 0xff);
    }
  }

  function buildTrackChunk(events) {
    // Sort Note-Off (0x8n) before Note-On (0x9n) on identical ticks to avoid self-choking
    events.sort(function (a, b) {
      if (a.tick !== b.tick) return a.tick - b.tick;
      var aSt = a.bytes && a.bytes.length ? (a.bytes[0] & 0xf0) : 0;
      var bSt = b.bytes && b.bytes.length ? (b.bytes[0] & 0xf0) : 0;
      var aOff = aSt === 0x80 ? 0 : (aSt === 0x90 ? 2 : 1);
      var bOff = bSt === 0x80 ? 0 : (bSt === 0x90 ? 2 : 1);
      return aOff - bOff;
    });
    var data = [];
    var prevTick = 0;
    for (var i = 0; i < events.length; i++) {
      var delta = Math.max(0, events[i].tick - prevTick);
      prevTick = events[i].tick;
      var vlq = writeVarLen(delta);
      for (var v = 0; v < vlq.length; v++) data.push(vlq[v]);
      for (var b = 0; b < events[i].bytes.length; b++) data.push(events[i].bytes[b]);
    }
    // End of track
    data.push(0x00, 0xff, 0x2f, 0x00);

    var chunk = [];
    pushStringBytes(chunk, 'MTrk');
    pushUint32BE(chunk, data.length);
    for (var k = 0; k < data.length; k++) chunk.push(data[k]);
    return chunk;
  }

  function getSectionsForScope(songState, opts) {
    var scope = opts && opts.scope === 'section' ? 'section' : 'arrangement';
    var named = [];
    if (scope === 'section') {
      var activeSec = songState.activeSectionData;
      if (activeSec && activeSec.chords && activeSec.chords.length > 0) {
        named.push({ name: songState.activeSectionName || 'Section', data: activeSec });
      }
      return named;
    }

    var rawList = songState.timelineSections;
    if (Array.isArray(rawList) && rawList.length > 0) {
      for (var i = 0; i < rawList.length; i++) {
        var entry = rawList[i];
        if (!entry) continue;
        if (entry.data && entry.data.chords && entry.data.chords.length > 0) {
          named.push({ name: entry.name || ('Part ' + (i + 1)), data: entry.data });
        } else if (entry.chords && entry.chords.length > 0) {
          named.push({ name: entry.name || ('Part ' + (i + 1)), data: entry });
        }
      }
    }
    if (named.length === 0 && songState.activeSectionData && songState.activeSectionData.chords && songState.activeSectionData.chords.length > 0) {
      named.push({ name: songState.activeSectionName || 'Section', data: songState.activeSectionData });
    }
    return named;
  }

  function getEffectiveFifths(songState) {
    var modeObj = Theory.MODES[songState.modeKey] || Theory.MODES.major;
    var tonicIdx = Theory.getWheelIndexForPc(songState.tonicPc || 0);
    var kCenter = Theory.mod12(tonicIdx + (modeObj.fifthsShift || 0));
    var slot = Theory.WHEEL_SLOTS[kCenter] || Theory.WHEEL_SLOTS[0];
    return typeof slot.sharpsFlats === 'number' ? slot.sharpsFlats : 0;
  }

  function getMidiDrumEventsForStep(groove, stepInBar, tickStart, fillSubStep, customPattern, drumKit) {
    if (!groove || groove === 'off' || groove === 'chordsOnly' || groove === 'none') return [];
    if (typeof fillSubStep === 'number' && groove !== 'click') {
      if (fillSubStep === 0) return [{ note: 38, vel: 78, len: 90 }];
      if (fillSubStep === 1) return [{ note: 48, vel: 94, len: 100 }];
      if (fillSubStep === 2) return [{ note: 45, vel: 96, len: 100 }];
      if (fillSubStep === 3) return [{ note: 38, vel: 108, len: 100 }, { note: 46, vel: 92, len: 110, isOpenHat: true }];
      return [];
    }
    var resolved = Audio && Audio.resolveStepDrumEvents
      ? Audio.resolveStepDrumEvents(groove, stepInBar, customPattern, drumKit)
      : [];
    return resolved.map(function (ev) {
      return { note: ev.midi, vel: ev.vel, len: ev.len, isOpenHat: Boolean(ev.isOpenHat) };
    });
  }

  function buildMidiBytes(songState, opts) {
    var ppqn = 480;
    var bpm = Math.max(45, Math.min(220, Number(songState.bpm) || 100));
    var usPerBeat = Math.round(60000000 / bpm);
    var fifths = getEffectiveFifths(songState);
    var signedFifths = fifths < 0 ? (256 + fifths) : fifths;
    var isMinorSig = (songState.modeKey === 'minor' || songState.modeKey === 'dorian' || songState.modeKey === 'phrygian') ? 1 : 0;

    // Track 0: Tempo, Time Signature, Key Signature & Section Markers
    var tempoEvents = [
      {
        tick: 0,
        bytes: [0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08]
      },
      {
        tick: 0,
        bytes: [0xff, 0x59, 0x02, signedFifths & 0xff, isMinorSig]
      },
      {
        tick: 0,
        bytes: [0xff, 0x51, 0x03, (usPerBeat >> 16) & 0xff, (usPerBeat >> 8) & 0xff, usPerBeat & 0xff]
      }
    ];

    var chordProgMap = {
      grandPiano: 0x00,
      feltPiano: 0x01,
      uprightPiano: 0x03,
      rhodes: 0x04,
      wurlitzer: 0x05,
      clavinet: 0x07,
      celesta: 0x08,
      vibraphone: 0x0b,
      organ: 0x10,
      nylonGuitar: 0x18,
      guitar: 0x19,
      guitar12String: 0x19,
      chorusGuitar: 0x1a,
      cleanElectric: 0x1b,
      concertHarp: 0x2e,
      strings: 0x30,
      chamberChoir: 0x34,
      brassSynth: 0x3e,
      synthPluck: 0x51,
      synthPad: 0x59
    };
    var leadProgMap = {
      bellPluck: 0x0a,
      marimba: 0x0c,
      electricLead: 0x1d,
      soloViolin: 0x28,
      soloCello: 0x2a,
      vocalLead: 0x36,
      mutedTrumpet: 0x3b,
      altoSax: 0x41,
      fluteLead: 0x49,
      whistle: 0x4e,
      chiptuneLead: 0x50,
      sawLead: 0x51,
      subPluck: 0x57,
      kalimba: 0x6c
    };
    var kitProgMap = {
      studio: 0x00,
      neoSoul: 0x08,
      vintage: 0x08,
      linn80s: 0x18,
      tr808: 0x19,
      brush: 0x28
    };

    var scoped = getSectionsForScope(songState, opts);
    var initInst = songState.instrument || 'feltPiano';
    var initKit = songState.drumKit || 'studio';
    var initBassProg = songState.bassFeel === 'subDrop' ? 0x26 : 0x21;
    var initChordProg = chordProgMap[initInst] !== undefined ? chordProgMap[initInst] : 0x01;
    var initLeadProg = leadProgMap[songState.leadTimbre] !== undefined ? leadProgMap[songState.leadTimbre] : 0x36;
    var initKitProg = kitProgMap[initKit] !== undefined ? kitProgMap[initKit] : 0x00;
    var chordEvents = [{ tick: 0, bytes: [0xc0, initChordProg] }];
    var bassEvents = [{ tick: 0, bytes: [0xc2, initBassProg] }];
    var melodyEvents = [{ tick: 0, bytes: [0xc1, initLeadProg] }];
    var harmonyEvents = [{ tick: 0, bytes: [0xc3, 0x35] }]; // Voice Oohs
    var drumEvents = [{ tick: 0, bytes: [0xc9, initKitProg] }];

    var tickCursor = 0;
    var prevUpper = null;
    var ticksPerEighth = ppqn / 2;
    var ticksPerSixteenth = ppqn / 4;
    var lastChordProg = initChordProg;
    var lastDrumKitProg = initKitProg;
    var activeOpenHatOffIdx = -1;
    var activeOpenHatOffTick = -1;
    var barCounter = 0;
    var fillFreqGlobal = songState.fillFrequency || 'transitions';
    var pedalMidiBase = 36 + Theory.mod12(songState.tonicPc || 0);
    if (pedalMidiBase < 38) pedalMidiBase += 12;

    for (var s = 0; s < scoped.length; s++) {
      var secName = scoped[s].name || ('Part ' + (s + 1));
      var sec = scoped[s].data;
      if (!sec || !sec.chords || sec.chords.length === 0) continue;
      var secInst = sec.instrument || initInst;
      var secProg = chordProgMap[secInst] !== undefined ? chordProgMap[secInst] : 0x01;
      if (secProg !== lastChordProg && tickCursor > 0) {
        chordEvents.push({ tick: tickCursor, bytes: [0xc0, secProg] });
        lastChordProg = secProg;
      }
      var bassFeel = sec.bassFeel || songState.bassFeel || 'root';
      var playStyle = sec.playStyle || songState.playStyle || 'strum';
      var groove = sec.groove || songState.groove || 'pop';
      var drumKit = sec.drumKit || songState.drumKit || (Audio && Audio.getGroovePreset ? Audio.getGroovePreset(groove).kit : initKit) || initKit;
      var dkProg = kitProgMap[drumKit] !== undefined ? kitProgMap[drumKit] : 0x00;
      if (dkProg !== lastDrumKitProg && tickCursor > 0) {
        drumEvents.push({ tick: tickCursor, bytes: [0xc9, dkProg] });
        lastDrumKitProg = dkProg;
      }
      var customPat = (sec.useCustomBeat && sec.beatPattern) ? sec.beatPattern : (groove === 'custom' ? songState.beatPattern : null);
      var rawSw = (sec.swing !== undefined && sec.swing !== null && sec.swing !== '')
        ? Number(sec.swing)
        : (typeof songState.swing === 'number' ? songState.swing : (Audio && Audio.getDefaultSwingForGroove ? Audio.getDefaultSwingForGroove(groove) : 0));
      var effSwing = Math.max(0, Math.min(65, Number(rawSw) || 0));

      // MIDI Marker Meta Event (slice before writing byte length)
      var markerSlice = secName.slice(0, 64);
      var markerBytes = [0xff, 0x06, markerSlice.length & 0x7f];
      pushStringBytes(markerBytes, markerSlice);
      tempoEvents.push({ tick: tickCursor, bytes: markerBytes });

      var layout = Theory.getChordStepLayout(sec.chords.length, sec.chordBeats);
      var secTotalTicks = layout.totalBeats * ppqn;
      var secVoicings = [];
      for (var vc = 0; vc < sec.chords.length; vc++) {
        var cObj = Theory.parseChord(sec.chords[vc]);
        var vv = Theory.getVoicingMidi(cObj, prevUpper, songState.smartVoiceLeading !== false);
        prevUpper = vv.upper;
        secVoicings.push(vv);
      }

      var hasFill = typeof sec.fillAtEnd === 'boolean'
        ? sec.fillAtEnd
        : (fillFreqGlobal !== 'off' && s < scoped.length - 1 && secName !== 'Outro');

      for (var c = 0; c < sec.chords.length; c++) {
        var voicing = secVoicings[c];
        var nextVoicing = secVoicings[(c + 1) % secVoicings.length];
        var lItem = layout.items[c];
        var startTick = tickCursor + (lItem.startEighth * ticksPerEighth);
        var slotTicks = lItem.beats * ppqn;
        var endTick = startTick + slotTicks - 20;

        if (!songState.muteChords) {
          var upperNotes = (voicing.upper && voicing.upper.length ? voicing.upper : voicing.all).slice().sort(function (a, b) { return a - b; });
          if (playStyle === 'arpUp' || playStyle === 'arpDown') {
            var arpSrc = playStyle === 'arpDown' ? upperNotes.slice().reverse() : upperNotes;
            var total8 = Math.max(2, Math.round((lItem.beats || 4) * 2));
            for (var ae = 0; ae < total8; ae++) {
              var aMidi = Math.max(0, Math.min(127, arpSrc[ae % arpSrc.length]));
              var aSt = startTick + ae * ticksPerEighth;
              chordEvents.push({ tick: aSt, bytes: [0x90, aMidi, ae % 2 === 0 ? 84 : 70] });
              chordEvents.push({ tick: aSt + ticksPerEighth - 15, bytes: [0x80, aMidi, 0] });
            }
          } else if (playStyle === 'arp') {
            var stepT = Math.min(90, Math.floor((slotTicks * 0.5) / Math.max(1, upperNotes.length)));
            for (var ai = 0; ai < upperNotes.length; ai++) {
              var am = Math.max(0, Math.min(127, upperNotes[ai]));
              chordEvents.push({ tick: startTick + ai * stepT, bytes: [0x90, am, 78] });
              chordEvents.push({ tick: endTick, bytes: [0x80, am, 0] });
            }
          } else if (playStyle === 'pulse8') {
            var peCount = Math.max(2, Math.round((lItem.beats || 4) * 2));
            for (var pe = 0; pe < peCount; pe++) {
              var pStart = startTick + pe * ticksPerEighth;
              var pEnd = pStart + Math.floor(ticksPerEighth * 0.85);
              for (var pn = 0; pn < upperNotes.length; pn++) {
                var pm = Math.max(0, Math.min(127, upperNotes[pn]));
                chordEvents.push({ tick: pStart, bytes: [0x90, pm, pe % 2 === 0 ? 82 : 64] });
                chordEvents.push({ tick: pEnd, bytes: [0x80, pm, 0] });
              }
            }
          } else if (playStyle === 'tresillo') {
            var tot8T = Math.max(2, Math.round((lItem.beats || 4) * 2));
            var hitsT = [0, 3, 6, 8, 11, 14];
            for (var ht = 0; ht < hitsT.length; ht++) {
              if (hitsT[ht] < tot8T) {
                var nxT = (ht + 1 < hitsT.length && hitsT[ht + 1] < tot8T) ? hitsT[ht + 1] : tot8T;
                var hStart = startTick + hitsT[ht] * ticksPerEighth;
                var hEnd = startTick + nxT * ticksPerEighth - 18;
                for (var tn = 0; tn < upperNotes.length; tn++) {
                  var tm = Math.max(0, Math.min(127, upperNotes[tn]));
                  chordEvents.push({ tick: hStart, bytes: [0x90, tm, ht % 3 === 0 ? 86 : 74] });
                  chordEvents.push({ tick: hEnd, bytes: [0x80, tm, 0] });
                }
              }
            }
          } else if (playStyle === 'offbeat') {
            var tot8O = Math.max(2, Math.round((lItem.beats || 4) * 2));
            for (var eo = 1; eo < tot8O; eo += 2) {
              var oStart = startTick + eo * ticksPerEighth;
              var oEnd = oStart + Math.floor(ticksPerEighth * 0.72);
              for (var on = 0; on < upperNotes.length; on++) {
                var om = Math.max(0, Math.min(127, upperNotes[on]));
                chordEvents.push({ tick: oStart, bytes: [0x90, om, 80] });
                chordEvents.push({ tick: oEnd, bytes: [0x80, om, 0] });
              }
            }
          } else {
            var strumGap = playStyle === 'strum' ? 16 : 0;
            for (var n = 0; n < upperNotes.length; n++) {
              var midi = Math.max(0, Math.min(127, upperNotes[n]));
              chordEvents.push({ tick: startTick + n * strumGap, bytes: [0x90, midi, 78] });
              chordEvents.push({ tick: endTick, bytes: [0x80, midi, 0] });
            }
          }
        }

        if (!songState.muteBass && typeof voicing.bass === 'number') {
          var bassRoot = Math.max(24, Math.min(84, voicing.bass));
          var beats = lItem.beats || 4;
          var upperB = voicing.upper || [];
          var hasMin3 = upperB.some(function (u) { return ((u - bassRoot) % 12 + 12) % 12 === 3; });
          var hasDim5 = upperB.some(function (u) { return ((u - bassRoot) % 12 + 12) % 12 === 6; });
          if (bassFeel === 'octave' && beats >= 2) {
            var stepB = Math.floor(beats);
            for (var bi = 0; bi < stepB; bi++) {
              var bNote = (bi % 2 === 1) ? Math.min(64, bassRoot + 12) : bassRoot;
              var bStart = startTick + bi * ppqn;
              var bEnd = bStart + ppqn - 20;
              bassEvents.push({ tick: bStart, bytes: [0x92, bNote, bi === 0 ? 96 : 78] });
              bassEvents.push({ tick: bEnd, bytes: [0x82, bNote, 0] });
            }
          } else if (bassFeel === 'fifth' && beats >= 2) {
            var halfTicks = Math.floor(slotTicks / 2);
            bassEvents.push({ tick: startTick, bytes: [0x92, bassRoot, 96] });
            bassEvents.push({ tick: startTick + halfTicks - 20, bytes: [0x82, bassRoot, 0] });
            var fifthNote = Math.min(64, bassRoot + (hasDim5 ? 6 : 7));
            bassEvents.push({ tick: startTick + halfTicks, bytes: [0x92, fifthNote, 84] });
            bassEvents.push({ tick: endTick, bytes: [0x82, fifthNote, 0] });
          } else if (bassFeel === 'walking' && beats >= 2) {
            var wSteps = Math.round(beats);
            var nBass = nextVoicing && typeof nextVoicing.bass === 'number' ? nextVoicing.bass : bassRoot;
            var approach = nBass > bassRoot ? nBass - 1 : nBass + 1;
            var walkPool = wSteps <= 2
              ? [bassRoot, approach]
              : [bassRoot, bassRoot + (hasMin3 ? 3 : 4), bassRoot + (hasDim5 ? 6 : 7), approach];
            for (var wi = 0; wi < wSteps; wi++) {
              var wMidi = Math.max(24, Math.min(84, walkPool[wi % walkPool.length]));
              var wStart = startTick + wi * ppqn;
              var wEnd = wStart + ppqn - 20;
              bassEvents.push({ tick: wStart, bytes: [0x92, wMidi, wi === 0 ? 96 : 82] });
              bassEvents.push({ tick: wEnd, bytes: [0x82, wMidi, 0] });
            }
          } else if (bassFeel === 'subDrop') {
            var subMidi = Math.max(33, Math.min(60, bassRoot - 12));
            bassEvents.push({ tick: startTick, bytes: [0x92, subMidi, 98] });
            bassEvents.push({ tick: endTick, bytes: [0x82, subMidi, 0] });
          } else if (bassFeel === 'pedal') {
            var pedTot8 = Math.max(2, Math.round(beats * 2));
            for (var p8 = 0; p8 < pedTot8; p8++) {
              var pStart = startTick + p8 * ticksPerEighth;
              var pEnd = pStart + Math.floor(ticksPerEighth * 0.86);
              bassEvents.push({ tick: pStart, bytes: [0x92, pedalMidiBase, p8 % 2 === 0 ? 92 : 74] });
              bassEvents.push({ tick: pEnd, bytes: [0x82, pedalMidiBase, 0] });
            }
          } else if (bassFeel === 'syncopated') {
            var synSteps = [0, 3, 6, 8, 10, 14];
            var tot16B = lItem.sixteenthSteps || Math.round(beats * 4);
            var b5th = Math.min(64, bassRoot + (hasDim5 ? 6 : 7));
            for (var si = 0; si < synSteps.length; si++) {
              var sSt = synSteps[si];
              if (sSt >= tot16B) continue;
              var sNx = (si + 1 < synSteps.length && synSteps[si + 1] < tot16B) ? synSteps[si + 1] : tot16B;
              var swTicksB = (sSt % 2 === 1) ? Math.round((effSwing / 100) * 0.45 * ticksPerSixteenth) : 0;
              var syStart = startTick + sSt * ticksPerSixteenth + swTicksB;
              var syDur = Math.max(18, Math.floor(((sNx - sSt) * ticksPerSixteenth - swTicksB) * 0.84));
              var syNote = si % 3 === 2 ? b5th : bassRoot;
              bassEvents.push({ tick: syStart, bytes: [0x92, syNote, sSt === 0 ? 98 : 84] });
              bassEvents.push({ tick: syStart + syDur, bytes: [0x82, syNote, 0] });
            }
          } else {
            bassEvents.push({ tick: startTick, bytes: [0x92, bassRoot, 94] });
            bassEvents.push({ tick: endTick, bytes: [0x82, bassRoot, 0] });
          }
        }

        if (!songState.muteDrums) {
          var isLastChordInPass = (c === sec.chords.length - 1);
          for (var st16 = 0; st16 < lItem.sixteenthSteps; st16++) {
            var stepInBar = (lItem.startSixteenth + st16) % 16;
            var curBarIdx = barCounter + Math.floor((lItem.startSixteenth + st16) / 16);
            var perFill = (fillFreqGlobal === 'every4' && curBarIdx % 4 === 3 && stepInBar >= 12) ||
              (fillFreqGlobal === 'every2' && curBarIdx % 2 === 1 && stepInBar >= 12);
            var trFill = hasFill && isLastChordInPass && st16 >= lItem.sixteenthSteps - 4;
            var fillSub = (trFill || perFill)
              ? (trFill ? (st16 - (lItem.sixteenthSteps - 4)) : (stepInBar - 12))
              : null;
            var swTicksD = (stepInBar % 2 === 1) ? Math.round((effSwing / 100) * 0.45 * ticksPerSixteenth) : 0;
            var dTick = startTick + st16 * ticksPerSixteenth + swTicksD;
            var hits = getMidiDrumEventsForStep(groove, stepInBar, dTick, fillSub, customPat, drumKit);
            for (var dh = 0; dh < hits.length; dh++) {
              if (hits[dh].note === 42 && activeOpenHatOffIdx !== -1 && dTick < activeOpenHatOffTick) {
                drumEvents[activeOpenHatOffIdx].tick = Math.max(drumEvents[activeOpenHatOffIdx].tick - 1, dTick - 2);
                activeOpenHatOffIdx = -1;
              }
              var rawLen = hits[dh].len;
              var clampedLen = (stepInBar % 2 === 1)
                ? Math.max(15, Math.min(rawLen, (ticksPerSixteenth - swTicksD) - 6))
                : rawLen;
              drumEvents.push({ tick: dTick, bytes: [0x99, hits[dh].note, hits[dh].vel] });
              drumEvents.push({ tick: dTick + clampedLen, bytes: [0x89, hits[dh].note, 0] });
              if (hits[dh].note === 46) {
                activeOpenHatOffIdx = drumEvents.length - 1;
                activeOpenHatOffTick = dTick + clampedLen;
              }
            }
          }
        }
      }
      barCounter += Math.ceil(layout.totalSixteenthSteps / 16);

      var useHarmony = (NS.Melody && NS.Melody.isSectionHarmonyEnabled)
        ? NS.Melody.isSectionHarmonyEnabled(sec, songState.harmonyVoice)
        : (sec.harmonyBoost === 'on' || (sec.harmonyBoost !== 'off' && Boolean(songState.harmonyVoice)));
      if (!songState.muteMelody && sec.melodyNotes && sec.melodyNotes.length > 0) {
        var maxSteps = layout.totalEighthSteps;
        for (var m = 0; m < sec.melodyNotes.length; m++) {
          var nt = sec.melodyNotes[m];
          if (nt.step >= maxSteps) continue;
          var nStart = tickCursor + nt.step * ticksPerEighth;
          var maxEndTick = tickCursor + secTotalTicks - 20;
          var nEnd = Math.max(nStart + 20, Math.min(maxEndTick, nStart + Math.max(1, nt.len || 1) * ticksPerEighth - 20));
          var pitch = Math.max(0, Math.min(127, nt.midi));
          var vel = Math.round((nt.vel || 0.8) * 110);
          melodyEvents.push({ tick: nStart, bytes: [0x91, pitch, vel] });
          melodyEvents.push({ tick: nEnd, bytes: [0x81, pitch, 0] });
        }
        if (useHarmony && NS.Melody && NS.Melody.buildSubtleHarmonyNotes) {
          var midiHarmNotes = NS.Melody.buildSubtleHarmonyNotes(
            sec.melodyNotes,
            sec.chords,
            sec.chordBeats,
            { tonicPc: songState.tonicPc, modeKey: songState.modeKey },
            { maxSteps: maxSteps }
          );
          for (var hm = 0; hm < midiHarmNotes.length; hm++) {
            var hnt = midiHarmNotes[hm];
            var hStart = tickCursor + hnt.step * ticksPerEighth;
            var hMaxEnd = tickCursor + secTotalTicks - 20;
            var hEnd = Math.max(hStart + 20, Math.min(hMaxEnd, hStart + Math.max(1, hnt.len || 1) * ticksPerEighth - 20));
            var hPitch = Math.max(0, Math.min(127, hnt.midi));
            var hVel = Math.max(18, Math.min(127, Math.round((hnt.vel || 0.28) * 110)));
            harmonyEvents.push({ tick: hStart, bytes: [0x93, hPitch, hVel] });
            harmonyEvents.push({ tick: hEnd, bytes: [0x83, hPitch, 0] });
          }
        }
      }

      tickCursor += secTotalTicks;
    }

    var track0 = buildTrackChunk(tempoEvents);
    var track1 = buildTrackChunk(chordEvents);
    var track2 = buildTrackChunk(bassEvents);
    var track3 = buildTrackChunk(melodyEvents);
    var track4 = buildTrackChunk(harmonyEvents);
    var track5 = buildTrackChunk(drumEvents);

    var header = [];
    pushStringBytes(header, 'MThd');
    pushUint32BE(header, 6);
    pushUint16BE(header, 1); // Format 1
    pushUint16BE(header, 6); // 6 tracks (Tempo/Markers, Chords, Bass, Melody, Harmony, GM Drums)
    pushUint16BE(header, ppqn);

    var out = header.concat(track0, track1, track2, track3, track4, track5);
    return new Uint8Array(out);
  }

  function exportMidiFile(songState, opts) {
    var bytes = buildMidiBytes(songState, opts);
    var blob = new Blob([bytes], { type: 'audio/midi' });
    var suffix = opts && opts.scope === 'section' ? '-section.mid' : '.mid';
    triggerDownload(blob, slugify(songState.title) + suffix);
    return bytes;
  }

  // --- OfflineAudioContext WAV Renderer ---
  function encodeWavBuffer(audioBuffer) {
    var numChannels = audioBuffer.numberOfChannels;
    var sampleRate = audioBuffer.sampleRate;
    var length = audioBuffer.length;
    var bytesPerSample = 2;
    var blockAlign = numChannels * bytesPerSample;
    var dataSize = length * blockAlign;
    var buffer = new ArrayBuffer(44 + dataSize);
    var view = new DataView(buffer);

    function writeStr(offset, str) {
      for (var i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    }

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataSize, true);

    var channels = [];
    for (var ch = 0; ch < numChannels; ch++) {
      channels.push(audioBuffer.getChannelData(ch));
    }

    var offset = 44;
    for (var i = 0; i < length; i++) {
      for (var c = 0; c < numChannels; c++) {
        var sample = Math.max(-1, Math.min(1, channels[c][i]));
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        offset += 2;
      }
    }

    return new Blob([buffer], { type: 'audio/wav' });
  }

  function renderWavBlobForState(songState, opts) {
    var OfflineCtx = global.OfflineAudioContext || global.webkitOfflineAudioContext;
    if (!OfflineCtx) {
      return Promise.reject(new Error('OfflineAudioContext not supported in this browser.'));
    }

    var scoped = getSectionsForScope(songState, opts);
    var sections = scoped.map(function (it) { return it.data; });
    var totalSixteenths = 0;
    for (var s = 0; s < sections.length; s++) {
      if (sections[s] && sections[s].chords && sections[s].chords.length) {
        totalSixteenths += Theory.getChordStepLayout(sections[s].chords.length, sections[s].chordBeats).totalSixteenthSteps;
      }
    }
    if (totalSixteenths === 0) {
      return Promise.reject(new Error('Add at least one chord before exporting WAV audio.'));
    }

    var bpm = Math.max(45, Math.min(220, Number(songState.bpm) || 100));
    var secPerSixteenth = (60 / bpm) / 4;
    var tailSec = 1.5;
    var totalDuration = totalSixteenths * secPerSixteenth + tailSec;
    if (totalDuration > 600) {
      return Promise.reject(new Error('Export duration exceeds 10-minute safety cap. Reduce section repeats or BPM.'));
    }
    var sampleRate = 44100;
    var offline = new OfflineCtx(2, Math.ceil(totalDuration * sampleRate), sampleRate);

    var dry = offline.createGain();
    var wet = offline.createGain();
    var needsReverb = !(songState.muteChords && songState.muteBass && songState.muteMelody && songState.muteDrums);
    var reverbHp = null;
    var conv = null;
    if (needsReverb) {
      reverbHp = offline.createBiquadFilter();
      reverbHp.type = 'highpass';
      reverbHp.frequency.value = 190;
      reverbHp.Q.value = 0.707;
      conv = offline.createConvolver();
      conv.buffer = Audio.createReverbIR(offline, 1.15, 2.6);
    }
    var comp = offline.createDynamicsCompressor();
    comp.threshold.value = -13;
    comp.knee.value = 12;
    comp.ratio.value = 4.2;
    comp.attack.value = 0.003;
    comp.release.value = 0.16;
    var preClip = offline.createGain();
    preClip.gain.value = 0.82;
    var softClip = offline.createWaveShaper();
    if (Audio && Audio.createSoftClipCurve) {
      softClip.curve = Audio.createSoftClipCurve(offline);
      softClip.oversample = 'none';
    }
    var rawVol = Number(songState.volume);
    var master = offline.createGain();
    master.gain.value = Number.isFinite(rawVol) ? Math.max(0, Math.min(1, rawVol)) : 0.85;

    var rawRev = Number(songState.reverbMix);
    var reverbMix = Number.isFinite(rawRev) ? Math.max(0, Math.min(1, rawRev)) : 0.28;
    dry.gain.value = 1 - reverbMix * 0.45;
    wet.gain.value = needsReverb ? reverbMix : 0;

    dry.connect(comp);
    if (needsReverb && conv && reverbHp) {
      reverbHp.connect(conv);
      conv.connect(wet);
      wet.connect(comp);
    }
    comp.connect(preClip);
    preClip.connect(softClip);
    softClip.connect(master);
    master.connect(offline.destination);

    // Single-pass routing matching live ensureContext() graph
    var chordDest = { dry: dry, wet: reverbHp };
    var leadDest = { dry: dry, wet: reverbHp };
    var drumDest = { dry: dry, wet: reverbHp };

    // Schedule chords, melody, and drums onto offline graph honoring variable beats, fills, swing, custom kits & stems
    var timeCursor = 0.05;
    var prevUpper = null;
    var barCounterWav = 0;
    var fillFreqWav = songState.fillFrequency || 'transitions';
    var pedalMidiWav = 36 + Theory.mod12(songState.tonicPc || 0);
    if (pedalMidiWav < 38) pedalMidiWav += 12;

    for (var i = 0; i < sections.length; i++) {
      var sec = sections[i];
      var secName = scoped[i].name || '';
      if (!sec || !sec.chords || sec.chords.length === 0) continue;

      var secLayout = Theory.getChordStepLayout(sec.chords.length, sec.chordBeats);
      var secVoicings = [];
      for (var vc = 0; vc < sec.chords.length; vc++) {
        var cObj = Theory.parseChord(sec.chords[vc]);
        var vv = Theory.getVoicingMidi(cObj, prevUpper, songState.smartVoiceLeading !== false);
        prevUpper = vv.upper;
        secVoicings.push(vv);
      }

      var hasFill = typeof sec.fillAtEnd === 'boolean'
        ? sec.fillAtEnd
        : (fillFreqWav !== 'off' && i < sections.length - 1 && secName !== 'Outro');

      var secInst = sec.instrument || songState.instrument;
      var secPlayStyle = sec.playStyle || songState.playStyle;
      var secBassFeel = sec.bassFeel || songState.bassFeel;
      var secGroove = sec.groove || songState.groove;
      var secKit = sec.drumKit || songState.drumKit || (Audio && Audio.getGroovePreset ? Audio.getGroovePreset(secGroove).kit : 'studio') || 'studio';
      var secPat = (sec.useCustomBeat && sec.beatPattern) ? sec.beatPattern : (secGroove === 'custom' ? songState.beatPattern : null);
      var rawSwW = (sec.swing !== undefined && sec.swing !== null && sec.swing !== '')
        ? Number(sec.swing)
        : (typeof songState.swing === 'number' ? songState.swing : (Audio && Audio.getDefaultSwingForGroove ? Audio.getDefaultSwingForGroove(secGroove) : 0));
      var effSwW = Math.max(0, Math.min(65, Number(rawSwW) || 0));

      for (var c = 0; c < sec.chords.length; c++) {
        var lItem = secLayout.items[c];
        var chordTime = timeCursor + lItem.startSixteenth * secPerSixteenth;
        var chordDur = lItem.sixteenthSteps * secPerSixteenth;
        var voicing = secVoicings[c];
        var nextVoicing = secVoicings[(c + 1) % secVoicings.length];

        if (!songState.muteBass || !songState.muteChords) {
          Audio.scheduleChordVoices(offline, chordDest, voicing.all, chordTime, chordDur, {
            instrument: secInst,
            playStyle: secPlayStyle,
            bassFeel: secBassFeel,
            beats: lItem.beats,
            swing: effSwW,
            pedalMidi: pedalMidiWav,
            nextBassMidi: nextVoicing.all[0],
            muteBass: Boolean(songState.muteBass),
            muteChords: Boolean(songState.muteChords)
          });
        }

        if (!songState.muteDrums && secGroove && secGroove !== 'off' && secGroove !== 'chordsOnly' && secGroove !== 'none') {
          var isLastInPass = (c === sec.chords.length - 1);
          for (var st = 0; st < lItem.sixteenthSteps; st++) {
            var stepInBar = (lItem.startSixteenth + st) % 16;
            var curBarWav = barCounterWav + Math.floor((lItem.startSixteenth + st) / 16);
            var perFillW = (fillFreqWav === 'every4' && curBarWav % 4 === 3 && stepInBar >= 12) ||
              (fillFreqWav === 'every2' && curBarWav % 2 === 1 && stepInBar >= 12);
            var trFillW = hasFill && isLastInPass && st >= lItem.sixteenthSteps - 4;
            var swOffW = (stepInBar % 2 === 1) ? (effSwW / 100) * 0.45 * secPerSixteenth : 0;
            var hitTime = chordTime + st * secPerSixteenth + swOffW;
            if ((trFillW || perFillW) && secGroove !== 'click' && Audio.scheduleDrumFillStep) {
              var subFillW = trFillW ? (st - (lItem.sixteenthSteps - 4)) : (stepInBar - 12);
              Audio.scheduleDrumFillStep(offline, drumDest, subFillW, hitTime, secKit);
            } else {
              Audio.scheduleDrumStep(offline, drumDest, secGroove, stepInBar, hitTime, secPat, secKit);
            }
          }
        }
      }
      barCounterWav += Math.ceil(secLayout.totalSixteenthSteps / 16);

      var useHarmonyWav = (NS.Melody && NS.Melody.isSectionHarmonyEnabled)
        ? NS.Melody.isSectionHarmonyEnabled(sec, songState.harmonyVoice)
        : (sec.harmonyBoost === 'on' || (sec.harmonyBoost !== 'off' && Boolean(songState.harmonyVoice)));
      if (!songState.muteMelody && sec.melodyNotes && sec.melodyNotes.length > 0) {
        var maxSteps = secLayout.totalEighthSteps;
        for (var m = 0; m < sec.melodyNotes.length; m++) {
          var nt = sec.melodyNotes[m];
          if (nt.step >= maxSteps) continue;
          var nTime = timeCursor + nt.step * secPerSixteenth * 2;
          var clampedLenW = Math.min(maxSteps - nt.step, Math.max(1, nt.len || 1));
          var nDur = clampedLenW * secPerSixteenth * 2 * 0.92;
          Audio.scheduleMelodyNote(offline, leadDest, nt.midi, nTime, nDur, nt.vel || 0.82, songState.leadTimbre);
        }
        if (useHarmonyWav && NS.Melody && NS.Melody.buildSubtleHarmonyNotes) {
          var wavHarmNotes = NS.Melody.buildSubtleHarmonyNotes(
            sec.melodyNotes,
            sec.chords,
            sec.chordBeats,
            { tonicPc: songState.tonicPc, modeKey: songState.modeKey },
            { maxSteps: maxSteps }
          );
          for (var hw = 0; hw < wavHarmNotes.length; hw++) {
            var hntW = wavHarmNotes[hw];
            var hTime = timeCursor + hntW.step * secPerSixteenth * 2;
            var hDur = Math.max(1, hntW.len || 1) * secPerSixteenth * 2 * 0.92;
            Audio.scheduleMelodyNote(offline, leadDest, hntW.midi, hTime + 0.008, hDur, hntW.vel, 'harmonyBacking');
          }
        }
      }

      timeCursor += secLayout.totalSixteenthSteps * secPerSixteenth;
    }

    return offline.startRendering().then(function (renderedBuffer) {
      return encodeWavBuffer(renderedBuffer);
    });
  }

  function exportWavFile(songState, opts) {
    var suffix = opts && opts.scope === 'section' ? '-section.wav' : '.wav';
    return renderWavBlobForState(songState, opts).then(function (wavBlob) {
      triggerDownload(wavBlob, slugify(songState.title) + suffix);
      return wavBlob;
    });
  }

  function crc32Bytes(u8) {
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < u8.length; i++) {
      crc ^= u8[i];
      for (var b = 0; b < 8; b++) {
        crc = (crc & 1) ? ((crc >>> 1) ^ 0xEDB88320) : (crc >>> 1);
      }
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function buildStoreZipBlob(files) {
    var enc = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
    function encodeUtf8(str) {
      if (enc) return enc.encode(str);
      var arr = [];
      for (var i = 0; i < str.length; i++) arr.push(str.charCodeAt(i) & 0xFF);
      return new Uint8Array(arr);
    }
    var localParts = [];
    var centralParts = [];
    var offset = 0;
    files.forEach(function (f) {
      var nameBytes = encodeUtf8(f.name);
      var dataBytes = new Uint8Array(f.buffer);
      var crc = crc32Bytes(dataBytes);
      var lhdr = new Uint8Array(30 + nameBytes.length);
      var lv = new DataView(lhdr.buffer);
      lv.setUint32(0, 0x04034B50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, dataBytes.length, true);
      lv.setUint32(22, dataBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lhdr.set(nameBytes, 30);
      localParts.push(lhdr, dataBytes);

      var chdr = new Uint8Array(46 + nameBytes.length);
      var cv = new DataView(chdr.buffer);
      cv.setUint32(0, 0x02014B50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, dataBytes.length, true);
      cv.setUint32(24, dataBytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      chdr.set(nameBytes, 46);
      centralParts.push(chdr);

      offset += lhdr.length + dataBytes.length;
    });
    var centralSize = centralParts.reduce(function (s, p) { return s + p.length; }, 0);
    var eocd = new Uint8Array(22);
    var ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054B50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    return new Blob(localParts.concat(centralParts, [eocd]), { type: 'application/zip' });
  }

  function exportWavStems(songState, opts) {
    var specs = [
      { key: 'chords', muteChords: false, muteBass: true, muteMelody: true, muteDrums: true },
      { key: 'bass', muteChords: true, muteBass: false, muteMelody: true, muteDrums: true },
      { key: 'lead', muteChords: true, muteBass: true, muteMelody: false, muteDrums: true }
    ];
    var scopedSecs = getSectionsForScope(songState, opts);
    var hasActiveGroove = scopedSecs.some(function (s) {
      var g = (s.data && s.data.groove) || songState.groove;
      return g && g !== 'off' && g !== 'chordsOnly' && g !== 'none';
    });
    if (hasActiveGroove) {
      specs.push({ key: 'drums', muteChords: true, muteBass: true, muteMelody: true, muteDrums: false });
    }
    var baseSlug = slugify(songState.title);
    var filenames = [];
    var stemEntries = [];
    var chain = Promise.resolve();
    specs.forEach(function (sp) {
      chain = chain.then(function () {
        var stemState = Object.assign({}, songState, {
          muteChords: sp.muteChords,
          muteBass: sp.muteBass,
          muteMelody: sp.muteMelody,
          muteDrums: sp.muteDrums
        });
        return renderWavBlobForState(stemState, opts).then(function (blob) {
          return blob.arrayBuffer().then(function (buf) {
            var fname = baseSlug + '-stem-' + sp.key + '.wav';
            filenames.push(fname);
            stemEntries.push({ name: fname, buffer: buf });
          });
        });
      });
    });
    return chain.then(function () {
      var zipName = baseSlug + '-stems.zip';
      var zipBlob = buildStoreZipBlob(stemEntries);
      triggerDownload(zipBlob, zipName);
      return { count: filenames.length, filenames: filenames, zipFilename: zipName };
    });
  }

  // --- Songwriter Lead Sheet Formatter ---
  function renderLeadSheetText(songState) {
    var modeObj = Theory.MODES[songState.modeKey] || Theory.MODES.major;
    var keyName = Theory.getNoteName(songState.tonicPc, Theory.shouldPreferFlats(songState.tonicPc, songState.modeKey));
    var lines = [];
    lines.push('============================================================');
    lines.push('  ' + (songState.title || 'Untitled Song').toUpperCase());
    lines.push('  Key: ' + keyName + ' ' + modeObj.name + '  |  Tempo: ' + (songState.bpm || 100) + ' BPM');
    lines.push('============================================================');
    lines.push('');

    // Gather all chords for capo advisor
    var allChordObjs = [];
    var order = songState.sectionOrder || ['Verse', 'Pre-Chorus', 'Chorus', 'Bridge'];
    for (var s = 0; s < order.length; s++) {
      var sec = songState.sections[order[s]];
      if (!sec || (!sec.chords.length && !sec.lyrics.trim())) continue;

      lines.push('[' + order[s].toUpperCase() + ']');
      if (sec.chords.length > 0) {
        var romans = sec.chords.map(function (sym) {
          var p = Theory.parseChord(sym);
          if (p) allChordObjs.push(p);
          return p ? Theory.getRomanForChord(p.rootPc, p.baseQuality, songState.tonicPc, songState.modeKey) : '?';
        });
        lines.push('Chords : | ' + sec.chords.join(' | ') + ' |');
        lines.push('Roman  : | ' + romans.join(' | ') + ' |');
      } else {
        lines.push('Chords : (none)');
      }

      if (sec.lyrics && sec.lyrics.trim()) {
        lines.push('Lyrics :');
        var lyricLines = sec.lyrics.split(/\r?\n/);
        var nonBlankIdx = 0;
        for (var l = 0; l < lyricLines.length; l++) {
          var lText = lyricLines[l].trim();
          if (!lText) {
            lines.push('');
          } else {
            var syl = estimateLineSyllables(lText);
            var barChord = (sec.chords && sec.chords.length > 0 && lText.indexOf('[') !== 0)
              ? ('[' + sec.chords[nonBlankIdx % sec.chords.length] + '] ')
              : '';
            lines.push('  ' + barChord + lText + '   [' + syl + ' syl]');
            nonBlankIdx++;
          }
        }
      }
      lines.push('');
    }

    if (allChordObjs.length > 0) {
      var capos = Theory.getCapoRecommendations(allChordObjs);
      if (capos.length > 0) {
        lines.push('GUITAR CAPO SUGGESTIONS:');
        for (var c = 0; c < capos.length; c++) {
          lines.push('  • ' + capos[c].label + ': play ' + capos[c].playedChords.join(' - '));
        }
      }
    }

    return lines.join('\n');
  }

  // --- Broad Export Formatters: ChordPro, ABC, MusicXML 4.0, Guitar Tab & Markdown ---
  function renderChordProText(songState, opts) {
    var preferFlats = Theory.shouldPreferFlats(songState.tonicPc, songState.modeKey);
    var keyName = Theory.getNoteName(songState.tonicPc, preferFlats);
    var modeObj = Theory.MODES[songState.modeKey] || Theory.MODES.major;
    var capo = Math.max(0, Number(songState.activeCapo || 0));
    var bpl = Math.max(1, Number(songState.lyricBarsPerLine || 1));
    var scoped = getSectionsForScope(songState, opts);
    var out = [];
    out.push('{title: ' + String(songState.title || 'Untitled Song Sketch').replace(/[{}]/g, '') + '}');
    out.push('{key: ' + keyName + (songState.modeKey === 'minor' ? 'm' : ' ' + modeObj.shortName) + '}');
    out.push('{tempo: ' + (songState.bpm || 100) + '}');
    out.push('{time: 4/4}');
    if (capo > 0) {
      out.push('{capo: ' + capo + '}');
    }
    out.push('');

    function fmtCapoChord(sym) {
      return capo > 0 ? Theory.transposeChordSymbol(sym, -capo, preferFlats) : sym;
    }

    for (var s = 0; s < scoped.length; s++) {
      var name = scoped[s].name;
      var sec = scoped[s].data;
      var isChorus = name.toLowerCase().indexOf('chorus') !== -1;
      out.push('{comment: ' + name + '}');
      if (isChorus) out.push('{soc}');

      var lyricsLines = (sec.lyrics || '').split(/\r?\n/).filter(function (l) { return l.trim().length > 0; });
      if (lyricsLines.length > 0 && sec.chords && sec.chords.length > 0) {
        for (var l = 0; l < lyricsLines.length; l++) {
          var line = lyricsLines[l].trim();
          if (line.indexOf('[') !== -1) {
            out.push(line.replace(/\[([^\]]+)\]/g, function (_, inner) {
              return '[' + fmtCapoChord(inner) + ']';
            }));
          } else {
            var ch = fmtCapoChord(sec.chords[(l * bpl) % sec.chords.length]);
            out.push('[' + ch + ']' + line);
          }
        }
      } else if (sec.chords && sec.chords.length > 0) {
        out.push(sec.chords.map(function (c) { return '[' + fmtCapoChord(c) + ']  /  /  / '; }).join(' | '));
      }

      if (isChorus) out.push('{eoc}');
      out.push('');
    }
    return out.join('\n');
  }

  function exportChordProFile(songState, opts) {
    var txt = renderChordProText(songState, opts);
    triggerDownload(new Blob([txt], { type: 'text/plain;charset=utf-8' }), slugify(songState.title) + '.cho');
    return txt;
  }

  function getAbcKeyAccMap(fifths) {
    var map = { C: 0, D: 0, E: 0, F: 0, G: 0, A: 0, B: 0 };
    var sharpOrder = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
    var flatOrder = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
    for (var i = 0; i < Math.min(7, Math.max(0, fifths)); i++) map[sharpOrder[i]] = 1;
    for (var j = 0; j < Math.min(7, Math.max(0, -fifths)); j++) map[flatOrder[j]] = -1;
    return map;
  }

  function midiToAbcPitch(midi, preferFlats, barAccMap, keyAccMap) {
    var sharpMap = [['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0]];
    var flatMap = [['C', 0], ['D', -1], ['D', 0], ['E', -1], ['E', 0], ['F', 0], ['G', -1], ['G', 0], ['A', -1], ['A', 0], ['B', -1], ['B', 0]];
    var pc = Theory.mod12(midi);
    var oct = Math.floor(midi / 12) - 1;
    var pair = preferFlats ? flatMap[pc] : sharpMap[pc];
    var letter = pair[0];
    var desiredAcc = pair[1];
    var currentAcc = barAccMap && (letter in barAccMap) ? barAccMap[letter] : (keyAccMap ? keyAccMap[letter] : 0);

    var accPrefix = '';
    if (desiredAcc !== currentAcc) {
      accPrefix = desiredAcc === 1 ? '^' : desiredAcc === -1 ? '_' : '=';
      if (barAccMap) barAccMap[letter] = desiredAcc;
    }

    if (oct >= 5) {
      letter = letter.toLowerCase();
      var apos = '';
      for (var i = 5; i < oct; i++) apos += "'";
      return accPrefix + letter + apos;
    }
    var commas = '';
    for (var j = oct; j < 4; j++) commas += ',';
    return accPrefix + letter + commas;
  }

  function renderAbcNotation(songState, opts) {
    var fifths = getEffectiveFifths(songState);
    var preferFlats = Theory.shouldPreferFlats(songState.tonicPc, songState.modeKey);
    var keyName = Theory.getNoteName(songState.tonicPc, preferFlats);
    var abcModeSuffix = { major: '', minor: 'm', dorian: 'dor', mixolydian: 'mix', lydian: 'lyd', phrygian: 'phr' }[songState.modeKey] || '';
    var abcKey = keyName + abcModeSuffix;
    var keyAccMap = getAbcKeyAccMap(fifths);
    var scoped = getSectionsForScope(songState, opts);

    var lines = [];
    lines.push('X:1');
    lines.push('T:' + String(songState.title || 'Untitled Song Sketch').replace(/[\r\n]/g, ' '));
    lines.push('C:Orbital Fifths Studio');
    lines.push('M:4/4');
    lines.push('L:1/8');
    lines.push('Q:1/4=' + Math.max(45, Math.min(220, Number(songState.bpm) || 100)));
    lines.push('K:' + abcKey);

    for (var s = 0; s < scoped.length; s++) {
      var secName = scoped[s].name;
      var sec = scoped[s].data;
      var layout = Theory.getChordStepLayout(sec.chords.length, sec.chordBeats);
      var noteByStep = {};
      (sec.melodyNotes || []).forEach(function (nt) {
        noteByStep[nt.step] = nt;
      });

      var bars = [];
      for (var c = 0; c < layout.items.length; c++) {
        var it = layout.items[c];
        var chSym = String(sec.chords[c] || 'C').replace(/["\r\n]/g, '');
        var tokens = ['"' + chSym + '"'];
        var barAccMap = Object.assign({}, keyAccMap);
        var step = it.startEighth;
        while (step < it.endEighth) {
          var nt = noteByStep[step];
          if (nt) {
            var span = Math.min(it.endEighth - step, Math.max(1, nt.len || 1));
            tokens.push(midiToAbcPitch(nt.midi, preferFlats, barAccMap, keyAccMap) + (span > 1 ? String(span) : ''));
            step += span;
          } else {
            var restLen = 0;
            while (step + restLen < it.endEighth && !noteByStep[step + restLen]) {
              restLen++;
            }
            tokens.push('z' + (restLen > 1 ? String(restLen) : ''));
            step += restLen;
          }
        }
        bars.push(tokens.join(' '));
      }
      lines.push('% [' + secName + ']');
      lines.push('| ' + bars.join(' | ') + ' |');
    }
    return lines.join('\n');
  }

  function exportAbcFile(songState, opts) {
    var txt = renderAbcNotation(songState, opts);
    triggerDownload(new Blob([txt], { type: 'text/vnd.abc;charset=utf-8' }), slugify(songState.title) + '.abc');
    return txt;
  }

  function escapeXml(str) {
    return String(str || '')
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getXmlKindForChord(parsed) {
    if (!parsed) return 'major';
    if (parsed.ext === 'm7b5') return 'half-diminished';
    if (parsed.ext === 'dim7') return 'diminished-seventh';
    if (parsed.baseQuality === 'dim') return 'diminished';
    if (parsed.ext === 'aug' || parsed.ext === 'aug7') return 'augmented';
    if (parsed.ext === 'sus4' || parsed.ext === '7sus4') return 'suspended-fourth';
    if (parsed.ext === 'sus2') return 'suspended-second';
    if (parsed.ext === '5') return 'power';
    if (parsed.ext === 'm7') return 'minor-seventh';
    if (parsed.ext === 'm9') return 'minor-ninth';
    if (parsed.ext === 'm6') return 'minor-sixth';
    if (parsed.ext === 'mmaj7') return 'major-minor';
    if (parsed.baseQuality === 'min') return 'minor';
    if (parsed.ext === 'maj7') return 'major-seventh';
    if (parsed.ext === 'maj9') return 'major-ninth';
    if (parsed.ext === '6') return 'major-sixth';
    if (parsed.ext === '9' || parsed.ext === '13') return 'dominant-ninth';
    if (parsed.ext === '7') return 'dominant';
    return 'major';
  }

  function decomposeEighths(len) {
    var vals = [8, 6, 4, 3, 2, 1];
    var out = [];
    var rem = Math.max(1, len);
    while (rem > 0) {
      for (var i = 0; i < vals.length; i++) {
        if (vals[i] <= rem) {
          out.push(vals[i]);
          rem -= vals[i];
          break;
        }
      }
    }
    return out;
  }

  function xmlTypeAndDot(durEighths) {
    if (durEighths === 8) return { type: 'whole', dot: false };
    if (durEighths === 6) return { type: 'half', dot: true };
    if (durEighths === 4) return { type: 'half', dot: false };
    if (durEighths === 3) return { type: 'quarter', dot: true };
    if (durEighths === 2) return { type: 'quarter', dot: false };
    return { type: 'eighth', dot: false };
  }

  function renderMusicXml(songState, opts) {
    var preferFlats = Theory.shouldPreferFlats(songState.tonicPc, songState.modeKey);
    var fifths = getEffectiveFifths(songState);
    var modeXml = (songState.modeKey === 'minor' || songState.modeKey === 'dorian' || songState.modeKey === 'phrygian') ? 'minor' : 'major';
    var scoped = getSectionsForScope(songState, opts);
    var bpm = Math.max(45, Math.min(220, Number(songState.bpm) || 100));

    var out = [];
    out.push('<?xml version="1.0" encoding="UTF-8"?>');
    out.push('<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">');
    out.push('<score-partwise version="4.0">');
    out.push('  <work><work-title>' + escapeXml(songState.title || 'Untitled Song Sketch') + '</work-title></work>');
    out.push('  <part-list><score-part id="P1"><part-name>Lead Sheet &amp; Chords</part-name></score-part></part-list>');
    out.push('  <part id="P1">');

    var measureNum = 1;
    var stepMap = [
      ['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0],
      ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0]
    ];
    if (preferFlats) {
      stepMap = [
        ['C', 0], ['D', -1], ['D', 0], ['E', -1], ['E', 0], ['F', 0],
        ['G', -1], ['G', 0], ['A', -1], ['A', 0], ['B', -1], ['B', 0]
      ];
    }

    var prevTimeBeats = 4;
    for (var s = 0; s < scoped.length; s++) {
      var secName = scoped[s].name;
      var sec = scoped[s].data;
      var layout = Theory.getChordStepLayout(sec.chords.length, sec.chordBeats);
      var chordAtStep = {};
      for (var c = 0; c < layout.items.length; c++) {
        chordAtStep[layout.items[c].startEighth] = sec.chords[c] || 'C';
      }
      var noteByStep = {};
      (sec.melodyNotes || []).forEach(function (nt) {
        if (nt.step >= 0 && nt.step < layout.totalEighthSteps) noteByStep[nt.step] = nt;
      });

      var carryNote = null;
      var mStart = 0;
      while (mStart < layout.totalEighthSteps) {
        var mLen = Math.min(8, layout.totalEighthSteps - mStart);
        var mBeats = Math.max(1, Math.round(mLen / 2));
        out.push('    <measure number="' + measureNum + '">');
        if (measureNum === 1 || mStart === 0) {
          out.push('      <direction placement="above"><direction-type><rehearsal>' + escapeXml(secName) + '</rehearsal></direction-type>');
          if (measureNum === 1) out.push('        <sound tempo="' + bpm + '"/>');
          out.push('      </direction>');
        }
        if (measureNum === 1 || mBeats !== prevTimeBeats) {
          out.push('      <attributes>');
          if (measureNum === 1) {
            out.push('        <divisions>2</divisions>');
            out.push('        <key><fifths>' + fifths + '</fifths><mode>' + modeXml + '</mode></key>');
          }
          out.push('        <time><beats>' + mBeats + '</beats><beat-type>4</beat-type></time>');
          if (measureNum === 1) out.push('        <clef><sign>G</sign><line>2</line></clef>');
          out.push('      </attributes>');
          prevTimeBeats = mBeats;
        }

        var curStep = mStart;
        var mEnd = mStart + mLen;
        while (curStep < mEnd) {
          if (chordAtStep[curStep]) {
            var parsed = Theory.parseChord(chordAtStep[curStep]);
            var rPc = parsed ? parsed.rootPc : 0;
            var rInfo = stepMap[Theory.mod12(rPc)];
            out.push('      <harmony>');
            out.push('        <root><root-step>' + rInfo[0] + '</root-step>' + (rInfo[1] !== 0 ? '<root-alter>' + rInfo[1] + '</root-alter>' : '') + '</root>');
            out.push('        <kind>' + getXmlKindForChord(parsed) + '</kind>');
            if (parsed && parsed.bassPc !== parsed.rootPc) {
              var bInfo = stepMap[Theory.mod12(parsed.bassPc)];
              out.push('        <bass><bass-step>' + bInfo[0] + '</bass-step>' + (bInfo[1] !== 0 ? '<bass-alter>' + bInfo[1] + '</bass-alter>' : '') + '</bass>');
            }
            out.push('      </harmony>');
          }

          var srcNote = carryNote ? null : noteByStep[curStep];
          if (carryNote || srcNote) {
            var midi = carryNote ? carryNote.midi : srcNote.midi;
            var remTotal = carryNote ? carryNote.rem : Math.max(1, srcNote.len || 1);
            var hadTieIn = Boolean(carryNote);
            var segLen = Math.min(mEnd - curStep, remTotal);
            var segParts = decomposeEighths(segLen);
            var willTieOut = remTotal > segLen;
            carryNote = willTieOut ? { midi: midi, rem: remTotal - segLen } : null;

            var pc = Theory.mod12(midi);
            var oct = Math.floor(midi / 12) - 1;
            var nInfo = stepMap[pc];
            var subCursor = curStep;
            for (var sp = 0; sp < segParts.length; sp++) {
              var pDur = segParts[sp];
              var td = xmlTypeAndDot(pDur);
              var tieStart = (sp < segParts.length - 1) || willTieOut;
              var tieStop = (sp > 0) || hadTieIn;
              var tieTags = (tieStop ? '<tie type="stop"/>' : '') + (tieStart ? '<tie type="start"/>' : '');
              var nots = (tieStop || tieStart)
                ? ('<notations>' + (tieStop ? '<tied type="stop"/>' : '') + (tieStart ? '<tied type="start"/>' : '') + '</notations>')
                : '';
              out.push('      <note><pitch><step>' + nInfo[0] + '</step>' + (nInfo[1] !== 0 ? '<alter>' + nInfo[1] + '</alter>' : '') + '<octave>' + oct + '</octave></pitch><duration>' + pDur + '</duration>' + tieTags + '<type>' + td.type + '</type>' + (td.dot ? '<dot/>' : '') + nots + '</note>');
              subCursor += pDur;
            }
            curStep += segLen;
          } else {
            var rDur = 1;
            while (curStep + rDur < mEnd && !noteByStep[curStep + rDur] && !chordAtStep[curStep + rDur]) {
              rDur++;
            }
            if (curStep === mStart && rDur === mLen && mLen === 8) {
              out.push('      <note><rest measure="yes"/><duration>8</duration></note>');
            } else {
              var restParts = decomposeEighths(rDur);
              for (var rp = 0; rp < restParts.length; rp++) {
                var rd = restParts[rp];
                var rtd = xmlTypeAndDot(rd);
                out.push('      <note><rest/><duration>' + rd + '</duration><type>' + rtd.type + '</type>' + (rtd.dot ? '<dot/>' : '') + '</note>');
              }
            }
            curStep += rDur;
          }
        }
        out.push('    </measure>');
        measureNum++;
        mStart += mLen;
      }
    }

    out.push('  </part>');
    out.push('</score-partwise>');
    return out.join('\n');
  }

  function exportMusicXmlFile(songState, opts) {
    var xml = renderMusicXml(songState, opts);
    triggerDownload(new Blob([xml], { type: 'application/vnd.recordare.musicxml+xml;charset=utf-8' }), slugify(songState.title) + '.musicxml');
    return xml;
  }

  function renderGuitarTabText(songState, opts) {
    var preferFlats = Theory.shouldPreferFlats(songState.tonicPc, songState.modeKey);
    var capo = Math.max(0, Number(songState.activeCapo || 0));
    var keyName = Theory.getNoteName(songState.tonicPc, preferFlats);
    var modeObj = Theory.MODES[songState.modeKey] || Theory.MODES.major;
    var scoped = getSectionsForScope(songState, opts);
    var out = [];
    out.push((songState.title || 'Untitled Song Sketch') + ' — 6-String Guitar Tablature');
    out.push('Key: ' + keyName + ' ' + modeObj.shortName + ' | Tempo: ' + (songState.bpm || 100) + ' BPM' + (capo > 0 ? (' | Virtual Capo: Fret ' + capo) : ''));
    out.push('');

    var stringLabels = ['e|', 'B|', 'G|', 'D|', 'A|', 'E|'];
    for (var s = 0; s < scoped.length; s++) {
      var sec = scoped[s].data;
      if (!sec || !sec.chords || sec.chords.length === 0) continue;
      out.push('[' + scoped[s].name + ']');
      var headerLine = '  ';
      var rows = ['', '', '', '', '', ''];
      for (var c = 0; c < sec.chords.length; c++) {
        var targetSym = sec.chords[c];
        var shapeSym = capo > 0 ? Theory.transposeChordSymbol(targetSym, -capo, preferFlats) : targetSym;
        var shapeObj = Theory.parseChord(shapeSym) || Theory.parseChord(targetSym);
        var voicings = Theory.getGuitarVoicings ? Theory.getGuitarVoicings(shapeObj) : [Theory.getGuitarDiagram(shapeObj)];
        var diag = voicings[0] || Theory.getGuitarDiagram(shapeObj);
        var label = capo > 0 ? (shapeSym + '(' + targetSym + ')') : targetSym;
        var colW = Math.max(6, label.length + 2);
        headerLine += label + new Array(colW - label.length + 2).join(' ');
        for (var strIdx = 0; strIdx < 6; strIdx++) {
          var diagIdx = 5 - strIdx; // high 'e' first in tab
          var fr = diag.frets[diagIdx];
          var token = fr < 0 ? 'x' : String(fr);
          var dashes = new Array(Math.max(1, colW - token.length)).join('-');
          rows[strIdx] += '-' + token + dashes + '|';
        }
      }
      out.push(headerLine);
      for (var r = 0; r < 6; r++) {
        out.push(stringLabels[r] + rows[r]);
      }
      out.push('');
    }
    return out.join('\n');
  }

  function exportGuitarTabFile(songState, opts) {
    var txt = renderGuitarTabText(songState, opts);
    triggerDownload(new Blob([txt], { type: 'text/plain;charset=utf-8' }), slugify(songState.title) + '.tab.txt');
    return txt;
  }

  function renderMarkdownSummary(songState, opts) {
    var preferFlats = Theory.shouldPreferFlats(songState.tonicPc, songState.modeKey);
    var keyName = Theory.getNoteName(songState.tonicPc, preferFlats);
    var modeObj = Theory.MODES[songState.modeKey] || Theory.MODES.major;
    var scoped = getSectionsForScope(songState, opts);
    var lines = [];
    lines.push('# ' + (songState.title || 'Untitled Song Sketch'));
    lines.push('');
    lines.push('| Parameter | Value |');
    lines.push('| --- | --- |');
    lines.push('| Key & Mode | ' + keyName + ' ' + modeObj.name + ' |');
    lines.push('| Tempo | ' + (songState.bpm || 100) + ' BPM |');
    lines.push('| Sound / Groove | ' + (songState.instrument || 'feltPiano') + ' / ' + (songState.groove || 'pop') + ' |');
    lines.push('| Lead Timbre | ' + (songState.leadTimbre || 'vocalLead') + (songState.harmonyVoice ? ' (+3rd Harmony)' : '') + ' |');
    if (songState.activeCapo && Number(songState.activeCapo) > 0) {
      lines.push('| Virtual Capo | Fret ' + songState.activeCapo + ' |');
    }
    lines.push('');

    for (var s = 0; s < scoped.length; s++) {
      var sec = scoped[s].data;
      lines.push('## ' + scoped[s].name);
      if (sec.chords && sec.chords.length > 0) {
        var romans = sec.chords.map(function (sym) {
          var p = Theory.parseChord(sym);
          return p ? Theory.getRomanForChord(p.rootPc, p.baseQuality, songState.tonicPc, songState.modeKey) : '?';
        });
        var beats = sec.chords.map(function (_, idx) {
          return ((sec.chordBeats && sec.chordBeats[idx]) || 4) + 'b';
        });
        lines.push('- **Chords**: `' + sec.chords.join(' → ') + '`');
        lines.push('- **Roman Numerals**: `' + romans.join(' – ') + '`');
        lines.push('- **Harmonic Rhythm**: `' + beats.join(' | ') + '`');
      }
      if (sec.lyrics && sec.lyrics.trim()) {
        lines.push('');
        lines.push('```text');
        lines.push(sec.lyrics.trim());
        lines.push('```');
      }
      lines.push('');
    }
    return lines.join('\n');
  }

  function exportMarkdownFile(songState, opts) {
    var md = renderMarkdownSummary(songState, opts);
    triggerDownload(new Blob([md], { type: 'text/markdown;charset=utf-8' }), slugify(songState.title) + '.md');
    return md;
  }

  NS.Export = {
    estimateLineSyllables: estimateLineSyllables,
    getEndWordRhymeKey: getEndWordRhymeKey,
    buildMidiBytes: buildMidiBytes,
    exportMidiFile: exportMidiFile,
    renderWavBlobForState: renderWavBlobForState,
    exportWavFile: exportWavFile,
    exportWavStems: exportWavStems,
    renderLeadSheetText: renderLeadSheetText,
    renderChordProText: renderChordProText,
    exportChordProFile: exportChordProFile,
    renderAbcNotation: renderAbcNotation,
    exportAbcFile: exportAbcFile,
    renderMusicXml: renderMusicXml,
    exportMusicXmlFile: exportMusicXmlFile,
    renderGuitarTabText: renderGuitarTabText,
    exportGuitarTabFile: exportGuitarTabFile,
    renderMarkdownSummary: renderMarkdownSummary,
    exportMarkdownFile: exportMarkdownFile
  };
})(window);
