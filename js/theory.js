(function (global) {
  'use strict';

  var NS = (global.OrbitalFifths = global.OrbitalFifths || {});

  var NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

  var WHEEL_SLOTS = [
    { index: 0, major: 'C', minor: 'Am', dim: 'B°', majorPc: 0, minorPc: 9, dimPc: 11, keySig: '0', sharpsFlats: 0, preferFlats: false },
    { index: 1, major: 'G', minor: 'Em', dim: 'F#°', majorPc: 7, minorPc: 4, dimPc: 6, keySig: '1♯', sharpsFlats: 1, preferFlats: false },
    { index: 2, major: 'D', minor: 'Bm', dim: 'C#°', majorPc: 2, minorPc: 11, dimPc: 1, keySig: '2♯', sharpsFlats: 2, preferFlats: false },
    { index: 3, major: 'A', minor: 'F#m', dim: 'G#°', majorPc: 9, minorPc: 6, dimPc: 8, keySig: '3♯', sharpsFlats: 3, preferFlats: false },
    { index: 4, major: 'E', minor: 'C#m', dim: 'D#°', majorPc: 4, minorPc: 1, dimPc: 3, keySig: '4♯', sharpsFlats: 4, preferFlats: false },
    { index: 5, major: 'B', minor: 'G#m', dim: 'A#°', majorPc: 11, minorPc: 8, dimPc: 10, keySig: '5♯', sharpsFlats: 5, preferFlats: false },
    { index: 6, major: 'F#', altMajor: 'Gb', minor: 'D#m', altMinor: 'Ebm', dim: 'E#°', altDim: 'F°', majorPc: 6, minorPc: 3, dimPc: 5, keySig: '6♯/6♭', sharpsFlats: 6, preferFlats: false },
    { index: 7, major: 'Db', minor: 'Bbm', dim: 'C°', majorPc: 1, minorPc: 10, dimPc: 0, keySig: '5♭', sharpsFlats: -5, preferFlats: true },
    { index: 8, major: 'Ab', minor: 'Fm', dim: 'G°', majorPc: 8, minorPc: 5, dimPc: 7, keySig: '4♭', sharpsFlats: -4, preferFlats: true },
    { index: 9, major: 'Eb', minor: 'Cm', dim: 'D°', majorPc: 3, minorPc: 0, dimPc: 2, keySig: '3♭', sharpsFlats: -3, preferFlats: true },
    { index: 10, major: 'Bb', minor: 'Gm', dim: 'A°', majorPc: 10, minorPc: 7, dimPc: 9, keySig: '2♭', sharpsFlats: -2, preferFlats: true },
    { index: 11, major: 'F', minor: 'Dm', dim: 'E°', majorPc: 5, minorPc: 2, dimPc: 4, keySig: '1♭', sharpsFlats: -1, preferFlats: true }
  ];

  var MODES = {
    major: { key: 'major', name: 'Major (Ionian)', shortName: 'Major', fifthsShift: 0, scale: [0, 2, 4, 5, 7, 9, 11] },
    minor: { key: 'minor', name: 'Natural Minor (Aeolian)', shortName: 'Minor', fifthsShift: -3, scale: [0, 2, 3, 5, 7, 8, 10] },
    dorian: { key: 'dorian', name: 'Dorian', shortName: 'Dorian', fifthsShift: -2, scale: [0, 2, 3, 5, 7, 9, 10] },
    mixolydian: { key: 'mixolydian', name: 'Mixolydian', shortName: 'Mixolydian', fifthsShift: -1, scale: [0, 2, 4, 5, 7, 9, 10] },
    lydian: { key: 'lydian', name: 'Lydian', shortName: 'Lydian', fifthsShift: 1, scale: [0, 2, 4, 6, 7, 9, 11] },
    phrygian: { key: 'phrygian', name: 'Phrygian', shortName: 'Phrygian', fifthsShift: -4, scale: [0, 1, 3, 5, 7, 8, 10] }
  };

  var LETTER_BASE_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  function mod12(n) {
    return ((n % 12) + 12) % 12;
  }

  function parseNoteName(str) {
    if (!str || typeof str !== 'string') return null;
    var s = str.trim().replace(/♯/g, '#').replace(/♭/g, 'b');
    var m = /^([A-Ga-g])([#b]?)/.exec(s);
    if (!m) return null;
    var letter = m[1].toUpperCase();
    var acc = m[2] || '';
    var pc = LETTER_BASE_PC[letter];
    if (acc === '#') pc = mod12(pc + 1);
    else if (acc === 'b') pc = mod12(pc - 1);
    return {
      pc: pc,
      name: letter + acc,
      rest: s.slice(m[0].length)
    };
  }

  function getNoteName(pc, preferFlats) {
    var p = mod12(pc);
    return preferFlats ? NOTE_NAMES_FLAT[p] : NOTE_NAMES_SHARP[p];
  }

  function getWheelIndexForPc(pc) {
    var target = mod12(pc);
    for (var i = 0; i < WHEEL_SLOTS.length; i++) {
      if (WHEEL_SLOTS[i].majorPc === target) return i;
    }
    return 0;
  }

  function shouldPreferFlats(tonicPc, modeKey) {
    var mode = MODES[modeKey] || MODES.major;
    var tonicIdx = getWheelIndexForPc(tonicPc);
    var kCenter = mod12(tonicIdx + mode.fifthsShift);
    return WHEEL_SLOTS[kCenter].preferFlats;
  }

  function formatPitchList(pcs, preferFlats) {
    return pcs.map(function (pc) {
      return getNoteName(pc, preferFlats);
    });
  }

  function parseChord(symbol) {
    if (!symbol || typeof symbol !== 'string') return null;
    var raw = symbol.trim();
    if (!raw || raw.length > 24) return null;
    var unsafeRe = /[<>"'`=\\;]/;
    if (unsafeRe.test(raw)) return null;
    var cleaned = raw.replace(/♯/g, '#').replace(/♭/g, 'b');

    var slashParts = cleaned.split('/');
    if (slashParts.length > 2) return null;
    var mainPart = slashParts[0].trim();
    var bassPart = slashParts.length > 1 ? slashParts[1].trim() : null;
    if (!mainPart || mainPart.length > 16) return null;

    var rootInfo = parseNoteName(mainPart);
    if (!rootInfo) return null;

    var rootPc = rootInfo.pc;
    var rootName = rootInfo.name;
    var qStr = rootInfo.rest.trim();
    var validQualRe = /^[a-zA-Z0-9#b°øΔ()+\-]*$/;
    if (qStr.length > 12 || !validQualRe.test(qStr)) return null;

    var bassPc = rootPc;
    var bassName = rootName;
    if (bassPart !== null) {
      var validBassRe = /^[A-Ga-g][#b]?$/;
      if (!validBassRe.test(bassPart)) return null;
      var bassParsed = parseNoteName(bassPart);
      if (!bassParsed || bassParsed.rest) return null;
      bassPc = bassParsed.pc;
      bassName = bassParsed.name;
    }

    var baseQuality = 'maj';
    var ext = '';
    var intervals = [0, 4, 7];

    if (qStr === '' || qStr === 'maj') {
      baseQuality = 'maj';
      ext = '';
      intervals = [0, 4, 7];
    } else if (qStr === 'm' || qStr === 'min' || qStr === '-') {
      baseQuality = 'min';
      ext = 'm';
      intervals = [0, 3, 7];
    } else if (qStr === '°' || qStr === 'dim' || qStr === 'o') {
      baseQuality = 'dim';
      ext = '°';
      intervals = [0, 3, 6];
    } else if (qStr === 'ø' || qStr === 'ø7' || qStr === 'm7b5' || qStr === 'm7(b5)' || qStr === 'dim7' || qStr === '°7') {
      baseQuality = 'dim';
      if (qStr === 'dim7' || qStr === '°7') {
        ext = 'dim7';
        intervals = [0, 3, 6, 9];
      } else {
        ext = 'm7b5';
        intervals = [0, 3, 6, 10];
      }
    } else if (qStr === 'maj7' || qStr === 'M7' || qStr === 'Δ7') {
      baseQuality = 'maj';
      ext = 'maj7';
      intervals = [0, 4, 7, 11];
    } else if (qStr === 'maj9' || qStr === 'M9') {
      baseQuality = 'maj';
      ext = 'maj9';
      intervals = [0, 4, 7, 11, 14];
    } else if (qStr === 'm7' || qStr === 'min7' || qStr === '-7') {
      baseQuality = 'min';
      ext = 'm7';
      intervals = [0, 3, 7, 10];
    } else if (qStr === 'm9' || qStr === 'min9') {
      baseQuality = 'min';
      ext = 'm9';
      intervals = [0, 3, 7, 10, 14];
    } else if (qStr === 'm6' || qStr === 'min6') {
      baseQuality = 'min';
      ext = 'm6';
      intervals = [0, 3, 7, 9];
    } else if (qStr === 'madd9') {
      baseQuality = 'min';
      ext = 'madd9';
      intervals = [0, 3, 7, 14];
    } else if (qStr === 'm(maj7)' || qStr === 'mmaj7') {
      baseQuality = 'min';
      ext = 'mmaj7';
      intervals = [0, 3, 7, 11];
    } else if (qStr === '7' || qStr === 'dom7') {
      baseQuality = 'maj';
      ext = '7';
      intervals = [0, 4, 7, 10];
    } else if (qStr === '13') {
      baseQuality = 'maj';
      ext = '13';
      intervals = [0, 4, 7, 10, 21];
    } else if (qStr === '9') {
      baseQuality = 'maj';
      ext = '9';
      intervals = [0, 4, 7, 10, 14];
    } else if (qStr === '7sus4') {
      baseQuality = 'maj';
      ext = '7sus4';
      intervals = [0, 5, 7, 10];
    } else if (qStr === '6') {
      baseQuality = 'maj';
      ext = '6';
      intervals = [0, 4, 7, 9];
    } else if (qStr === 'add9') {
      baseQuality = 'maj';
      ext = 'add9';
      intervals = [0, 4, 7, 14];
    } else if (qStr === 'sus2') {
      baseQuality = 'maj';
      ext = 'sus2';
      intervals = [0, 2, 7];
    } else if (qStr === 'sus4' || qStr === 'sus') {
      baseQuality = 'maj';
      ext = 'sus4';
      intervals = [0, 5, 7];
    } else if (qStr === 'aug' || qStr === '+' || qStr === 'aug7' || qStr === '+7') {
      baseQuality = 'maj';
      ext = qStr.indexOf('7') !== -1 ? 'aug7' : 'aug';
      intervals = qStr.indexOf('7') !== -1 ? [0, 4, 8, 10] : [0, 4, 8];
    } else if (qStr === '5') {
      baseQuality = 'maj';
      ext = '5';
      intervals = [0, 7];
    } else if (qStr.indexOf('m') === 0 && qStr.indexOf('maj') !== 0) {
      baseQuality = 'min';
      ext = qStr;
      intervals = [0, 3, 7, 10];
    } else {
      baseQuality = 'maj';
      ext = qStr;
      intervals = [0, 4, 7];
    }

    var preferFlats = rootName.indexOf('b') !== -1 || rootPc === 5;
    var chordTonePcs = [];
    for (var i = 0; i < intervals.length; i++) {
      var p = mod12(rootPc + intervals[i]);
      if (chordTonePcs.indexOf(p) === -1) chordTonePcs.push(p);
    }

    var normalizedSymbol = rootName + ext + (bassPc !== rootPc ? '/' + bassName : '');

    return {
      symbol: raw,
      normalizedSymbol: normalizedSymbol,
      rootName: rootName,
      rootPc: rootPc,
      baseQuality: baseQuality,
      ext: ext,
      intervals: intervals,
      bassPc: bassPc,
      bassName: bassName,
      chordTonePcs: chordTonePcs,
      noteNames: formatPitchList(chordTonePcs, preferFlats)
    };
  }

  function buildChordSymbol(rootPc, baseQuality, extSuffix, preferFlats, bassPc) {
    var rootName = getNoteName(rootPc, preferFlats);
    var sym = rootName;
    if (extSuffix !== undefined && extSuffix !== null && extSuffix !== '') {
      sym += extSuffix;
    } else if (baseQuality === 'min') {
      sym += 'm';
    } else if (baseQuality === 'dim') {
      sym += '°';
    }
    if (typeof bassPc === 'number' && mod12(bassPc) !== mod12(rootPc)) {
      sym += '/' + getNoteName(bassPc, preferFlats);
    }
    return sym;
  }

  function transposeChordSymbol(symbol, deltaSemitones, preferFlats) {
    var parsed = parseChord(symbol);
    if (!parsed) return symbol;
    var newRootPc = mod12(parsed.rootPc + deltaSemitones);
    var newBassPc = mod12(parsed.bassPc + deltaSemitones);
    var rootName = getNoteName(newRootPc, preferFlats);
    var result = rootName + parsed.ext;
    if (parsed.bassPc !== parsed.rootPc) {
      result += '/' + getNoteName(newBassPc, preferFlats);
    }
    return result;
  }

  function getScalePcs(tonicPc, modeKey) {
    var mode = MODES[modeKey] || MODES.major;
    return mode.scale.map(function (iv) {
      return mod12(tonicPc + iv);
    });
  }

  var DEGREE_LABELS = {
    0: 'I',
    1: '♭II',
    2: 'II',
    3: '♭III',
    4: 'III',
    5: 'IV',
    6: '♯IV',
    7: 'V',
    8: '♭VI',
    9: 'VI',
    10: '♭VII',
    11: 'VII'
  };

  function getRomanForChord(rootPc, baseQuality, tonicPc, modeKey, ext) {
    var diff = mod12(rootPc - tonicPc);
    var label = DEGREE_LABELS[diff] || 'I';
    if (diff === 6 && baseQuality === 'dim') return '♯iv°';
    if (modeKey === 'lydian' && diff === 6) label = '♯IV';
    if (diff === 6 && modeKey !== 'lydian') label = '♭V';

    if (baseQuality === 'min') {
      return label.toLowerCase();
    }
    if (baseQuality === 'dim') {
      if (ext === 'm7b5') return label.toLowerCase() + 'ø7';
      if (ext === 'dim7') return label.toLowerCase() + '°7';
      return label.toLowerCase() + '°';
    }
    if (ext === 'aug' || ext === 'aug7') {
      return label + '+';
    }
    return label;
  }

  function getHarmonicFunction(rootPc, baseQuality, tonicPc, modeKey, isDiatonic, ext) {
    var diff = mod12(rootPc - tonicPc);
    var isMinorMode = modeKey === 'minor' || modeKey === 'dorian' || modeKey === 'phrygian';

    if (isDiatonic) {
      if (!isMinorMode) {
        if (diff === 0 && baseQuality === 'maj' && ext === '7') {
          return 'secondary';
        }
        if ((diff === 0 && baseQuality === 'maj') || (diff === 9 && baseQuality === 'min') || (diff === 4 && baseQuality === 'min')) {
          return 'tonic';
        }
        if ((diff === 5 && baseQuality === 'maj') || (diff === 2 && baseQuality === 'min')) {
          return 'subdominant';
        }
        if ((diff === 7 && baseQuality === 'maj') || (diff === 11 && baseQuality === 'dim') || (diff === 10 && baseQuality === 'maj')) {
          return 'dominant';
        }
        return 'subdominant';
      } else {
        if ((diff === 0 || diff === 2 || diff === 3) && baseQuality === 'maj' && ext === '7') {
          return 'secondary';
        }
        if ((diff === 0 && baseQuality === 'min') || (diff === 3 && baseQuality === 'maj') || (diff === 8 && baseQuality === 'maj')) {
          return 'tonic';
        }
        if ((diff === 5 && baseQuality === 'min') || (diff === 2 && baseQuality === 'dim') || (diff === 2 && baseQuality === 'min')) {
          return 'subdominant';
        }
        if ((diff === 7 && (baseQuality === 'min' || baseQuality === 'maj')) || (diff === 11 && baseQuality === 'dim') || (diff === 10 && baseQuality === 'maj') || (diff === 1 && baseQuality === 'maj')) {
          return 'dominant';
        }
        return 'subdominant';
      }
    }

    // Check common borrowed / secondary chords
    if (!isMinorMode) {
      // Secondary dominants in major: II (V/V), VI (V/ii), III (V/vi), VII (V/iii), I7 (V7/IV)
      if ((diff === 2 || diff === 4 || diff === 9 || diff === 11) && baseQuality === 'maj') {
        return 'secondary';
      }
      // Modal interchange from parallel minor: iv, bVII, bVI, bIII
      if ((diff === 5 && baseQuality === 'min') || (diff === 10 && baseQuality === 'maj') || (diff === 8 && baseQuality === 'maj') || (diff === 3 && baseQuality === 'maj')) {
        return 'borrowed';
      }
    } else {
      // Harmonic minor V / vii°, secondary dominants, Dorian IV, Picardy I
      if ((diff === 7 && baseQuality === 'maj') || (diff === 11 && baseQuality === 'dim')) {
        return 'dominant';
      }
      if ((diff === 2 || diff === 0 || diff === 3) && baseQuality === 'maj' && ext === '7') {
        return 'secondary';
      }
      if ((diff === 5 && baseQuality === 'maj') || (diff === 0 && baseQuality === 'maj')) {
        return 'borrowed';
      }
    }

    return 'chromatic';
  }

  function getWheelSlotLabel(slot, ring, useFlats) {
    if (ring === 'major') {
      return (useFlats && slot.altMajor) ? slot.altMajor : slot.major;
    }
    if (ring === 'minor') {
      return (useFlats && slot.altMinor) ? slot.altMinor : slot.minor;
    }
    return (useFlats && slot.altDim) ? slot.altDim : slot.dim;
  }

  function analyzeWheelForKey(tonicPc, modeKey) {
    var mode = MODES[modeKey] || MODES.major;
    var tonicWheelIndex = getWheelIndexForPc(tonicPc);
    var kCenter = mod12(tonicWheelIndex + mode.fifthsShift);
    var diatonicIndices = [mod12(kCenter - 1), kCenter, mod12(kCenter + 1)];
    var preferFlats = shouldPreferFlats(tonicPc, modeKey);
    var scalePcs = getScalePcs(tonicPc, modeKey);

    var wedges = [];
    var rings = [
      { ring: 'major', pcKey: 'majorPc', quality: 'maj' },
      { ring: 'minor', pcKey: 'minorPc', quality: 'min' },
      { ring: 'dim', pcKey: 'dimPc', quality: 'dim' }
    ];

    for (var r = 0; r < rings.length; r++) {
      var ringSpec = rings[r];
      for (var i = 0; i < 12; i++) {
        var slot = WHEEL_SLOTS[i];
        var rootPc = slot[ringSpec.pcKey];
        var isDiatonic = ringSpec.ring === 'dim'
          ? (i === kCenter)
          : (diatonicIndices.indexOf(i) !== -1);

        var label = getWheelSlotLabel(slot, ringSpec.ring, preferFlats);
        var roman = getRomanForChord(rootPc, ringSpec.quality, tonicPc, modeKey);
        var func = getHarmonicFunction(rootPc, ringSpec.quality, tonicPc, modeKey, isDiatonic);

        wedges.push({
          id: ringSpec.ring + '-' + i,
          ring: ringSpec.ring,
          index: i,
          rootPc: rootPc,
          baseQuality: ringSpec.quality,
          symbol: label,
          roman: roman,
          isDiatonic: isDiatonic,
          harmonicFunction: func,
          keySig: slot.keySig
        });
      }
    }

    return {
      tonicPc: mod12(tonicPc),
      tonicName: getNoteName(tonicPc, preferFlats),
      modeKey: mode.key,
      modeName: mode.name,
      kCenter: kCenter,
      diatonicIndices: diatonicIndices,
      preferFlats: preferFlats,
      scalePcs: scalePcs,
      wedges: wedges
    };
  }

  function applyExtension(rootPc, baseQuality, extMode, keyContext) {
    var preferFlats = keyContext ? keyContext.preferFlats : shouldPreferFlats(rootPc, 'major');
    var rootName = getNoteName(rootPc, preferFlats);

    if (!extMode || extMode === 'triad') {
      if (baseQuality === 'min') return parseChord(rootName + 'm');
      if (baseQuality === 'dim') return parseChord(rootName + '°');
      return parseChord(rootName);
    }

    if (extMode === 'diatonic7') {
      var tonicPc = keyContext ? keyContext.tonicPc : 0;
      var modeKey = keyContext ? keyContext.modeKey : 'major';
      var scale = getScalePcs(tonicPc, modeKey);
      var rPc = mod12(rootPc);
      var maj7Pc = mod12(rPc + 11);
      var min7Pc = mod12(rPc + 10);

      if (baseQuality === 'dim') {
        return parseChord(rootName + 'm7b5');
      }
      if (baseQuality === 'min') {
        return parseChord(rootName + 'm7');
      }
      // For major chord: check if 7th in scale is major 7th or dominant minor 7th
      if (scale.indexOf(min7Pc) !== -1 && scale.indexOf(maj7Pc) === -1) {
        return parseChord(rootName + '7');
      }
      if (scale.indexOf(maj7Pc) !== -1) {
        return parseChord(rootName + 'maj7');
      }
      // Secondary dominant or borrowed dominant defaults to dom7
      return parseChord(rootName + '7');
    }

    if (extMode === 'maj7') {
      if (baseQuality === 'min') return parseChord(rootName + 'm7');
      if (baseQuality === 'dim') return parseChord(rootName + 'm7b5');
      return parseChord(rootName + 'maj7');
    }
    if (extMode === 'm7') {
      if (baseQuality === 'dim') return parseChord(rootName + 'm7b5');
      return parseChord(rootName + 'm7');
    }
    if (extMode === '7') {
      if (baseQuality === 'min') return parseChord(rootName + 'm7');
      if (baseQuality === 'dim') return parseChord(rootName + 'dim7');
      return parseChord(rootName + '7');
    }
    if (extMode === 'sus2') {
      return parseChord(rootName + 'sus2');
    }
    if (extMode === 'sus4') {
      return parseChord(rootName + 'sus4');
    }
    if (extMode === 'add9') {
      if (baseQuality === 'min') return parseChord(rootName + 'madd9');
      return parseChord(rootName + 'add9');
    }
    if (extMode === '9') {
      if (baseQuality === 'min') return parseChord(rootName + 'm9');
      return parseChord(rootName + '9');
    }
    if (extMode === '6') {
      if (baseQuality === 'min') return parseChord(rootName + 'm6');
      return parseChord(rootName + '6');
    }
    return parseChord(rootName + (baseQuality === 'min' ? 'm' : baseQuality === 'dim' ? '°' : ''));
  }

  function getVoicingMidi(chordObj, prevUpperMidi, smartVoiceLeading) {
    if (!chordObj) {
      return { bass: 48, upper: [60, 64, 67], all: [48, 60, 64, 67] };
    }
    if (smartVoiceLeading === undefined) smartVoiceLeading = true;

    // Bass note in range C2 (36) .. Eb3 (51)
    var bass = 36 + mod12(chordObj.bassPc);
    if (bass < 38) bass += 12; // Keep low bass warm above D2 (38) when useful, range 38..49

    var intervals = chordObj.intervals && chordObj.intervals.length ? chordObj.intervals : [0, 4, 7];
    var pcs = intervals.map(function (iv) {
      return mod12(chordObj.rootPc + iv);
    });

    // Build candidate close-position voicings spanning upper voices around 55..76
    var candidates = [];
    for (var inv = 0; inv < pcs.length; inv++) {
      for (var baseOct = 4; baseOct <= 5; baseOct++) {
        var voicing = [];
        var cur = baseOct * 12 + pcs[inv];
        voicing.push(cur);
        for (var k = 1; k < pcs.length; k++) {
          var nextPc = pcs[(inv + k) % pcs.length];
          var cand = cur + mod12(nextPc - cur);
          if (cand <= cur) cand += 12;
          voicing.push(cand);
          cur = cand;
        }
        var minNote = voicing[0];
        var maxNote = voicing[voicing.length - 1];
        if (minNote >= 53 && maxNote <= 77) {
          candidates.push(voicing);
        }
      }
    }

    if (candidates.length === 0) {
      var fallback = intervals.map(function (iv) {
        return 60 + mod12(chordObj.rootPc) + iv;
      });
      return {
        bass: bass,
        upper: fallback,
        all: [bass].concat(fallback)
      };
    }

    var chosen = candidates[0];
    if (smartVoiceLeading && prevUpperMidi && prevUpperMidi.length > 0) {
      var prevAvg = prevUpperMidi.reduce(function (a, b) { return a + b; }, 0) / prevUpperMidi.length;
      var bestCost = Infinity;
      for (var c = 0; c < candidates.length; c++) {
        var cand = candidates[c];
        var candAvg = cand.reduce(function (a, b) { return a + b; }, 0) / cand.length;
        var cost = Math.abs(candAvg - prevAvg) * 1.5;
        // Pairwise minimum voice movement distance
        for (var v = 0; v < cand.length; v++) {
          var minDist = 99;
          for (var pv = 0; pv < prevUpperMidi.length; pv++) {
            var d = Math.abs(cand[v] - prevUpperMidi[pv]);
            if (d < minDist) minDist = d;
          }
          cost += minDist;
        }
        if (cost < bestCost) {
          bestCost = cost;
          chosen = cand;
        }
      }
    } else {
      // Pick closest to middle C4-G4 center (64)
      var bestCenterCost = Infinity;
      for (var j = 0; j < candidates.length; j++) {
        var avg = candidates[j].reduce(function (a, b) { return a + b; }, 0) / candidates[j].length;
        var diff = Math.abs(avg - 65);
        if (diff < bestCenterCost) {
          bestCenterCost = diff;
          chosen = candidates[j];
        }
      }
    }

    var all = [bass].concat(chosen);
    return {
      bass: bass,
      upper: chosen,
      all: all
    };
  }

  function detectKeyFromChords(chordObjs) {
    if (!chordObjs || chordObjs.length === 0) {
      return { tonicPc: 0, modeKey: 'major' };
    }
    var bestScore = -9999;
    var bestKey = { tonicPc: chordObjs[0].rootPc, modeKey: chordObjs[0].baseQuality === 'min' ? 'minor' : 'major' };

    var modesToCheck = ['major', 'minor', 'dorian', 'mixolydian', 'lydian', 'phrygian'];
    var firstChord = chordObjs[0];
    var lastChord = chordObjs[chordObjs.length - 1];

    for (var m = 0; m < modesToCheck.length; m++) {
      var modeKey = modesToCheck[m];
      var isMinorTonic = modeKey === 'minor' || modeKey === 'dorian' || modeKey === 'phrygian';
      var expectedTonicQual = isMinorTonic ? 'min' : 'maj';

      for (var tonic = 0; tonic < 12; tonic++) {
        // Modal characteristic & framing guardrails so standard Ionian/Aeolian loops don't drift into relative modes
        var firstIsTonic = firstChord.rootPc === tonic && firstChord.baseQuality === expectedTonicQual;
        var lastIsTonic = lastChord.rootPc === tonic;
        if (modeKey !== 'major' && modeKey !== 'minor') {
          if (!firstIsTonic) continue;
          if (chordObjs.length >= 4 && !lastIsTonic) continue;
          var hasCharacteristic = false;
          for (var c = 0; c < chordObjs.length; c++) {
            var d = mod12(chordObjs[c].rootPc - tonic);
            var q = chordObjs[c].baseQuality;
            if (modeKey === 'dorian' && ((d === 5 && q === 'maj') || (d === 2 && q === 'min'))) hasCharacteristic = true;
            if (modeKey === 'mixolydian' && ((d === 10 && q === 'maj') || (d === 7 && q === 'min'))) hasCharacteristic = true;
            if (modeKey === 'lydian' && (d === 2 && q === 'maj')) hasCharacteristic = true;
            if (modeKey === 'phrygian' && (d === 1 && q === 'maj')) hasCharacteristic = true;
          }
          if (!hasCharacteristic) continue;
        }

        var analysis = analyzeWheelForKey(tonic, modeKey);
        var score = (modeKey === 'major' || modeKey === 'minor') ? 1.6 : 0;
        for (var i = 0; i < chordObjs.length; i++) {
          var ch = chordObjs[i];
          var rel = mod12(ch.rootPc - tonic);
          var matched = null;
          for (var w = 0; w < analysis.wedges.length; w++) {
            if (analysis.wedges[w].rootPc === ch.rootPc && analysis.wedges[w].baseQuality === ch.baseQuality) {
              matched = analysis.wedges[w];
              break;
            }
          }
          if (matched && matched.isDiatonic) {
            score += 4;
          } else if (matched && (matched.harmonicFunction === 'borrowed' || matched.harmonicFunction === 'secondary' || matched.harmonicFunction === 'dominant')) {
            score += 1.5;
          } else {
            score -= 2;
          }
          if (i === 0 && ch.rootPc === tonic && ch.baseQuality === expectedTonicQual) {
            score += 2.2;
          }
          if (i === chordObjs.length - 1 && ch.rootPc === tonic) {
            score += 0.8;
          }
          if (i > 0 && ch.rootPc === tonic && mod12(chordObjs[i - 1].rootPc - tonic) === 7 && chordObjs[i - 1].baseQuality === 'maj') {
            score += 1.8;
          }
          // Extension harmonic clues
          if ((ch.ext === 'maj7' || ch.ext === 'maj9') && rel === 0 && !isMinorTonic) score += 0.8;
          if ((ch.ext === '7' || ch.ext === '9') && rel === 7) score += 1.1;
          if ((ch.ext === '7' || ch.ext === '9') && rel === 0 && modeKey === 'mixolydian') score += 0.8;
          if (ch.ext === 'm7b5' && ((modeKey === 'minor' && rel === 2) || (modeKey === 'major' && rel === 11))) score += 0.9;
        }
        if (score > bestScore) {
          bestScore = score;
          bestKey = { tonicPc: tonic, modeKey: modeKey };
        }
      }
    }
    return bestKey;
  }

  function findWedgeForChord(chordObj) {
    if (!chordObj) return null;
    for (var i = 0; i < WHEEL_SLOTS.length; i++) {
      var slot = WHEEL_SLOTS[i];
      if (chordObj.baseQuality === 'maj' && slot.majorPc === chordObj.rootPc) {
        return { ring: 'major', index: i };
      }
      if (chordObj.baseQuality === 'min' && slot.minorPc === chordObj.rootPc) {
        return { ring: 'minor', index: i };
      }
      if (chordObj.baseQuality === 'dim' && slot.dimPc === chordObj.rootPc) {
        return { ring: 'dim', index: i };
      }
    }
    return null;
  }

  // Open guitar chord dictionary: frets [E2, A2, D3, G3, B3, E4], -1 = muted
  var OPEN_GUITAR_SHAPES = {
    'C': { frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0], baseFret: 1 },
    'C/E': { frets: [0, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0], baseFret: 1 },
    'C/G': { frets: [3, 3, 2, 0, 1, 0], fingers: [3, 4, 2, 0, 1, 0], baseFret: 1 },
    'Cmaj7': { frets: [-1, 3, 2, 0, 0, 0], fingers: [0, 3, 2, 0, 0, 0], baseFret: 1 },
    'Cadd9': { frets: [-1, 3, 2, 0, 3, 0], fingers: [0, 2, 1, 0, 3, 0], baseFret: 1 },
    'Csus2': { frets: [-1, 3, 0, 0, 3, 0], fingers: [0, 2, 0, 0, 3, 0], baseFret: 1 },
    'Csus4': { frets: [-1, 3, 3, 0, 1, 1], fingers: [0, 3, 4, 0, 1, 1], baseFret: 1 },
    'C6': { frets: [-1, 3, 2, 2, 1, 0], fingers: [0, 3, 2, 4, 1, 0], baseFret: 1 },
    'C9': { frets: [-1, 3, 2, 3, 3, 0], fingers: [0, 2, 1, 3, 4, 0], baseFret: 1 },
    'C7': { frets: [-1, 3, 2, 3, 1, 0], fingers: [0, 3, 2, 4, 1, 0], baseFret: 1 },
    'Caug': { frets: [-1, 3, 2, 1, 1, 0], fingers: [0, 4, 3, 1, 2, 0], baseFret: 1 },
    'C5': { frets: [-1, 3, 5, 5, -1, -1], fingers: [0, 1, 3, 4, 0, 0], baseFret: 1 },
    'D': { frets: [-1, -1, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2], baseFret: 1 },
    'D/F#': { frets: [2, -1, 0, 2, 3, 2], fingers: [1, 0, 0, 2, 4, 3], baseFret: 1 },
    'Dm': { frets: [-1, -1, 0, 2, 3, 1], fingers: [0, 0, 0, 2, 3, 1], baseFret: 1 },
    'D7': { frets: [-1, -1, 0, 2, 1, 2], fingers: [0, 0, 0, 2, 1, 3], baseFret: 1 },
    'Dm7': { frets: [-1, -1, 0, 2, 1, 1], fingers: [0, 0, 0, 2, 1, 1], baseFret: 1 },
    'Dmaj7': { frets: [-1, -1, 0, 2, 2, 2], fingers: [0, 0, 0, 1, 2, 3], baseFret: 1 },
    'Dsus4': { frets: [-1, -1, 0, 2, 3, 3], fingers: [0, 0, 0, 1, 2, 3], baseFret: 1 },
    'D7sus4': { frets: [-1, -1, 0, 2, 1, 3], fingers: [0, 0, 0, 2, 1, 4], baseFret: 1 },
    'Dsus2': { frets: [-1, -1, 0, 2, 3, 0], fingers: [0, 0, 0, 1, 3, 0], baseFret: 1 },
    'D6': { frets: [-1, -1, 0, 2, 0, 2], fingers: [0, 0, 0, 1, 0, 2], baseFret: 1 },
    'Dadd9': { frets: [-1, -1, 0, 2, 3, 0], fingers: [0, 0, 0, 1, 3, 0], baseFret: 1 },
    'D5': { frets: [-1, -1, 0, 2, 3, -1], fingers: [0, 0, 0, 1, 2, 0], baseFret: 1 },
    'E': { frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0], baseFret: 1 },
    'Em': { frets: [0, 2, 2, 0, 0, 0], fingers: [0, 2, 3, 0, 0, 0], baseFret: 1 },
    'E7': { frets: [0, 2, 0, 1, 0, 0], fingers: [0, 2, 0, 1, 0, 0], baseFret: 1 },
    'Em7': { frets: [0, 2, 2, 0, 3, 0], fingers: [0, 1, 2, 0, 3, 0], baseFret: 1 },
    'Esus4': { frets: [0, 2, 2, 2, 0, 0], fingers: [0, 1, 2, 3, 0, 0], baseFret: 1 },
    'E7sus4': { frets: [0, 2, 0, 2, 0, 0], fingers: [0, 1, 0, 2, 0, 0], baseFret: 1 },
    'E6': { frets: [0, 2, 2, 1, 2, 0], fingers: [0, 2, 3, 1, 4, 0], baseFret: 1 },
    'E5': { frets: [0, 2, 2, -1, -1, -1], fingers: [0, 1, 2, 0, 0, 0], baseFret: 1 },
    'F': { frets: [1, 3, 3, 2, 1, 1], fingers: [1, 3, 4, 2, 1, 1], baseFret: 1 },
    'F/A': { frets: [-1, 0, 3, 2, 1, 1], fingers: [0, 0, 4, 3, 1, 2], baseFret: 1 },
    'F/C': { frets: [-1, 3, 3, 2, 1, 1], fingers: [0, 3, 4, 2, 1, 1], baseFret: 1 },
    'Fmaj7': { frets: [-1, -1, 3, 2, 1, 0], fingers: [0, 0, 3, 2, 1, 0], baseFret: 1 },
    'Fadd9': { frets: [-1, -1, 3, 2, 1, 3], fingers: [0, 0, 3, 2, 1, 4], baseFret: 1 },
    'G': { frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3], baseFret: 1 },
    'G/B': { frets: [-1, 2, 0, 0, 0, 3], fingers: [0, 1, 0, 0, 0, 3], baseFret: 1 },
    'G7': { frets: [3, 2, 0, 0, 0, 1], fingers: [3, 2, 0, 0, 0, 1], baseFret: 1 },
    'G6': { frets: [3, 2, 0, 0, 0, 0], fingers: [2, 1, 0, 0, 0, 0], baseFret: 1 },
    'Gsus4': { frets: [3, 3, 0, 0, 1, 3], fingers: [2, 3, 0, 0, 1, 4], baseFret: 1 },
    'Gadd9': { frets: [3, 0, 0, 2, 0, 3], fingers: [2, 0, 0, 1, 0, 3], baseFret: 1 },
    'G5': { frets: [3, 5, 5, -1, -1, -1], fingers: [1, 3, 4, 0, 0, 0], baseFret: 1 },
    'A': { frets: [-1, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0], baseFret: 1 },
    'Am': { frets: [-1, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0], baseFret: 1 },
    'Am/G': { frets: [3, 0, 2, 2, 1, 0], fingers: [3, 0, 2, 4, 1, 0], baseFret: 1 },
    'A7': { frets: [-1, 0, 2, 0, 2, 0], fingers: [0, 0, 1, 0, 2, 0], baseFret: 1 },
    'Am7': { frets: [-1, 0, 2, 0, 1, 0], fingers: [0, 0, 2, 0, 1, 0], baseFret: 1 },
    'Amaj7': { frets: [-1, 0, 2, 1, 2, 0], fingers: [0, 0, 2, 1, 3, 0], baseFret: 1 },
    'Asus2': { frets: [-1, 0, 2, 2, 0, 0], fingers: [0, 0, 1, 2, 0, 0], baseFret: 1 },
    'Asus4': { frets: [-1, 0, 2, 2, 3, 0], fingers: [0, 0, 1, 2, 3, 0], baseFret: 1 },
    'A7sus4': { frets: [-1, 0, 2, 0, 3, 0], fingers: [0, 0, 1, 0, 2, 0], baseFret: 1 },
    'A6': { frets: [-1, 0, 2, 2, 2, 2], fingers: [0, 0, 1, 1, 1, 1], baseFret: 1 },
    'A9': { frets: [-1, 0, 2, 4, 2, 3], fingers: [0, 0, 1, 4, 1, 2], baseFret: 1 },
    'A5': { frets: [-1, 0, 2, 2, -1, -1], fingers: [0, 0, 1, 2, 0, 0], baseFret: 1 },
    'A°': { frets: [-1, 0, 1, 2, 1, -1], fingers: [0, 0, 1, 3, 2, 0], baseFret: 1 },
    'Bm': { frets: [-1, 2, 4, 4, 3, 2], fingers: [0, 1, 3, 4, 2, 1], baseFret: 1 },
    'B7': { frets: [-1, 2, 1, 2, 0, 2], fingers: [0, 2, 1, 3, 0, 4], baseFret: 1 }
  };

  function getGuitarDiagram(chordObj) {
    if (!chordObj) {
      return { frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0], baseFret: 1, muted: [true, false, false, false, false, false], isOpen: true };
    }
    var slashKey = chordObj.normalizedSymbol || '';
    var lookupKey = OPEN_GUITAR_SHAPES[slashKey] ? slashKey : (chordObj.rootName + chordObj.ext);
    if (OPEN_GUITAR_SHAPES[lookupKey]) {
      var shape = OPEN_GUITAR_SHAPES[lookupKey];
      return {
        frets: shape.frets.slice(),
        fingers: shape.fingers.slice(),
        baseFret: shape.baseFret,
        muted: shape.frets.map(function (f) { return f < 0; }),
        isOpen: lookupKey !== 'F' && lookupKey !== 'Bm' && lookupKey !== 'F/C'
      };
    }

    // Movable barre shape computation (E-shape on 6th string or A-shape on 5th string)
    var rootPc = chordObj.rootPc;
    var eShapeFret = mod12(rootPc - 4); // E is 4
    var aShapeFret = mod12(rootPc - 9); // A is 9
    var useEShape = eShapeFret <= aShapeFret || eShapeFret === 0;
    if (aShapeFret > 0 && aShapeFret <= 5 && (eShapeFret === 0 || eShapeFret > 5)) {
      useEShape = false;
    }

    var baseFret;
    var frets;
    var fingers;

    if (chordObj.baseQuality === 'dim') {
      // Compact 4-string diminished triad/7th shape on strings 5..2
      baseFret = rootPc === 9 ? 1 : (mod12(rootPc - 9) || 12);
      frets = rootPc === 9
        ? [-1, 0, 1, 2, 1, -1]
        : [-1, baseFret, baseFret + 1, baseFret + 2, baseFret + 1, -1];
      fingers = rootPc === 9 ? [0, 0, 1, 3, 2, 0] : [0, 1, 2, 4, 3, 0];
      return {
        frets: frets,
        fingers: fingers,
        baseFret: baseFret,
        muted: frets.map(function (f) { return f < 0; }),
        isOpen: rootPc === 9
      };
    }

    var built = useEShape ? buildEBarreShape(rootPc, chordObj) : buildABarreShape(rootPc, chordObj);
    return {
      frets: built.frets,
      fingers: built.fingers,
      baseFret: built.baseFret,
      muted: built.muted,
      isOpen: false
    };
  }

  function scoreGuitarPlayability(playedSymbols) {
    var easyOpen = { C: 3, G: 3, D: 3, A: 3, E: 3, Am: 3, Em: 3, Dm: 3, Cmaj7: 3, Fmaj7: 2, G7: 3, E7: 3, A7: 3, D7: 3, B7: 3, Am7: 3, Em7: 3, Dm7: 3, Dsus4: 3, Asus2: 3, Asus4: 3, Cadd9: 3, 'C/G': 2.5, 'D/F#': 2, 'G/B': 2.5 };
    var score = 0;
    for (var i = 0; i < playedSymbols.length; i++) {
      var rawSym = playedSymbols[i];
      var s = rawSym.split('/')[0];
      if (easyOpen[rawSym]) {
        score += easyOpen[rawSym];
      } else if (easyOpen[s]) {
        score += easyOpen[s];
      } else {
        var parsed = parseChord(s);
        if (parsed && parsed.baseQuality === 'maj' && (parsed.rootPc === 0 || parsed.rootPc === 2 || parsed.rootPc === 4 || parsed.rootPc === 7 || parsed.rootPc === 9)) {
          score += 2.5;
        } else if (parsed && parsed.baseQuality === 'min' && (parsed.rootPc === 9 || parsed.rootPc === 4 || parsed.rootPc === 2)) {
          score += 2.5;
        } else if (s === 'F' || s === 'Bm') {
          score += 0.8;
        } else {
          score -= 1.2;
        }
      }
    }
    return score;
  }

  function getCapoRecommendations(chordObjs) {
    if (!chordObjs || chordObjs.length === 0) return [];
    var results = [];
    for (var capo = 0; capo <= 7; capo++) {
      var played = [];
      for (var i = 0; i < chordObjs.length; i++) {
        var c = chordObjs[i];
        var transposed = transposeChordSymbol(c.symbol, -capo, false);
        // Normalize sharp/flat names cleanly for guitar shapes
        if (transposed.indexOf('A#') === 0) transposed = 'Bb' + transposed.slice(2);
        if (transposed.indexOf('D#') === 0) transposed = 'Eb' + transposed.slice(2);
        if (transposed.indexOf('G#') === 0) transposed = 'Ab' + transposed.slice(2);
        played.push(transposed);
      }
      var score = scoreGuitarPlayability(played) - capo * 0.12;
      results.push({
        capo: capo,
        label: capo === 0 ? 'No Capo (Open)' : 'Capo Fret ' + capo,
        playedChords: played,
        score: score
      });
    }
    results.sort(function (a, b) { return b.score - a.score; });
    return results.slice(0, 3);
  }

  function getReharmonizeOptions(chordObj, keyContext) {
    if (!chordObj) return [];
    var preferFlats = keyContext ? keyContext.preferFlats : false;
    var rootName = getNoteName(chordObj.rootPc, preferFlats);
    var options = [];

    // 1. Quality / Extension variants
    var extVariants = chordObj.baseQuality === 'min'
      ? ['', 'm', 'm7', 'm9', 'madd9', 'm6']
      : chordObj.baseQuality === 'dim'
        ? ['°', 'm7b5', 'dim7']
        : ['', 'maj7', '7', 'sus2', 'sus4', 'add9', '6'];

    for (var i = 0; i < extVariants.length; i++) {
      var sym = rootName + extVariants[i];
      if (sym !== chordObj.symbol) {
        options.push({ group: 'Color & Extensions', label: sym, symbol: sym, reason: 'Richer harmonic color' });
      }
    }

    // 2. Slash bass inversions (1st & 2nd inversion)
    if (chordObj.intervals && chordObj.intervals.length >= 3) {
      var thirdPc = mod12(chordObj.rootPc + chordObj.intervals[1]);
      var fifthPc = mod12(chordObj.rootPc + chordObj.intervals[2]);
      var inv1 = rootName + chordObj.ext + '/' + getNoteName(thirdPc, preferFlats);
      var inv2 = rootName + chordObj.ext + '/' + getNoteName(fifthPc, preferFlats);
      options.push({ group: 'Slash Bass Inversions', label: inv1, symbol: inv1, reason: 'Smooth 1st inversion bass' });
      options.push({ group: 'Slash Bass Inversions', label: inv2, symbol: inv2, reason: 'Pedal / 2nd inversion bass' });
    }

    // 3. Reharmonize / Borrowed swaps
    if (chordObj.baseQuality === 'maj') {
      options.push({ group: 'Songwriter Swaps', label: rootName + 'm (Modal Swap)', symbol: rootName + 'm', reason: 'Bittersweet minor borrow' });
    } else if (chordObj.baseQuality === 'min') {
      options.push({ group: 'Songwriter Swaps', label: rootName + ' (Picardy / Lift)', symbol: rootName, reason: 'Bright major lift' });
    }
    var tritoneRoot = getNoteName(mod12(chordObj.rootPc + 6), true);
    options.push({ group: 'Songwriter Swaps', label: tritoneRoot + '7 (Tritone Sub)', symbol: tritoneRoot + '7', reason: 'Chromatic jazz turnaround' });

    var secDomRoot = getNoteName(mod12(chordObj.rootPc + 7), preferFlats);
    options.push({ group: 'Songwriter Swaps', label: 'Insert ' + secDomRoot + '7 Before', symbol: secDomRoot + '7', insertBefore: true, reason: 'Secondary dominant pull' });

    return options;
  }

  var SECTION_VARIATIONS_MAJOR = {
    'Intro': [
      { name: 'Warm Home Vamp', reason: 'Sets tonal gravity with just I and IVmaj7 before lyrics enter', steps: [[0, 'maj', 'add9'], [5, 'maj', 'maj7']], beats: [8, 8] },
      { name: 'Off-Tonic Anticipation', reason: 'Teases vi → IV before dropping cleanly onto tonic I in Verse', steps: [[9, 'min', 'm7'], [5, 'maj', 'maj7']], beats: [8, 8] },
      { name: 'Open Plagal Pulse', reason: '4-bar instrumental hook introducing key color gently', steps: [[0, 'maj', ''], [5, 'maj', ''], [0, 'maj', ''], [7, 'maj', '']] },
      { name: 'Shimmering Pedal', reason: 'Sus2 shimmer builds atmosphere into Bar 1 vocal entrance', steps: [[0, 'maj', 'sus2'], [7, 'maj', '', 11], [9, 'min', 'm7'], [5, 'maj', '']] }
    ],
    'Chorus': [
      { name: 'Anthemic Axis', reason: 'Top #1 hit chorus pattern (I–V–vi–IV)', steps: [[0, 'maj', ''], [7, 'maj', ''], [9, 'min', 'm'], [5, 'maj', '']] },
      { name: 'Royal Road Lift', reason: 'Starts off-tonic on IV for instant chorus lift', steps: [[5, 'maj', ''], [7, 'maj', ''], [4, 'min', 'm'], [9, 'min', 'm']] },
      { name: 'Euphoric IV Opener', reason: 'Withholds I until bar 2 for maximum chorus impact', steps: [[5, 'maj', ''], [0, 'maj', ''], [7, 'maj', ''], [9, 'min', 'm']] },
      { name: 'Mixolydian Arena', reason: 'Borrowed bVII stadium drive (108 top hits)', steps: [[0, 'maj', ''], [10, 'maj', ''], [5, 'maj', ''], [0, 'maj', '']] },
      { name: 'Borrowed Heartbreak', reason: 'III7 pull into IV → minor iv emotional sigh', steps: [[0, 'maj', ''], [4, 'maj', '7'], [5, 'maj', ''], [5, 'min', 'm']] },
      { name: 'Modern Pop Bounce', reason: 'High-replay vi–IV–I–V anthemic loop', steps: [[9, 'min', 'm'], [5, 'maj', ''], [0, 'maj', ''], [7, 'maj', '']] }
    ],
    'Pre-Chorus': [
      { name: 'Rising Tension', reason: 'Predominant ii–vi–IV–V staircase into chorus', steps: [[2, 'min', 'm'], [9, 'min', 'm'], [5, 'maj', ''], [7, 'maj', '']] },
      { name: 'Stepwise Climb', reason: 'Ascending bassline building pre-chorus urgency', steps: [[4, 'min', 'm'], [5, 'maj', ''], [2, 'min', 'm'], [7, 'maj', '7']] },
      { name: 'Suspended Lift', reason: 'Open I/3 inversion into suspended V7sus4 resolve', steps: [[2, 'min', 'm7'], [0, 'maj', '', 4], [5, 'maj', ''], [7, 'maj', '7sus4']] },
      { name: 'Deceptive Build', reason: 'Skips tonic I so chorus landing hits twice as hard', steps: [[9, 'min', 'm'], [4, 'min', 'm'], [5, 'maj', ''], [7, 'maj', '']] },
      { name: 'Secondary Dom Pull', reason: 'E7/V-of-vi slingshots straight into minor color', steps: [[2, 'min', 'm'], [4, 'maj', '7'], [9, 'min', 'm'], [7, 'maj', '']] },
      { name: 'Leading-Tone Drive', reason: 'Smooth V/7 bass walk into dominant anticipation', steps: [[5, 'maj', ''], [7, 'maj', ''], [9, 'min', 'm'], [7, 'maj', '', 11]] }
    ],
    'Bridge': [
      { name: 'Minor Contrast', reason: 'Shifts center to vi before a V7 turnaround home', steps: [[9, 'min', 'm'], [5, 'maj', ''], [2, 'min', 'm'], [7, 'maj', '7']] },
      { name: 'Borrowed Nostalgia', reason: 'Major IV melting to minor iv for classic bridge tension', steps: [[4, 'min', 'm'], [5, 'maj', ''], [5, 'min', 'm'], [7, 'maj', '']] },
      { name: 'Circle Turnaround', reason: 'Smooth cascading fifths with rich 7th voicings', steps: [[4, 'min', 'm7'], [9, 'min', 'm7'], [2, 'min', 'm7'], [7, 'maj', '7']] },
      { name: 'Lydian Bright II', reason: 'Chromatic V/V lift opens up the harmonic ceiling', steps: [[2, 'maj', '7'], [5, 'maj', ''], [0, 'maj', ''], [7, 'maj', '']] },
      { name: 'Dramatic SecDom', reason: 'V7/vi → vi → ii → V7 classic bridge arc', steps: [[4, 'maj', '7'], [9, 'min', 'm'], [2, 'min', 'm'], [7, 'maj', '7']] },
      { name: 'Flat-Six Epic', reason: 'Borrowed bVI–bVII Super Mario / rock lift back to V', steps: [[8, 'maj', ''], [10, 'maj', ''], [0, 'maj', ''], [7, 'maj', '']] }
    ],
    'Verse': [
      { name: 'Warm Narrative', reason: 'Leaves tonic arrival delayed for lyrical storytelling', steps: [[9, 'min', 'm'], [5, 'maj', ''], [0, 'maj', ''], [7, 'maj', '']] },
      { name: 'Classic Doo-Wop', reason: 'Timeless I–vi–IV–V vocal-friendly foundation', steps: [[0, 'maj', ''], [9, 'min', 'm'], [5, 'maj', ''], [7, 'maj', '']] },
      { name: 'Guitar Plagal Pulse', reason: 'Easy, grounded I–IV–I–V folk-rock verse', steps: [[0, 'maj', ''], [5, 'maj', ''], [0, 'maj', ''], [7, 'maj', '']] },
      { name: 'Lush Add9 Breeze', reason: 'Modern indie-pop verse with open 9th color', steps: [[0, 'maj', 'add9'], [9, 'min', 'm7'], [4, 'min', 'm7'], [5, 'maj', 'maj7']] },
      { name: 'Soul ii–V Flow', reason: 'Groove-focused R&B/pop verse avoiding V burnout', steps: [[2, 'min', 'm7'], [7, 'maj', ''], [4, 'min', 'm7'], [9, 'min', 'm']] },
      { name: 'Pedal Subdominant', reason: 'Conversational IV–I–V–IV verse loop', steps: [[5, 'maj', ''], [0, 'maj', ''], [7, 'maj', ''], [5, 'maj', '']] }
    ],
    'Outro': [
      { name: 'Borrowed iv Sigh', reason: 'Classic emotional melt from IV → minor iv → home tonic I', steps: [[5, 'maj', ''], [5, 'min', 'm'], [0, 'maj', 'maj7']] },
      { name: 'Fade-Out Loop', reason: 'Hypnotic vi–IV–I–V Chorus reprise that feels complete on repeat', steps: [[9, 'min', 'm'], [5, 'maj', ''], [0, 'maj', ''], [7, 'maj', '']] },
      { name: 'Neo-Soul Resolve', reason: 'Warm ii7–V7–Imaj7 jazz-pop curtain call', steps: [[2, 'min', 'm7'], [7, 'maj', '7'], [0, 'maj', 'maj7']], beats: [4, 4, 8] },
      { name: 'Plagal Cathedral', reason: 'SimpleIV → Iadd9 serene acoustic ring-out', steps: [[5, 'maj', 'maj7'], [0, 'maj', 'add9']], beats: [8, 8] }
    ]
  };

  var SECTION_VARIATIONS_MINOR = {
    'Intro': [
      { name: 'Atmospheric Minor Drone', reason: 'Spacious i7 → ♭VI7 establishes dark cinematic mood', steps: [[0, 'min', 'm7'], [8, 'maj', 'maj7']], beats: [8, 8] },
      { name: 'Modal Pulse', reason: 'i – ♭VII two-chord groove inviting bass and drums gradually', steps: [[0, 'min', 'm'], [10, 'maj', '']], beats: [8, 8] },
      { name: 'Acoustic Arpeggio Intro', reason: 'Sticks close to minor home before lifting in Chorus', steps: [[0, 'min', 'm'], [5, 'min', 'm'], [0, 'min', 'm'], [7, 'min', 'm']] },
      { name: 'Relative Light Tease', reason: 'Hints at bright relative ♭III before settling darkly on i', steps: [[3, 'maj', 'maj7'], [8, 'maj', ''], [5, 'min', 'm'], [0, 'min', 'm']] }
    ],
    'Chorus': [
      { name: 'Cinematic Minor Lift', reason: 'Top minor hit pattern (i–bVI–bIII–bVII)', steps: [[0, 'min', 'm'], [8, 'maj', ''], [3, 'maj', ''], [10, 'maj', '']] },
      { name: 'Natural Minor Anthem', reason: 'Off-tonic bVI–bVII–i–V minor chorus hook', steps: [[8, 'maj', ''], [10, 'maj', ''], [0, 'min', 'm'], [7, 'maj', '']] },
      { name: 'Andalusian Descent', reason: 'Dramatic descending bassline into V7 resolution', steps: [[0, 'min', 'm'], [10, 'maj', ''], [8, 'maj', ''], [7, 'maj', '7']] },
      { name: 'Moody bIII Open', reason: 'Starts on relative major bIII for bright minor lift', steps: [[3, 'maj', ''], [10, 'maj', ''], [5, 'min', 'm'], [0, 'min', 'm']] },
      { name: 'Dorian Groove Lift', reason: 'Bright minor-key IV chord lifts the hook', steps: [[0, 'min', 'm7'], [5, 'maj', '7'], [8, 'maj', ''], [10, 'maj', '']] },
      { name: 'Minor Pop Bounce', reason: 'Driving bVI–i–bVII–iv festival hook', steps: [[8, 'maj', ''], [0, 'min', 'm'], [10, 'maj', ''], [5, 'min', 'm']] }
    ],
    'Pre-Chorus': [
      { name: 'Minor Climb', reason: 'Subdominant iv building through V7 into Chorus', steps: [[5, 'min', 'm'], [3, 'maj', ''], [10, 'maj', ''], [7, 'maj', '7']] },
      { name: 'Tension Hold', reason: 'Hovers on bVI and V7sus4 before chorus drop', steps: [[8, 'maj', ''], [5, 'min', 'm'], [7, 'maj', '7sus4'], [7, 'maj', '7']] },
      { name: 'Half-Dim Pull', reason: 'Rich minor iiø7–V7 classical-pop buildup', steps: [[2, 'dim', 'm7b5'], [7, 'maj', '7'], [8, 'maj', ''], [7, 'maj', '7']] },
      { name: 'Dark Stepwise', reason: 'Descending minor iv → bIII → iiø → V7', steps: [[5, 'min', 'm'], [3, 'maj', ''], [2, 'dim', 'm7b5'], [7, 'maj', '7']] },
      { name: 'Modal Lift', reason: 'bVII → bIII tension before dominant turn', steps: [[10, 'maj', ''], [3, 'maj', ''], [8, 'maj', ''], [7, 'maj', '']] },
      { name: 'Plagal Suspense', reason: 'Alternating iv and bVI avoids home tonic i', steps: [[5, 'min', 'm'], [8, 'maj', ''], [5, 'min', 'm'], [7, 'maj', '']] }
    ],
    'Bridge': [
      { name: 'Bossa Minor Turn', reason: 'Harmonic minor turnaround with m7b5 color', steps: [[0, 'min', 'm7'], [5, 'min', 'm7'], [2, 'dim', 'm7b5'], [7, 'maj', '7']] },
      { name: 'Relative Major Visit', reason: 'Visits bright bIII & IV before dark V7 return', steps: [[3, 'maj', ''], [10, 'maj', ''], [5, 'min', 'm'], [7, 'maj', '7']] },
      { name: 'Chromatic Neapolitan', reason: 'Lush bVI–iv–iiø–V7 dramatic bridge', steps: [[8, 'maj', ''], [5, 'min', 'm'], [2, 'dim', 'm7b5'], [7, 'maj', '7']] },
      { name: 'Relative IV–V Lift', reason: 'Temporary bright major window inside minor song', steps: [[8, 'maj', ''], [10, 'maj', ''], [3, 'maj', ''], [7, 'maj', '7']] },
      { name: 'Dorian Surprise', reason: 'Minor i → major IV bright contrast', steps: [[0, 'min', 'm'], [5, 'maj', ''], [8, 'maj', ''], [7, 'maj', '']] },
      { name: 'Deep Minor Drift', reason: 'Spacious iv–v–bVI–V7 slow burn', steps: [[5, 'min', 'm'], [7, 'min', 'm'], [8, 'maj', ''], [7, 'maj', '7']] }
    ],
    'Verse': [
      { name: 'Classic Minor Story', reason: 'Grounded i–iv–bVI–v storytelling verse', steps: [[0, 'min', 'm'], [5, 'min', 'm'], [8, 'maj', ''], [7, 'min', 'm']] },
      { name: 'Dark Minimal Loop', reason: 'Two-color minor groove leaving room for vocals', steps: [[0, 'min', 'm7'], [10, 'maj', ''], [8, 'maj', ''], [10, 'maj', '']] },
      { name: 'Descending Bass', reason: 'Smooth Andalusian minor verse feel', steps: [[0, 'min', 'm'], [10, 'maj', ''], [8, 'maj', ''], [5, 'min', 'm']] },
      { name: 'Relative Contrast', reason: 'Alternates minor i with warm relative major bIII', steps: [[0, 'min', 'm'], [3, 'maj', ''], [5, 'min', 'm'], [7, 'min', 'm']] },
      { name: 'Neo-Soul Minor', reason: 'Extended m7 voicings for intimate pocket', steps: [[0, 'min', 'm7'], [5, 'min', 'm7'], [3, 'maj', 'maj7'], [7, 'maj', '7']] },
      { name: 'Sparse Pedal', reason: 'i–bVI–iv–v melancholic verse loop', steps: [[0, 'min', 'm'], [8, 'maj', ''], [5, 'min', 'm'], [7, 'min', 'm']] }
    ],
    'Outro': [
      { name: 'Cinematic Minor Fade', reason: 'Resolves descending bass softly home on tonic minor i7', steps: [[8, 'maj', ''], [10, 'maj', ''], [0, 'min', 'm7']], beats: [4, 4, 8] },
      { name: 'Dorian Lift Tag', reason: 'Leaves a hopeful major IV shimmer as the track fades out', steps: [[5, 'maj', ''], [0, 'min', 'm7'], [8, 'maj', ''], [0, 'min', 'm7']] },
      { name: 'Bossa Curtain Call', reason: 'Harmonic minor iiø7–V7–i7 signature resolution', steps: [[2, 'dim', 'm7b5'], [7, 'maj', '7'], [0, 'min', 'm7']], beats: [4, 4, 8] },
      { name: 'Minor Plagal Sigh', reason: 'Deep iv → i lingering acoustic cadence', steps: [[5, 'min', 'm7'], [0, 'min', 'm']], beats: [8, 8] }
    ]
  };

  function suggestSectionVariation(allSections, tonicPc, modeKey, targetSectionName, variationIdx) {
    var analysis = analyzeWheelForKey(tonicPc, modeKey);
    var preferFlats = analysis.preferFlats;
    var isMinor = modeKey === 'minor' || modeKey === 'dorian' || modeKey === 'phrygian';
    var poolMap = isMinor ? SECTION_VARIATIONS_MINOR : SECTION_VARIATIONS_MAJOR;
    var variants = poolMap[targetSectionName] || poolMap.Verse;

    var verseFirstPc = null;
    if (allSections && allSections.Verse && allSections.Verse.chords && allSections.Verse.chords.length > 0) {
      var parsedV = parseChord(allSections.Verse.chords[0]);
      if (parsedV) verseFirstPc = parsedV.rootPc;
    }

    var offsetSeed = (variationIdx || 0) % variants.length;
    var chosen = variants[offsetSeed];
    // Prefer a variation whose opening chord contrasts with the Verse's opening root
    if (targetSectionName !== 'Verse' && verseFirstPc !== null) {
      for (var v = 0; v < variants.length; v++) {
        var cand = variants[(offsetSeed + v) % variants.length];
        var candRoot = mod12(tonicPc + cand.steps[0][0]);
        if (candRoot !== verseFirstPc) {
          chosen = cand;
          break;
        }
      }
    }

    var chords = chosen.steps.map(function (st) {
      var pc = mod12(tonicPc + st[0]);
      var bassPc = typeof st[3] === 'number' ? mod12(tonicPc + st[3]) : undefined;
      return buildChordSymbol(pc, st[1], st[2], preferFlats, bassPc);
    });

    return {
      name: chosen.name,
      reason: chosen.reason,
      chords: chords,
      beats: Array.isArray(chosen.beats) ? chosen.beats.slice() : chords.map(function () { return 4; })
    };
  }

  function suggestContrastingSection(currentChords, tonicPc, modeKey, targetSectionName, allSections, variationSeed) {
    return suggestSectionVariation(allSections || null, tonicPc, modeKey, targetSectionName, variationSeed || 0).chords;
  }

  function getDiatonicHarmonyMidi(midiNote, scaleDegreeStep, tonicPc, modeKey, activeChordSym) {
    var mode = MODES[modeKey] || MODES.major;
    var baseScale = mode.scale;
    var step = typeof scaleDegreeStep === 'number' ? scaleDegreeStep : 2;
    if (step === 0) return midiNote;
    var parsedCh = activeChordSym ? (typeof activeChordSym === 'string' ? parseChord(activeChordSym) : activeChordSym) : null;

    function isSafeHarmPc(pcVal) {
      if (!parsedCh || !parsedCh.chordTonePcs || !parsedCh.chordTonePcs.length) return true;
      var p = mod12(pcVal);
      var tones = parsedCh.chordTonePcs;
      if (tones.indexOf(p) !== -1) return true;
      if (tones.some(function (cp) { return mod12(p - cp) === 1; })) return false;
      if (parsedCh.ext === 'sus4' || parsedCh.ext === '7sus4') {
        if (p === mod12(parsedCh.rootPc + 3) || p === mod12(parsedCh.rootPc + 4)) return false;
      } else if (parsedCh.ext !== '5') {
        if (parsedCh.baseQuality === 'maj' && p === mod12(parsedCh.rootPc + 3)) return false;
        if ((parsedCh.baseQuality === 'min' || parsedCh.baseQuality === 'dim') && p === mod12(parsedCh.rootPc + 4)) return false;
      }
      var hasDom7H = tones.indexOf(mod12(parsedCh.rootPc + 10)) !== -1;
      if ((parsedCh.baseQuality === 'min' || parsedCh.baseQuality === 'dim' || hasDom7H) && p === mod12(parsedCh.rootPc + 11)) {
        return false;
      }
      return true;
    }

    // Build chord-inflected local scale pitch classes (2-pass: replace clashing neighbors first)
    var localPcs = baseScale.map(function (iv) { return mod12(tonicPc + iv); });
    if (parsedCh && parsedCh.chordTonePcs && parsedCh.chordTonePcs.length) {
      for (var c = 0; c < parsedCh.chordTonePcs.length; c++) {
        var ct = mod12(parsedCh.chordTonePcs[c]);
        if (localPcs.indexOf(ct) !== -1) continue;
        var repIdx = -1;
        for (var s = 0; s < localPcs.length; s++) {
          if (parsedCh.chordTonePcs.indexOf(localPcs[s]) === -1 &&
              (mod12(localPcs[s] - ct) === 1 || mod12(ct - localPcs[s]) === 1) &&
              !isSafeHarmPc(localPcs[s])) {
            repIdx = s;
            break;
          }
        }
        if (repIdx === -1) {
          for (var s2 = 0; s2 < localPcs.length; s2++) {
            if (parsedCh.chordTonePcs.indexOf(localPcs[s2]) === -1 &&
                (mod12(localPcs[s2] - ct) === 1 || mod12(ct - localPcs[s2]) === 1)) {
              repIdx = s2;
              break;
            }
          }
        }
        if (repIdx !== -1) localPcs[repIdx] = ct;
        else localPcs.push(ct);
      }
    }
    var localRel = [];
    for (var r = 0; r < localPcs.length; r++) {
      var relSemi = mod12(localPcs[r] - tonicPc);
      if (localRel.indexOf(relSemi) === -1) localRel.push(relSemi);
    }
    localRel.sort(function (a, b) { return a - b; });

    var rel = mod12(midiNote - tonicPc);
    var bestIdx = 0;
    var bestDist = 99;
    for (var i = 0; i < localRel.length; i++) {
      var d = Math.abs(localRel[i] - rel);
      var wrapD = Math.min(d, 12 - d);
      if (wrapD < bestDist) {
        bestDist = wrapD;
        bestIdx = i;
      }
    }

    var targetIdx = ((bestIdx + step) % localRel.length + localRel.length) % localRel.length;
    var targetPc = mod12(tonicPc + localRel[targetIdx]);
    var out = midiNote + (step >= 0 ? 1 : -1);
    while (mod12(out) !== targetPc) {
      out += (step >= 0 ? 1 : -1);
    }

    // Consonance guard: if diatonic +3rd lands on a b9/split-3rd clash against activeChordSym, snap to next consonant chord tone
    if (parsedCh && parsedCh.chordTonePcs && parsedCh.chordTonePcs.length && !isSafeHarmPc(out)) {
      var tones = parsedCh.chordTonePcs;
      var dir = step >= 0 ? 1 : -1;
      var cand = midiNote + dir * 2;
      for (var k = 0; k < 12; k++) {
        var probe = cand + dir * k;
        if (tones.indexOf(mod12(probe)) !== -1 && mod12(probe) !== mod12(midiNote) && Math.abs(probe - midiNote) >= 2) {
          out = probe;
          break;
        }
      }
    }

    while (out > 96) out -= 12;
    while (out < 36) out += 12;
    return out;
  }

  function getSmartNextChords(chordObjs, corpusNextList, tonicPc, modeKey) {
    var preferFlats = shouldPreferFlats(tonicPc, modeKey);
    var isMinor = modeKey === 'minor' || modeKey === 'dorian' || modeKey === 'phrygian';
    var bySym = {};
    var standard = [];
    var spice = [];

    var corpusPctByKey = {};
    for (var i = 0; i < (corpusNextList || []).length; i++) {
      var cn = corpusNextList[i];
      corpusPctByKey[mod12(cn.rootPc) + ':' + cn.baseQuality] = cn.pct;
    }

    function addCandidate(rootPc, baseQuality, symOverride, romanOverride, reason, isSpiceFlag, priority) {
      var rPc = mod12(rootPc);
      var sym = symOverride || buildChordSymbol(rPc, baseQuality, '', preferFlats);
      if (bySym[sym]) return;
      var parsed = parseChord(sym);
      var rom = romanOverride || getRomanForChord(rPc, baseQuality, tonicPc, modeKey);
      var pct = corpusPctByKey[rPc + ':' + baseQuality];
      var item = {
        rootPc: parsed ? parsed.rootPc : rPc,
        baseQuality: parsed ? parsed.baseQuality : baseQuality,
        symbol: sym,
        roman: rom,
        pct: typeof pct === 'number' ? pct : null,
        reason: reason,
        isSpice: Boolean(isSpiceFlag),
        priority: priority || 0
      };
      bySym[sym] = item;
      if (item.isSpice) spice.push(item);
      else standard.push(item);
    }

    // Seed with top empirical corpus hits first
    for (var c = 0; c < (corpusNextList || []).length; c++) {
      var hit = corpusNextList[c];
      var hitRel = mod12(hit.rootPc - tonicPc);
      var hitReason = hitRel === 0 ? 'Home Resolve'
        : hitRel === 7 ? 'Dominant Pull'
        : hitRel === 5 ? (hit.baseQuality === 'min' ? 'Borrowed iv Sigh' : 'Subdominant Lift')
        : hitRel === 9 ? 'Relative Minor'
        : hitRel === 10 ? 'Mixolydian Lift'
        : 'Hit Song Motion';
      addCandidate(hit.rootPc, hit.baseQuality, hit.symbol, null, hitReason, false, 100 - c * 8);
    }

    if (!chordObjs || chordObjs.length === 0) {
      if (!isMinor) {
        addCandidate(tonicPc, 'maj', null, 'I', 'Home Opener', false, 95);
        addCandidate(mod12(tonicPc + 5), 'maj', null, 'IV', 'Absent-Tonic Lift', false, 88);
        addCandidate(mod12(tonicPc + 9), 'min', null, 'vi', 'Moody Minor Start', false, 82);
        addCandidate(mod12(tonicPc + 2), 'min', null, 'ii', 'Neo-Soul ii Opener', true, 75);
        addCandidate(mod12(tonicPc + 10), 'maj', null, '♭VII', 'Rock Mixolydian', true, 70);
      } else {
        addCandidate(tonicPc, 'min', null, 'i', 'Minor Home', false, 95);
        addCandidate(mod12(tonicPc + 8), 'maj', null, '♭VI', 'Heroic ♭VI Start', false, 88);
        addCandidate(mod12(tonicPc + 3), 'maj', null, '♭III', 'Warm Relative Maj', false, 82);
        addCandidate(mod12(tonicPc + 10), 'maj', null, '♭VII', 'Modal Driving Start', true, 75);
      }
      return standard.slice(0, 5).concat(spice.slice(0, 2));
    }

    var last = chordObjs[chordObjs.length - 1];
    var rel = mod12(last.rootPc - tonicPc);

    // Universal circle-of-fifths pull (descending 5th target) when dominant/major
    if (last.baseQuality === 'maj') {
      var fifthTargetPc = mod12(last.rootPc + 5);
      var targetRel = mod12(fifthTargetPc - tonicPc);
      var isViTarget = !isMinor && targetRel === 9;
      var targetQ = (isViTarget || (!isMinor && (targetRel === 2 || targetRel === 4)) || (isMinor && (targetRel === 0 || targetRel === 5))) ? 'min' : 'maj';
      addCandidate(fifthTargetPc, targetQ, null, null, rel === 7 ? 'Strong V→I' : '5th Resolution', false, 92);
    }

    if (!isMinor) {
      if (rel === 0) { // From I
        addCandidate(mod12(tonicPc + 7), 'maj', null, 'V', 'Open Fifth Lift', false, 86);
        addCandidate(mod12(tonicPc + 9), 'min', null, 'vi', 'Bittersweet vi', false, 84);
        addCandidate(mod12(tonicPc + 5), 'maj', null, 'IV', 'Wide IV Expansion', false, 82);
        addCandidate(tonicPc, 'maj', buildChordSymbol(tonicPc, 'maj', '', preferFlats, mod12(tonicPc + 4)), 'I/3', 'Bass Walkdown', true, 78);
        addCandidate(mod12(tonicPc + 4), 'maj', buildChordSymbol(mod12(tonicPc + 4), 'maj', '7', preferFlats), 'V7/vi', 'Pulls to vi', true, 76);
      } else if (rel === 5 && last.baseQuality === 'maj') { // From IV
        addCandidate(mod12(tonicPc + 7), 'maj', null, 'V', 'Dominant Lift', false, 88);
        addCandidate(tonicPc, 'maj', null, 'I', 'Warm Plagal Home', false, 84);
        addCandidate(mod12(tonicPc + 9), 'min', null, 'vi', 'Deceptive Flow', false, 78);
        addCandidate(mod12(tonicPc + 5), 'min', null, 'iv', 'Borrowed iv Sigh', true, 90);
        addCandidate(mod12(tonicPc + 10), 'maj', null, '♭VII', 'Backdoor Cadence', true, 74);
      } else if (rel === 7) { // From V
        addCandidate(tonicPc, 'maj', null, 'I', 'Home Resolve', false, 96);
        addCandidate(mod12(tonicPc + 9), 'min', null, 'vi', 'Deceptive Lift', false, 88);
        addCandidate(mod12(tonicPc + 5), 'maj', null, 'IV', 'Retrogression Drive', false, 80);
        addCandidate(mod12(tonicPc + 1), 'maj', buildChordSymbol(mod12(tonicPc + 1), 'maj', '7', true), '♭II7', 'Tritone Resolve', true, 70);
      } else if (rel === 9 && last.baseQuality === 'min') { // From vi
        addCandidate(mod12(tonicPc + 5), 'maj', null, 'IV', 'Anthemic Lift', false, 90);
        addCandidate(mod12(tonicPc + 2), 'min', null, 'ii', 'Smooth Stepdown', false, 84);
        addCandidate(mod12(tonicPc + 7), 'maj', null, 'V', 'Direct Pull', false, 80);
        addCandidate(mod12(tonicPc + 4), 'min', null, 'iii', 'Modal Walkdown', false, 72);
        addCandidate(mod12(tonicPc + 2), 'maj', buildChordSymbol(mod12(tonicPc + 2), 'maj', '7', preferFlats), 'V7/V', 'Bright II7 Push', true, 74);
      } else { // From ii, iii, borrowed, etc.
        addCandidate(mod12(tonicPc + 7), 'maj', null, 'V', 'Cadence Target', false, 88);
        addCandidate(mod12(tonicPc + 5), 'maj', null, 'IV', 'Pre-Dominant', false, 82);
        addCandidate(tonicPc, 'maj', null, 'I', 'Return Home', false, 78);
        addCandidate(mod12(tonicPc + 10), 'maj', null, '♭VII', 'Mixolydian Rock', true, 72);
      }
    } else {
      addCandidate(tonicPc, 'min', null, 'i', 'Minor Resolve', false, 92);
      addCandidate(mod12(tonicPc + 8), 'maj', null, '♭VI', 'Epic Lift', false, 86);
      addCandidate(mod12(tonicPc + 10), 'maj', null, '♭VII', 'Driving Backdoor', false, 84);
      addCandidate(mod12(tonicPc + 5), 'min', null, 'iv', 'Deep Minor Turn', false, 80);
      addCandidate(mod12(tonicPc + 3), 'maj', null, '♭III', 'Relative Bright', false, 76);
      addCandidate(mod12(tonicPc + 7), 'maj', buildChordSymbol(mod12(tonicPc + 7), 'maj', '7', preferFlats), 'V7', 'Harmonic Minor Pull', true, 88);
      addCandidate(mod12(tonicPc + 5), 'maj', null, 'IV', 'Dorian Lift', true, 74);
    }

    return standard.slice(0, 5).concat(spice.slice(0, 2));
  }

  function getProgressionUpgrades(chordObjs, tonicPc, modeKey, chordBeats) {
    if (!chordObjs || chordObjs.length === 0) return [];
    var preferFlats = shouldPreferFlats(tonicPc, modeKey);
    var isMinor = modeKey === 'minor' || modeKey === 'dorian' || modeKey === 'phrygian';
    var scalePcs = getScalePcs(tonicPc, modeKey);
    var syms = chordObjs.map(function (c) { return c.symbol; });
    var curBeats = chordObjs.map(function (_, idx) {
      var rawB = (chordBeats && chordBeats[idx]) ? Number(chordBeats[idx]) : 4;
      return (rawB === 2 || rawB === 4 || rawB === 8) ? rawB : 4;
    });
    var upgrades = [];

    function makeSpliceBeats(insertAt) {
      var nb = curBeats.slice();
      var hostIdx = Math.min(nb.length - 1, Math.max(0, insertAt - 1));
      var hostBeat = nb[hostIdx] || 4;
      if (hostBeat >= 4) {
        var half = hostBeat === 8 ? 4 : 2;
        nb[hostIdx] = half;
        nb.splice(insertAt, 0, half);
      } else {
        nb.splice(insertAt, 0, 2);
      }
      return nb;
    }

    if (!isMinor) {
      // 1. Borrowed iv heartbreak turn after IV (2b + 2b split keeps 4-bar phrase intact!)
      var hasBorrowedIv = chordObjs.some(function (c) { return mod12(c.rootPc - tonicPc) === 5 && c.baseQuality === 'min'; });
      var ivIdx = -1;
      for (var i = 0; i < chordObjs.length; i++) {
        if (mod12(chordObjs[i].rootPc - tonicPc) === 5 && chordObjs[i].baseQuality === 'maj') {
          ivIdx = i;
        }
      }
      if (ivIdx !== -1 && !hasBorrowedIv && chordObjs.length <= 7) {
        var ivMinSym = buildChordSymbol(mod12(tonicPc + 5), 'min', '', preferFlats);
        var clonedIv = syms.slice();
        clonedIv.splice(ivIdx + 1, 0, ivMinSym);
        upgrades.push({
          category: 'Harmony',
          label: '+ Borrowed iv (' + ivMinSym + ')',
          description: 'Splits ' + syms[ivIdx] + ' into 2b + ' + ivMinSym + ' 2b — signature Beatles/Radiohead/Coldplay heart-tug',
          updatedChords: clonedIv,
          updatedBeats: makeSpliceBeats(ivIdx + 1),
          focusChordIdx: ivIdx + 1
        });
      }

      // 2. Smooth Slash-Bass Walkdown (I -> V/7 -> vi, split 2b+2b)
      for (var k = 0; k < chordObjs.length - 1; k++) {
        var curRel = mod12(chordObjs[k].rootPc - tonicPc);
        var nxtRel = mod12(chordObjs[k + 1].rootPc - tonicPc);
        if (curRel === 0 && chordObjs[k].baseQuality === 'maj' && nxtRel === 9 && chordObjs[k + 1].baseQuality === 'min' && chordObjs.length <= 6) {
          var vOver7 = buildChordSymbol(mod12(tonicPc + 7), 'maj', '', preferFlats, mod12(tonicPc + 11));
          var walkCopy = syms.slice();
          walkCopy.splice(k + 1, 0, vOver7);
          upgrades.push({
            category: 'Harmony',
            label: '+ Bass Walkdown (' + vOver7 + ')',
            description: 'Steps bass smoothly down (' + syms[k] + ' → ' + vOver7 + ' → ' + syms[k + 1] + ') without adding extra bars',
            updatedChords: walkCopy,
            updatedBeats: makeSpliceBeats(k + 1),
            focusChordIdx: k + 1
          });
          break;
        }
      }

      // 3. Secondary Dominant Pull before vi (III7 -> vi)
      for (var j = 1; j < chordObjs.length; j++) {
        var r2 = mod12(chordObjs[j].rootPc - tonicPc);
        var prevR = mod12(chordObjs[j - 1].rootPc - tonicPc);
        if (r2 === 9 && chordObjs[j].baseQuality === 'min' && !(prevR === 4 && chordObjs[j - 1].baseQuality === 'maj') && chordObjs.length <= 6) {
          var iii7 = buildChordSymbol(mod12(tonicPc + 4), 'maj', '7', preferFlats);
          var secCopy = syms.slice();
          secCopy.splice(j, 0, iii7);
          upgrades.push({
            category: 'Harmony',
            label: '+ V7/vi Pull (' + iii7 + ')',
            description: 'Inserts a 2-beat ' + iii7 + ' → ' + syms[j] + ' magnetic turnaround before Bar ' + (j + 1),
            updatedChords: secCopy,
            updatedBeats: makeSpliceBeats(j),
            focusChordIdx: j
          });
          break;
        }
      }

      // 3b. Mixolydian ♭VII rock color swap on final non-dominant bar
      if (chordObjs.length >= 3) {
        var b7Pc = mod12(tonicPc + 10);
        var b7Sym = buildChordSymbol(b7Pc, 'maj', '', preferFlats);
        var hasB7 = chordObjs.some(function (c) { return c.rootPc === b7Pc && c.baseQuality === 'maj'; });
        if (!hasB7 && mod12(chordObjs[chordObjs.length - 1].rootPc - tonicPc) === 5) {
          var m7Copy = syms.slice();
          m7Copy[m7Copy.length - 1] = b7Sym;
          upgrades.push({
            category: 'Harmony',
            label: 'Mixolydian ' + b7Sym + ' Lift',
            description: 'Swaps final bar to ' + b7Sym + ' (♭VII) for warm rock/arena drive back to ' + syms[0],
            updatedChords: m7Copy,
            updatedBeats: curBeats.slice(),
            focusChordIdx: m7Copy.length - 1
          });
        }
      }
    } else {
      // Minor / Dorian / Phrygian upgrades
      var lastIdx = chordObjs.length - 1;
      if (mod12(chordObjs[lastIdx].rootPc - tonicPc) === 7 && chordObjs[lastIdx].baseQuality === 'min') {
        var v7Sym = buildChordSymbol(mod12(tonicPc + 7), 'maj', '7', preferFlats);
        var mCopy = syms.slice();
        mCopy[lastIdx] = v7Sym;
        upgrades.push({
          category: 'Harmony',
          label: 'Harmonic Minor V7 (' + v7Sym + ')',
          description: 'Converts minor v into bright ' + v7Sym + ' for magnetic pull into ' + syms[0],
          updatedChords: mCopy,
          updatedBeats: curBeats.slice(),
          focusChordIdx: lastIdx
        });
      }
      // Minor line-cliche slash walkdown (i -> i/♭7 -> ♭VI)
      for (var mk = 0; mk < chordObjs.length - 1; mk++) {
        var mr1 = mod12(chordObjs[mk].rootPc - tonicPc);
        var mr2 = mod12(chordObjs[mk + 1].rootPc - tonicPc);
        if (mr1 === 0 && chordObjs[mk].baseQuality === 'min' && mr2 === 8 && chordObjs.length <= 6) {
          var iOver7 = buildChordSymbol(tonicPc, 'min', '', preferFlats, mod12(tonicPc + 10));
          var mwCopy = syms.slice();
          mwCopy.splice(mk + 1, 0, iOver7);
          upgrades.push({
            category: 'Harmony',
            label: '+ Minor Walk (' + iOver7 + ')',
            description: 'Adds dramatic chromatic bass descent (' + syms[mk] + ' → ' + iOver7 + ' → ' + syms[mk + 1] + ')',
            updatedChords: mwCopy,
            updatedBeats: makeSpliceBeats(mk + 1),
            focusChordIdx: mk + 1
          });
          break;
        }
      }
      // Dorian Major IV soul lift if minor iv exists
      for (var md = 0; md < chordObjs.length; md++) {
        if (mod12(chordObjs[md].rootPc - tonicPc) === 5 && chordObjs[md].baseQuality === 'min') {
          var ivMajSym = buildChordSymbol(mod12(tonicPc + 5), 'maj', '7', preferFlats);
          var dorCopy = syms.slice();
          dorCopy[md] = ivMajSym;
          upgrades.push({
            category: 'Harmony',
            label: 'Dorian Lift (' + ivMajSym + ')',
            description: 'Brightens minor iv to Santana/Daft Punk Dorian ' + ivMajSym + ' for slick soul groove',
            updatedChords: dorCopy,
            updatedBeats: curBeats.slice(),
            focusChordIdx: md
          });
          break;
        }
      }
    }

    // 4. Absent-Tonic Rotation (33.7% of top hits withhold I/i on Bar 1)
    if (chordObjs.length >= 3 && mod12(chordObjs[0].rootPc - tonicPc) === 0) {
      var targetIdx = -1;
      for (var t = 1; t < chordObjs.length; t++) {
        var dRel = mod12(chordObjs[t].rootPc - tonicPc);
        if (dRel === 5 || dRel === 9 || dRel === 8) {
          targetIdx = t;
          break;
        }
      }
      if (targetIdx !== -1) {
        var rotated = syms.slice(targetIdx).concat(syms.slice(0, targetIdx));
        var rotBeats = curBeats.slice(targetIdx).concat(curBeats.slice(0, targetIdx));
        upgrades.push({
          category: 'Harmony',
          label: 'Rotate Start → ' + rotated[0],
          description: 'Starts off-tonic on ' + rotated[0] + ' like 33.7% of chart hits for unstoppable loop lift',
          updatedChords: rotated,
          updatedBeats: rotBeats,
          focusChordIdx: 0
        });
      }
    }

    // 5. Lush Pop/R&B Extension Polish (scale-safe: NEVER put clashing maj7 on V!)
    var allPlain = chordObjs.every(function (c) { return c.ext === '' || c.ext === 'm'; });
    if (allPlain && chordObjs.length >= 2) {
      var lush = chordObjs.map(function (c, idx) {
        if (c.baseQuality === 'dim') return c.symbol;
        var rootNm = getNoteName(c.rootPc, preferFlats);
        var relT = mod12(c.rootPc - tonicPc);
        if (c.baseQuality === 'min') return rootNm + 'm7' + (c.bassPc !== c.rootPc ? '/' + getNoteName(c.bassPc, preferFlats) : '');
        if (relT === 7) return rootNm + (idx === chordObjs.length - 1 ? '7' : 'add9');
        var maj7InKey = scalePcs.indexOf(mod12(c.rootPc + 11)) !== -1;
        var suffix = (maj7InKey && idx % 2 === 1) ? 'maj7' : 'add9';
        return rootNm + suffix + (c.bassPc !== c.rootPc ? '/' + getNoteName(c.bassPc, preferFlats) : '');
      });
      upgrades.push({
        category: 'Harmony',
        label: '✦ Lush 7ths & add9',
        description: 'Key-safe upgrade adding shimmer add9, maj7, and m7 radio voicings without clashing tones',
        updatedChords: lush,
        updatedBeats: curBeats.slice(),
        focusChordIdx: Math.min(1, lush.length - 1)
      });
    }

    return upgrades.slice(0, 4);
  }

  function getHitmakerCoach(opts) {
    opts = opts || {};
    var sectionName = opts.sectionName || 'Verse';
    var chordObjs = Array.isArray(opts.chordObjs) ? opts.chordObjs : [];
    var chordBeats = Array.isArray(opts.chordBeats) ? opts.chordBeats : [];
    var allSections = opts.allSections || {};
    var tonicPc = typeof opts.tonicPc === 'number' ? opts.tonicPc : 0;
    var modeKey = opts.modeKey || 'major';
    var melodyNotes = Array.isArray(opts.melodyNotes) ? opts.melodyNotes : [];
    var curSec = allSections[sectionName] || {};
    var preferFlats = shouldPreferFlats(tonicPc, modeKey);
    var actions = [];

    if (chordObjs.length === 0) {
      var starters = getSectionPairSuggestions(sectionName, allSections, tonicPc, modeKey) || [];
      starters.slice(0, 3).forEach(function (sug) {
        actions.push({
          category: 'Starter',
          label: '✦ ' + sug.name + ': ' + sug.chords.join('–'),
          description: sug.theoryBody || sug.reason,
          updatedChords: sug.chords.slice(),
          updatedBeats: (sug.chordBeats || sug.chords.map(function () { return 4; })).slice(),
          sectionPatch: {
            groove: sug.suggestedGroove,
            bassFeel: sug.suggestedBassFeel
          },
          focusChordIdx: 0
        });
      });
      return {
        readinessBadge: sectionName + ' • Ready to Spark',
        readinessTone: 'cyan',
        diagnosis: 'No chords in ' + sectionName + ' yet — click or ▶ preview a contrasting starter progression tailored to your song.',
        actions: actions
      };
    }

    var verseSec = allSections.Verse || {};
    var syms = chordObjs.map(function (c) { return c.symbol; });
    var curBeats = chordObjs.map(function (_, idx) {
      var b = chordBeats[idx] ? Number(chordBeats[idx]) : 4;
      return (b === 2 || b === 4 || b === 8) ? b : 4;
    });
    var sameAsVerse = sectionName !== 'Verse' && verseSec.chords && verseSec.chords.length > 0 && verseSec.chords.join(',') === syms.join(',');
    var lastRel = mod12(chordObjs[chordObjs.length - 1].rootPc - tonicPc);

    // 1. Section-contrast & dominant lift recommendations
    if (sameAsVerse) {
      var pairSugs = getSectionPairSuggestions(sectionName, allSections, tonicPc, modeKey) || [];
      if (pairSugs[0]) {
        actions.push({
          category: 'Harmony',
          label: 'Lift Contrast: ' + pairSugs[0].chords.join('–'),
          description: sectionName + ' matches your Verse loop exactly — try this contrasting opener for chorus separation.',
          updatedChords: pairSugs[0].chords.slice(),
          updatedBeats: (pairSugs[0].chordBeats || pairSugs[0].chords.map(function () { return 4; })).slice(),
          focusChordIdx: 0
        });
      }
    } else if (sectionName === 'Pre-Chorus' && lastRel !== 7) {
      var v7Sym = buildChordSymbol(mod12(tonicPc + 7), 'maj', '7', preferFlats);
      var preLift = syms.slice();
      preLift[preLift.length - 1] = v7Sym;
      actions.push({
        category: 'Harmony',
        label: 'Aim Pre-Chorus → ' + v7Sym,
        description: 'Points the final Pre-Chorus bar at ' + v7Sym + ' so Beat 1 of the Chorus explodes home.',
        updatedChords: preLift,
        updatedBeats: curBeats.slice(),
        focusChordIdx: preLift.length - 1
      });
    }

    // 2. Chord Upgrades
    var chordUpgrades = getProgressionUpgrades(chordObjs, tonicPc, modeKey, curBeats);
    for (var cu = 0; cu < chordUpgrades.length; cu++) {
      actions.push(chordUpgrades[cu]);
    }

    // 3. Harmonic Rhythm Split / Breathe
    var allFlatFour = curBeats.length >= 3 && curBeats.every(function (b) { return b === 4; });
    if (allFlatFour) {
      var splitBeats = curBeats.slice();
      splitBeats[splitBeats.length - 2] = 2;
      splitBeats[splitBeats.length - 1] = 2;
      actions.push({
        category: 'Rhythm',
        label: '⚡ Split Bar Turnaround (2b+2b)',
        description: 'Speeds up the last 2 chords (' + syms[syms.length - 2] + ' + ' + syms[syms.length - 1] + ') for snappy modern phrasing.',
        updatedChords: syms.slice(),
        updatedBeats: splitBeats,
        focusChordIdx: splitBeats.length - 2
      });
    } else if (curBeats.length === 2 && curBeats[0] === 4 && curBeats[1] === 4) {
      actions.push({
        category: 'Rhythm',
        label: '🌊 Wide 2-Bar Breathe (8b + 8b)',
        description: 'Doubles each chord to 2 full bars so melodies and vocals have generous breathing room.',
        updatedChords: syms.slice(),
        updatedBeats: [8, 8],
        focusChordIdx: 0
      });
    }

    // 4. Groove / Bass / Harmony Lift per Section
    if (sectionName === 'Chorus' && (curSec.harmonyBoost !== 'on' || (curSec.groove || '') !== 'fourFloor')) {
      actions.push({
        category: 'Groove',
        label: '🥁 Chorus Punch (+4-Floor & 3rd Harm)',
        description: 'Boosts Chorus with 4-on-floor drums, octave bass, and +3rd vocal harmony lift.',
        updatedChords: syms.slice(),
        updatedBeats: curBeats.slice(),
        sectionPatch: { groove: 'fourFloor', bassFeel: 'octave', harmonyBoost: 'on' },
        focusChordIdx: 0
      });
    } else if (sectionName === 'Pre-Chorus' && (curSec.playStyle || '') !== 'pulse8') {
      actions.push({
        category: 'Groove',
        label: '📈 Pre-Chorus Drive (8th Pulse)',
        description: 'Switches Pre-Chorus to tight 8th-note chords + walking bass buildup.',
        updatedChords: syms.slice(),
        updatedBeats: curBeats.slice(),
        sectionPatch: { playStyle: 'pulse8', bassFeel: 'walking', groove: 'pop' },
        focusChordIdx: 0
      });
    } else if (sectionName === 'Bridge' && (curSec.groove || '') !== 'halfTime') {
      actions.push({
        category: 'Groove',
        label: '🌙 Bridge Half-Time Drop',
        description: 'Drops the Bridge groove to half-time feel + warm sustained pads for dramatic release.',
        updatedChords: syms.slice(),
        updatedBeats: curBeats.slice(),
        sectionPatch: { groove: 'halfTime', playStyle: 'pad', bassFeel: 'fifth' },
        focusChordIdx: 0
      });
    }

    // 5. Topline / Hook Action
    if (melodyNotes.length === 0) {
      actions.push({
        category: 'Hook',
        label: '🎵 Spark Topline Hook',
        description: 'Generates an instant AA\'BA singable vocal hook tailored to your ' + sectionName + ' chords.',
        updatedChords: syms.slice(),
        updatedBeats: curBeats.slice(),
        hookAction: sectionName === 'Chorus' ? 'chorusLift' : 'hitHook',
        focusChordIdx: 0
      });
    } else {
      var dna = analyzeHookDna(melodyNotes, chordObjs, tonicPc, modeKey, curBeats);
      if (dna.hookScore < 85 && dna.chordTonePct < 65) {
        actions.push({
          category: 'Hook',
          label: '🎯 Snap Hook to Chord Tones (' + dna.chordTonePct + '%)',
          description: dna.coachTip,
          updatedChords: syms.slice(),
          updatedBeats: curBeats.slice(),
          hookAction: 'snap',
          focusChordIdx: 0
        });
      } else if (dna.hookScore < 85 && syms.length >= 3 && dna.motifScoreLabel.indexOf('AA\'BA') === -1) {
        actions.push({
          category: 'Hook',
          label: '🔁 Echo Bar 1→3 Hook (AA\'BA)',
          description: dna.coachTip,
          updatedChords: syms.slice(),
          updatedBeats: curBeats.slice(),
          hookAction: 'echo',
          focusChordIdx: 2
        });
      }
    }

    var tone = sameAsVerse ? 'coral' : (melodyNotes.length > 0 && actions.length <= 2 ? 'emerald' : 'gold');
    var badge = sameAsVerse
      ? (sectionName + ' • Needs Contrast')
      : (sectionName === 'Pre-Chorus' && lastRel !== 7 ? 'Pre-Chorus • Add V7 Pull' : (sectionName + ' • ' + syms.length + ' Chords Ready'));
    var diag = sameAsVerse
      ? (sectionName + ' currently duplicates your Verse chords — apply or ▶ preview a contrasting lift below.')
      : (melodyNotes.length === 0
        ? ('Strong ' + syms.length + '-chord harmonic base — polish chords, tighten Bar 4 rhythm, or spark a hook.')
        : ('Harmonic loop & hook active — audition 1-click splits, colors, or section dynamics below.'));

    return {
      readinessBadge: badge,
      readinessTone: tone,
      diagnosis: diag,
      actions: actions.slice(0, 6)
    };
  }

  function analyzeHookDna(melodyNotes, chordObjs, tonicPc, modeKey, chordBeats) {
    var scalePcs = getScalePcs(tonicPc, modeKey);
    var preferFlats = shouldPreferFlats(tonicPc, modeKey);
    var layout = getChordStepLayout(chordObjs ? chordObjs.length : 0, chordBeats);
    var numBars = Math.max(4, layout.items.length);
    var totalSteps = layout.totalEighthSteps;

    if (!melodyNotes || melodyNotes.length === 0) {
      return {
        noteCount: 0,
        hookScore: 0,
        rangeSemitones: 0,
        rangeLabel: 'Empty',
        chordTonePct: 0,
        motifScoreLabel: 'No motif yet',
        climaxLabel: '—',
        spacePct: 100,
        coachTip: 'Tap Spark Hit Hook or Syllables → Melody to craft an AA\'BA vocal topline.'
      };
    }

    var sorted = (melodyNotes || [])
      .filter(function (n) { return n && typeof n.step === 'number' && n.step >= 0 && n.step < totalSteps; })
      .sort(function (a, b) { return a.step - b.step; });
    if (sorted.length === 0) {
      return {
        noteCount: 0,
        hookScore: 0,
        rangeSemitones: 0,
        rangeLabel: 'Empty',
        chordTonePct: 0,
        motifScoreLabel: 'No motif yet',
        climaxLabel: '—',
        spacePct: 100,
        coachTip: 'Tap Spark Hit Hook or Syllables → Melody to craft an AA\'BA vocal topline.'
      };
    }
    var minM = 127;
    var maxM = 0;
    var climaxStep = 0;
    var groundedStrong = 0;
    var totalStrong = 0;
    var syncopatedCount = 0;
    var occupiedSteps = {};

    for (var i = 0; i < sorted.length; i++) {
      var nt = sorted[i];
      if (nt.midi < minM) minM = nt.midi;
      if (nt.midi > maxM) {
        maxM = nt.midi;
        climaxStep = nt.step;
      }
      var len = Math.max(1, nt.len || 1);
      for (var l = 0; l < len && nt.step + l < totalSteps; l++) {
        occupiedSteps[nt.step + l] = true;
      }

      var pc = mod12(nt.midi);
      var barIdx = findChordIndexAtEighth(layout, nt.step);
      var ch = (chordObjs && chordObjs.length) ? chordObjs[barIdx % chordObjs.length] : null;
      var inChordOrNinth = ch ? (ch.chordTonePcs.indexOf(pc) !== -1 || mod12(ch.rootPc + 2) === pc) : (scalePcs.indexOf(pc) !== -1);

      if (nt.step % 2 === 0) {
        totalStrong++;
        if (inChordOrNinth) groundedStrong++;
      } else {
        syncopatedCount++;
      }
    }

    var rangeSemitones = Math.max(0, maxM - minM);
    var rangeLabel = rangeSemitones <= 12 ? (rangeSemitones + ' st (Singable Sweet Spot)') : (rangeSemitones <= 16 ? (rangeSemitones + ' st (Expressive Pop)') : (rangeSemitones + ' st (Wide)'));
    var chordTonePct = totalStrong > 0 ? Math.round((groundedStrong / totalStrong) * 100) : 100;

    // Check motif repetition across first phrase vs 2nd & 3rd phrases using actual chord layout
    var item0 = layout.items[0] || { startEighth: 0, eighthSteps: 8 };
    var item1 = layout.items[1] || { startEighth: 8, eighthSteps: 8 };
    var item2 = layout.items[2] || { startEighth: 16, eighthSteps: 8 };
    var bar1Offsets = sorted.filter(function (n) { return n.step >= item0.startEighth && n.step < item0.startEighth + item0.eighthSteps; }).map(function (n) { return n.step - item0.startEighth; });
    var bar2Offsets = sorted.filter(function (n) { return n.step >= item1.startEighth && n.step < item1.startEighth + item1.eighthSteps; }).map(function (n) { return n.step - item1.startEighth; });
    var bar3Offsets = sorted.filter(function (n) { return n.step >= item2.startEighth && n.step < item2.startEighth + item2.eighthSteps; }).map(function (n) { return n.step - item2.startEighth; });

    function rhythmSimilarity(a, b) {
      if (!a.length || !b.length) return 0;
      var hits = 0;
      for (var x = 0; x < a.length; x++) {
        if (b.indexOf(a[x]) !== -1) hits++;
      }
      return hits / Math.max(a.length, b.length);
    }

    var sim12 = rhythmSimilarity(bar1Offsets, bar2Offsets);
    var sim13 = rhythmSimilarity(bar1Offsets, bar3Offsets);
    var motifScoreLabel = (sim13 >= 0.65 || sim12 >= 0.7) ? "Strong AA'BA Symmetry" : (sim12 >= 0.35 || sim13 >= 0.35) ? 'Call & Response Pocket' : 'Free Through-Composed';

    var occupiedCount = Object.keys(occupiedSteps).length;
    var spacePct = Math.round(((totalSteps - occupiedCount) / Math.max(1, totalSteps)) * 100);
    var climaxBar = findChordIndexAtEighth(layout, climaxStep) + 1;
    var climaxNote = getNoteName(maxM, preferFlats) + (Math.floor(maxM / 12) - 1);
    var climaxLabel = 'Peak: ' + climaxNote + ' (Bar ' + climaxBar + ')';

    var score = 35;
    if (rangeSemitones >= 4 && rangeSemitones <= 14) score += 20;
    else if (rangeSemitones <= 17) score += 10;
    score += Math.round((chordTonePct / 100) * 20);
    if (sim13 >= 0.65 || sim12 >= 0.7) score += 15;
    else if (sim13 >= 0.35 || sim12 >= 0.35) score += 8;
    if (spacePct >= 20 && spacePct <= 65) score += 10;
    if (syncopatedCount > 0) score += 5;
    score = Math.max(15, Math.min(100, score));

    var coachTip;
    if (chordTonePct < 60) {
      coachTip = 'Try Snap Key to lock more on-beat notes to chord tones for stronger memorability.';
    } else if (sim13 < 0.5 && bar1Offsets.length > 0 && numBars >= 3) {
      coachTip = 'Hit Echo 1→3 to repeat Bar 1\'s rhythmic motif into Bar 3 (AA\'BA hit structure).';
    } else if (syncopatedCount === 0) {
      coachTip = 'Tap Syncopate to push notes ahead of the beat for modern pop pocket.';
    } else if (spacePct < 18) {
      coachTip = 'Leave a beat of rest at Bar 4\'s end so the hook breathes and invites replays.';
    } else if (rangeSemitones > 15) {
      coachTip = 'Slightly tighter interval leaps (within an octave) make chorus hooks easier to sing along.';
    } else {
      coachTip = 'Locked in: singable range, clear chord grounding, and memorable hook phrasing!';
    }

    return {
      noteCount: sorted.length,
      hookScore: score,
      rangeSemitones: rangeSemitones,
      rangeLabel: rangeLabel,
      chordTonePct: chordTonePct,
      motifScoreLabel: motifScoreLabel,
      climaxLabel: climaxLabel,
      spacePct: spacePct,
      coachTip: coachTip
    };
  }

  var PROGRESSION_RECIPES = [
    {
      id: 'pop-axis',
      name: 'Pop Axis Anthem',
      category: 'Pop & Rock',
      numeralsLabel: 'I – V – vi – IV',
      modeHint: 'major',
      steps: [
        { offset: 0, quality: 'maj', ext: '' },
        { offset: 7, quality: 'maj', ext: '' },
        { offset: 9, quality: 'min', ext: 'm' },
        { offset: 5, quality: 'maj', ext: '' }
      ]
    },
    {
      id: 'minor-axis',
      name: 'Emotional Minor Lift',
      category: 'Pop & Rock',
      numeralsLabel: 'vi – IV – I – V',
      modeHint: 'major',
      steps: [
        { offset: 9, quality: 'min', ext: 'm' },
        { offset: 5, quality: 'maj', ext: '' },
        { offset: 0, quality: 'maj', ext: '' },
        { offset: 7, quality: 'maj', ext: '' }
      ]
    },
    {
      id: 'royal-road',
      name: 'Royal Road (J-Pop / Synth)',
      category: 'Pop & Rock',
      numeralsLabel: 'IV – V – iii – vi',
      modeHint: 'major',
      steps: [
        { offset: 5, quality: 'maj', ext: '' },
        { offset: 7, quality: 'maj', ext: '' },
        { offset: 4, quality: 'min', ext: 'm' },
        { offset: 9, quality: 'min', ext: 'm' }
      ]
    },
    {
      id: 'doo-wop-50s',
      name: '1950s Doo-Wop Standard',
      category: '1950s & Classics',
      numeralsLabel: 'I – vi – IV – V',
      modeHint: 'major',
      steps: [
        { offset: 0, quality: 'maj', ext: '' },
        { offset: 9, quality: 'min', ext: 'm' },
        { offset: 5, quality: 'maj', ext: '' },
        { offset: 7, quality: 'maj', ext: '' }
      ]
    },
    {
      id: 'motown-turnaround',
      name: 'Motown / Standards Walk',
      category: '1950s & Classics',
      numeralsLabel: 'I – vi – ii – V',
      modeHint: 'major',
      steps: [
        { offset: 0, quality: 'maj', ext: '' },
        { offset: 9, quality: 'min', ext: 'm' },
        { offset: 2, quality: 'min', ext: 'm' },
        { offset: 7, quality: 'maj', ext: '7' }
      ]
    },
    {
      id: 'blues-12bar',
      name: 'Classic Blues Turnaround',
      category: '1950s & Classics',
      numeralsLabel: 'I7 – IV7 – I7 – V7 – IV7 – I7',
      modeHint: 'major',
      steps: [
        { offset: 0, quality: 'maj', ext: '7' },
        { offset: 5, quality: 'maj', ext: '7' },
        { offset: 0, quality: 'maj', ext: '7' },
        { offset: 7, quality: 'maj', ext: '7' },
        { offset: 5, quality: 'maj', ext: '7' },
        { offset: 0, quality: 'maj', ext: '7' }
      ]
    },
    {
      id: 'creep-borrowed',
      name: 'Heartbreak Borrowed iv',
      category: 'Color & Indie',
      numeralsLabel: 'I – III – IV – iv',
      modeHint: 'major',
      steps: [
        { offset: 0, quality: 'maj', ext: '' },
        { offset: 4, quality: 'maj', ext: '' },
        { offset: 5, quality: 'maj', ext: '' },
        { offset: 5, quality: 'min', ext: 'm' }
      ]
    },
    {
      id: 'mixolydian-rock',
      name: 'Mixolydian Rock Drive',
      category: 'Color & Indie',
      numeralsLabel: 'I – ♭VII – IV – I',
      modeHint: 'mixolydian',
      steps: [
        { offset: 0, quality: 'maj', ext: '' },
        { offset: 10, quality: 'maj', ext: '' },
        { offset: 5, quality: 'maj', ext: '' },
        { offset: 0, quality: 'maj', ext: '' }
      ]
    },
    {
      id: 'nostalgic-plagal',
      name: 'Nostalgic Plagal Sigh',
      category: 'Color & Indie',
      numeralsLabel: 'I – IV – iv – I',
      modeHint: 'major',
      steps: [
        { offset: 0, quality: 'maj', ext: 'maj7' },
        { offset: 5, quality: 'maj', ext: 'maj7' },
        { offset: 5, quality: 'min', ext: 'm' },
        { offset: 0, quality: 'maj', ext: '' }
      ]
    },
    {
      id: 'andalusian',
      name: 'Andalusian Minor Descent',
      category: 'Minor & Cinematic',
      numeralsLabel: 'i – ♭VII – ♭VI – V7',
      modeHint: 'minor',
      steps: [
        { offset: 0, quality: 'min', ext: 'm' },
        { offset: 10, quality: 'maj', ext: '' },
        { offset: 8, quality: 'maj', ext: '' },
        { offset: 7, quality: 'maj', ext: '7' }
      ]
    },
    {
      id: 'epic-minor',
      name: 'Cinematic Minor Lift',
      category: 'Minor & Cinematic',
      numeralsLabel: 'i – ♭VI – ♭III – ♭VII',
      modeHint: 'minor',
      steps: [
        { offset: 0, quality: 'min', ext: 'm' },
        { offset: 8, quality: 'maj', ext: '' },
        { offset: 3, quality: 'maj', ext: '' },
        { offset: 10, quality: 'maj', ext: '' }
      ]
    },
    {
      id: 'jazz-2516',
      name: 'Jazz Rhythm Turnaround',
      category: 'Jazz & Neo-Soul',
      numeralsLabel: 'ii7 – V7 – Imaj7 – VI7',
      modeHint: 'major',
      steps: [
        { offset: 2, quality: 'min', ext: 'm7' },
        { offset: 7, quality: 'maj', ext: '7' },
        { offset: 0, quality: 'maj', ext: 'maj7' },
        { offset: 9, quality: 'maj', ext: '7' }
      ]
    },
    {
      id: 'minor-bossa',
      name: 'Minor Bossa / Jazz',
      category: 'Jazz & Neo-Soul',
      numeralsLabel: 'i7 – iv7 – iiø7 – V7',
      modeHint: 'minor',
      steps: [
        { offset: 0, quality: 'min', ext: 'm7' },
        { offset: 5, quality: 'min', ext: 'm7' },
        { offset: 2, quality: 'dim', ext: 'm7b5' },
        { offset: 7, quality: 'maj', ext: '7' }
      ]
    },
    {
      id: 'neosoul-walkdown',
      name: 'Neo-Soul 7th Walkdown',
      category: 'Jazz & Neo-Soul',
      numeralsLabel: 'Imaj7 – iii7 – vi7 – ii7 – V7',
      modeHint: 'major',
      steps: [
        { offset: 0, quality: 'maj', ext: 'maj7' },
        { offset: 4, quality: 'min', ext: 'm7' },
        { offset: 9, quality: 'min', ext: 'm7' },
        { offset: 2, quality: 'min', ext: 'm7' },
        { offset: 7, quality: 'maj', ext: '7' }
      ]
    }
  ];

  function realizeRecipe(recipeId, tonicPc, modeKey) {
    var recipe = null;
    for (var i = 0; i < PROGRESSION_RECIPES.length; i++) {
      if (PROGRESSION_RECIPES[i].id === recipeId) {
        recipe = PROGRESSION_RECIPES[i];
        break;
      }
    }
    if (!recipe) return [];
    var preferFlats = shouldPreferFlats(tonicPc, modeKey);
    return recipe.steps.map(function (st) {
      return buildChordSymbol(mod12(tonicPc + st.offset), st.quality, st.ext, preferFlats);
    });
  }

  function transposeSectionData(sectionObj, deltaSemitones, preferFlats) {
    var chords = (sectionObj && sectionObj.chords ? sectionObj.chords : []).map(function (sym) {
      return transposeChordSymbol(sym, deltaSemitones, preferFlats);
    });
    var melodyNotes = (sectionObj && sectionObj.melodyNotes ? sectionObj.melodyNotes : []).map(function (nt) {
      var m = nt.midi + deltaSemitones;
      while (m < 48) m += 12;
      while (m > 88) m -= 12;
      return {
        step: nt.step,
        midi: m,
        len: nt.len,
        vel: nt.vel
      };
    });
    return {
      chords: chords,
      chordBeats: (sectionObj && Array.isArray(sectionObj.chordBeats)) ? sectionObj.chordBeats.slice() : undefined,
      melodyNotes: melodyNotes,
      melodyGrid: 8,
      lyrics: sectionObj ? (sectionObj.lyrics || '') : ''
    };
  }

  function getChordStepLayout(chordsCount, chordBeats) {
    var count = chordsCount > 0 ? chordsCount : 4;
    var items = [];
    var eighthCursor = 0;
    var sixteenthCursor = 0;
    var totalBeats = 0;

    for (var i = 0; i < count; i++) {
      var rawB = (chordsCount > 0 && chordBeats && chordBeats[i]) ? Number(chordBeats[i]) : 4;
      var beats = (rawB === 2 || rawB === 4 || rawB === 8) ? rawB : 4;
      var eighthSteps = beats * 2;
      var sixteenthSteps = beats * 4;
      items.push({
        chordIdx: chordsCount > 0 ? i : -1,
        beats: beats,
        startEighth: eighthCursor,
        eighthSteps: eighthSteps,
        endEighth: eighthCursor + eighthSteps,
        startSixteenth: sixteenthCursor,
        sixteenthSteps: sixteenthSteps,
        endSixteenth: sixteenthCursor + sixteenthSteps
      });
      eighthCursor += eighthSteps;
      sixteenthCursor += sixteenthSteps;
      totalBeats += beats;
    }

    return {
      isPlaceholder: chordsCount <= 0,
      items: items,
      totalBeats: totalBeats,
      totalEighthSteps: eighthCursor,
      totalSixteenthSteps: sixteenthCursor
    };
  }

  function findChordIndexAtEighth(layout, eighthStep) {
    if (!layout || !layout.items || layout.items.length === 0) return 0;
    for (var i = 0; i < layout.items.length; i++) {
      var it = layout.items[i];
      if (eighthStep >= it.startEighth && eighthStep < it.endEighth) {
        return i;
      }
    }
    return 0;
  }

  function buildEBarreShape(rootPc, chordObj) {
    var baseFret = mod12(rootPc - 4);
    if (baseFret === 0) baseFret = 12;
    var frets, fingers;
    if (chordObj.baseQuality === 'dim') {
      frets = [baseFret, baseFret + 1, baseFret + 2, baseFret, -1, -1];
      fingers = [1, 2, 3, 1, 0, 0];
    } else if (chordObj.ext === 'sus4') {
      frets = [baseFret, baseFret + 2, baseFret + 2, baseFret + 2, baseFret, baseFret];
      fingers = [1, 2, 3, 4, 1, 1];
    } else if (chordObj.ext === '7sus4') {
      frets = [baseFret, baseFret + 2, baseFret, baseFret + 2, baseFret, baseFret];
      fingers = [1, 3, 1, 4, 1, 1];
    } else if (chordObj.ext === 'sus2' || chordObj.ext === '5') {
      frets = [baseFret, baseFret + 2, baseFret + 2, -1, -1, -1];
      fingers = [1, 3, 4, 0, 0, 0];
    } else if (chordObj.ext === '6') {
      frets = [baseFret, -1, baseFret - 1, baseFret + 1, baseFret, -1];
      fingers = [2, 0, 1, 4, 3, 0];
    } else if (chordObj.ext === 'add9' || chordObj.ext === '9') {
      frets = [baseFret, baseFret + 2, baseFret + 4, baseFret + 1, baseFret, baseFret];
      fingers = [1, 2, 4, 1, 1, 1];
    } else if (chordObj.ext === 'aug' || chordObj.ext === 'aug7') {
      frets = [baseFret, baseFret + 3, baseFret + 2, baseFret + 1, baseFret + 1, -1];
      fingers = [1, 4, 3, 2, 2, 0];
    } else if (chordObj.ext === 'm7') {
      frets = [baseFret, baseFret + 2, baseFret, baseFret, baseFret, baseFret];
      fingers = [1, 3, 1, 1, 1, 1];
    } else if (chordObj.ext === '7') {
      frets = [baseFret, baseFret + 2, baseFret, baseFret + 1, baseFret, baseFret];
      fingers = [1, 3, 1, 2, 1, 1];
    } else if (chordObj.ext === 'maj7') {
      frets = [baseFret, -1, baseFret + 1, baseFret + 1, baseFret, -1];
      fingers = [1, 0, 3, 4, 2, 0];
    } else if (chordObj.baseQuality === 'min') {
      frets = [baseFret, baseFret + 2, baseFret + 2, baseFret, baseFret, baseFret];
      fingers = [1, 3, 4, 1, 1, 1];
    } else {
      frets = [baseFret, baseFret + 2, baseFret + 2, baseFret + 1, baseFret, baseFret];
      fingers = [1, 3, 4, 2, 1, 1];
    }
    return {
      label: 'E-Barre (' + baseFret + 'fr)',
      frets: frets,
      fingers: fingers,
      baseFret: baseFret,
      muted: frets.map(function (f) { return f < 0; }),
      isOpen: false
    };
  }

  function buildABarreShape(rootPc, chordObj) {
    var baseFret = mod12(rootPc - 9);
    if (chordObj.baseQuality === 'dim' && rootPc === 9) {
      return {
        label: 'Open Dim (1fr)',
        frets: [-1, 0, 1, 2, 1, -1],
        fingers: [0, 0, 1, 3, 2, 0],
        baseFret: 1,
        muted: [true, false, false, false, false, true],
        isOpen: true
      };
    }
    if (baseFret === 0) baseFret = 12;
    var frets, fingers;
    if (chordObj.baseQuality === 'dim') {
      frets = [-1, baseFret, baseFret + 1, baseFret + 2, baseFret + 1, -1];
      fingers = [0, 1, 2, 4, 3, 0];
    } else if (chordObj.ext === 'sus2') {
      frets = [-1, baseFret, baseFret + 2, baseFret + 2, baseFret, baseFret];
      fingers = [0, 1, 3, 4, 1, 1];
    } else if (chordObj.ext === 'sus4') {
      frets = [-1, baseFret, baseFret + 2, baseFret + 2, baseFret + 3, baseFret];
      fingers = [0, 1, 2, 3, 4, 1];
    } else if (chordObj.ext === '7sus4') {
      frets = [-1, baseFret, baseFret + 2, baseFret, baseFret + 3, baseFret];
      fingers = [0, 1, 2, 1, 4, 1];
    } else if (chordObj.ext === '5') {
      frets = [-1, baseFret, baseFret + 2, baseFret + 2, -1, -1];
      fingers = [0, 1, 3, 4, 0, 0];
    } else if (chordObj.ext === '9') {
      frets = [-1, baseFret, baseFret - 1, baseFret, baseFret, baseFret];
      fingers = [0, 2, 1, 3, 3, 3];
    } else if (chordObj.ext === 'add9') {
      frets = [-1, baseFret, baseFret + 2, baseFret + 4, baseFret + 2, baseFret];
      fingers = [0, 1, 2, 4, 3, 1];
    } else if (chordObj.ext === 'aug' || chordObj.ext === 'aug7') {
      frets = [-1, baseFret, baseFret + 3, baseFret + 2, baseFret + 2, -1];
      fingers = [0, 1, 4, 2, 3, 0];
    } else if (chordObj.ext === 'm7') {
      frets = [-1, baseFret, baseFret + 2, baseFret, baseFret + 1, baseFret];
      fingers = [0, 1, 3, 1, 2, 1];
    } else if (chordObj.ext === '7') {
      frets = [-1, baseFret, baseFret + 2, baseFret, baseFret + 2, baseFret];
      fingers = [0, 1, 3, 1, 4, 1];
    } else if (chordObj.ext === 'maj7') {
      frets = [-1, baseFret, baseFret + 2, baseFret + 1, baseFret + 2, baseFret];
      fingers = [0, 1, 3, 2, 4, 1];
    } else if (chordObj.baseQuality === 'min') {
      frets = [-1, baseFret, baseFret + 2, baseFret + 2, baseFret + 1, baseFret];
      fingers = [0, 1, 3, 4, 2, 1];
    } else {
      frets = [-1, baseFret, baseFret + 2, baseFret + 2, baseFret + 2, baseFret];
      fingers = [0, 1, 2, 3, 4, 1];
    }
    return {
      label: 'A-Barre (' + baseFret + 'fr)',
      frets: frets,
      fingers: fingers,
      baseFret: baseFret,
      muted: frets.map(function (f) { return f < 0; }),
      isOpen: false
    };
  }

  function buildHighTriadShape(rootPc, chordObj) {
    // D-string anchored 4-string studio shape (strings D3, G3, B3, E4 -> indices 2,3,4,5)
    var dBase = mod12(rootPc - 2);
    if (dBase === 0) dBase = 12;
    var frets, fingers;
    if (chordObj.baseQuality === 'dim') {
      frets = [-1, -1, dBase, dBase + 1, dBase, dBase + 1];
      fingers = [0, 0, 1, 3, 2, 4];
    } else if (chordObj.ext === 'm7') {
      frets = [-1, -1, dBase, dBase + 2, dBase + 1, dBase + 1];
      fingers = [0, 0, 1, 3, 2, 2];
    } else if (chordObj.ext === '7') {
      frets = [-1, -1, dBase, dBase + 2, dBase + 1, dBase + 2];
      fingers = [0, 0, 1, 3, 2, 4];
    } else if (chordObj.ext === 'maj7') {
      frets = [-1, -1, dBase, dBase + 2, dBase + 2, dBase + 2];
      fingers = [0, 0, 1, 2, 3, 4];
    } else if (chordObj.baseQuality === 'min') {
      frets = [-1, -1, dBase, dBase + 2, dBase + 3, dBase + 1];
      fingers = [0, 0, 1, 2, 4, 1];
    } else {
      frets = [-1, -1, dBase, dBase + 2, dBase + 3, dBase + 2];
      fingers = [0, 0, 1, 2, 4, 3];
    }
    return {
      label: 'High Triad (' + dBase + 'fr)',
      frets: frets,
      fingers: fingers,
      baseFret: dBase,
      muted: frets.map(function (f) { return f < 0; }),
      isOpen: false
    };
  }

  function getGuitarVoicings(chordObj) {
    if (!chordObj) {
      return [Object.assign({ label: 'Open Shape' }, getGuitarDiagram(null))];
    }
    var primary = getGuitarDiagram(chordObj);
    var pLabel = primary.isOpen ? 'Open Shape' : ('Pos 1 (' + (primary.baseFret || 1) + 'fr)');
    var list = [Object.assign({ label: pLabel }, primary)];

    var candidates = [
      buildEBarreShape(chordObj.rootPc, chordObj),
      buildABarreShape(chordObj.rootPc, chordObj),
      buildHighTriadShape(chordObj.rootPc, chordObj)
    ];

    var seen = {};
    seen[primary.frets.join(',')] = true;
    for (var i = 0; i < candidates.length; i++) {
      var sig = candidates[i].frets.join(',');
      if (!seen[sig]) {
        seen[sig] = true;
        list.push(candidates[i]);
        if (list.length >= 3) break;
      }
    }
    return list;
  }

  function parseRomanToken(tok, tonicPc, modeKey) {
    var clean = tok.replace(/♭/g, 'b').replace(/♯/g, '#');
    var slashParts = clean.split('/');
    var main = slashParts[0];
    var targetPart = slashParts.length > 1 ? slashParts[1] : null;

    var m = /^([b#]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(ø7|°7|°|o|dim7|dim|ø|m7b5|maj7|m7|7sus4|7|add9|sus2|sus4|aug7|aug|\+|9|6)?$/.exec(main);
    if (!m) return null;

    var acc = m[1] || '';
    var numeral = m[2];
    var suffix = m[3] || '';
    var preferFlats = shouldPreferFlats(tonicPc, modeKey);

    var isUpper = numeral === numeral.toUpperCase();
    var upperNum = numeral.toUpperCase();
    var isMinorFlavor = modeKey === 'minor' || modeKey === 'dorian' || modeKey === 'phrygian';
    var baseOffsets = isMinorFlavor
      ? { 'I': 0, 'II': 2, 'III': 3, 'IV': 5, 'V': 7, 'VI': 8, 'VII': 10 }
      : { 'I': 0, 'II': 2, 'III': 4, 'IV': 5, 'V': 7, 'VI': 9, 'VII': 11 };

    var semitone = baseOffsets[upperNum];
    if (modeKey === 'dorian' && upperNum === 'VI' && !acc) {
      semitone = 9;
    } else if (modeKey === 'phrygian' && upperNum === 'II' && !acc) {
      semitone = 1;
    } else if (modeKey === 'lydian' && upperNum === 'IV' && !acc && suffix.indexOf('°') !== -1) {
      semitone = 6;
    }
    if (acc === 'b') {
      var majOffsets = { 'I': 0, 'II': 2, 'III': 4, 'IV': 5, 'V': 7, 'VI': 9, 'VII': 11 };
      semitone = majOffsets[upperNum] - 1;
    } else if (acc === '#') {
      semitone += 1;
    }

    var quality = 'maj';
    var ext = suffix;
    if (suffix === '°' || suffix === 'o' || suffix === 'dim') {
      quality = 'dim';
      ext = '°';
    } else if (suffix === 'ø' || suffix === 'ø7' || suffix === 'm7b5') {
      quality = 'dim';
      ext = 'm7b5';
    } else if (suffix === 'dim7' || suffix === '°7') {
      quality = 'dim';
      ext = 'dim7';
    } else if (suffix === '+' || suffix === 'aug' || suffix === 'aug7') {
      quality = 'maj';
      ext = suffix === 'aug7' ? 'aug7' : 'aug';
    } else if (!isUpper) {
      quality = 'min';
      if (!suffix) ext = 'm';
      else if (suffix === '7') ext = 'm7';
    }

    var rootPc = mod12(tonicPc + semitone);
    var bassPc = undefined;

    if (targetPart) {
      if (targetPart === '3') {
        bassPc = mod12(rootPc + (quality === 'maj' ? 4 : 3));
      } else if (targetPart === '5') {
        bassPc = mod12(rootPc + (quality === 'dim' ? 6 : 7));
      } else if (targetPart === '7') {
        bassPc = mod12(tonicPc + 11);
      } else {
        // Secondary dominant notation like V/vi or V7/ii
        var secTarget = parseRomanToken(targetPart, tonicPc, modeKey);
        if (secTarget) {
          var secParsed = parseChord(secTarget);
          if (secParsed) {
            rootPc = mod12(secParsed.rootPc + 7);
            quality = 'maj';
            ext = suffix || '7';
          }
        }
      }
    }

    return buildChordSymbol(rootPc, quality, ext, preferFlats || acc === 'b', bassPc);
  }

  function parseProgressionInput(rawText, tonicPc, modeKey) {
    if (!rawText || typeof rawText !== 'string') return [];
    var cleaned = rawText
      .replace(/\|/g, ' ')
      .replace(/,/g, ' ')
      .replace(/→|->|—|–/g, ' ')
      .replace(/\s-\s/g, ' ');

    // Split hyphens used as chord separators (C-G-Am-F), while preserving spaces first
    var rawTokens = cleaned.trim().split(/\s+/);
    var tokens = [];
    for (var i = 0; i < rawTokens.length; i++) {
      var tk = rawTokens[i].trim();
      if (!tk) continue;
      if (tk.indexOf('-') !== -1 && tk.indexOf('-7') === -1) {
        var subs = tk.split('-');
        for (var s = 0; s < subs.length; s++) {
          if (subs[s].trim()) tokens.push(subs[s].trim());
        }
      } else {
        tokens.push(tk);
      }
    }

    var out = [];
    for (var t = 0; t < tokens.length; t++) {
      var token = tokens[t];
      var fromRoman = parseRomanToken(token, tonicPc || 0, modeKey || 'major');
      if (fromRoman) {
        out.push(fromRoman);
        continue;
      }
      var parsedChord = parseChord(token);
      if (parsedChord) {
        out.push(parsedChord.normalizedSymbol);
      }
    }
    return out;
  }

  function getModulationOptions(tonicPc, modeKey) {
    var mode = MODES[modeKey] || MODES.major;
    var curFlats = shouldPreferFlats(tonicPc, modeKey);
    var curKeyName = getNoteName(tonicPc, curFlats);
    var isMinor = modeKey === 'minor' || modeKey === 'dorian' || modeKey === 'phrygian';

    function fmtKey(pc, mKey) {
      return getNoteName(pc, shouldPreferFlats(pc, mKey)) + ' ' + (MODES[mKey] ? MODES[mKey].shortName : 'Major');
    }

    function dom7(targetPc, mKey) {
      return buildChordSymbol(mod12(targetPc + 7), 'maj', '7', shouldPreferFlats(targetPc, mKey));
    }

    var options = [];

    // 1. Half-step Truck Driver Chorus Lift (+1)
    var halfUp = mod12(tonicPc + 1);
    options.push({
      id: 'half-step-up',
      title: 'Final Chorus +1 Half-Step Lift',
      targetLabel: curKeyName + ' → ' + fmtKey(halfUp, modeKey),
      newTonicPc: halfUp,
      newModeKey: modeKey,
      deltaSemitones: 1,
      prepChord: dom7(halfUp, modeKey),
      sharedPivots: [],
      description: 'Classic Whitney/Beyoncé final chorus adrenaline surge (+1 semitone via ' + dom7(halfUp, modeKey) + ').'
    });

    // 2. Whole-step Lift (+2)
    var wholeUp = mod12(tonicPc + 2);
    options.push({
      id: 'whole-step-up',
      title: 'Bright +2 Whole-Step Modulation',
      targetLabel: curKeyName + ' → ' + fmtKey(wholeUp, modeKey),
      newTonicPc: wholeUp,
      newModeKey: modeKey,
      deltaSemitones: 2,
      prepChord: dom7(wholeUp, modeKey),
      sharedPivots: [],
      description: 'Soaring key change up a whole step using V7 (' + dom7(wholeUp, modeKey) + ') as a launchpad.'
    });

    // 3. Relative Major <-> Minor Pivot
    var relPc = isMinor ? mod12(tonicPc + 3) : mod12(tonicPc + 9);
    var relMode = isMinor ? 'major' : 'minor';
    var relPivots = isMinor
      ? [buildChordSymbol(relPc, 'maj', '', shouldPreferFlats(relPc, relMode)), buildChordSymbol(mod12(tonicPc + 5), 'min', '', curFlats)]
      : [buildChordSymbol(relPc, 'min', '', shouldPreferFlats(relPc, relMode)), buildChordSymbol(mod12(tonicPc + 5), 'maj', '', curFlats)];
    options.push({
      id: 'relative-pivot',
      title: isMinor ? 'Brighten to Relative Major' : 'Darken to Relative Minor',
      targetLabel: curKeyName + ' ' + mode.shortName + ' → ' + fmtKey(relPc, relMode),
      newTonicPc: relPc,
      newModeKey: relMode,
      deltaSemitones: 0,
      keepChordsPitch: true,
      prepChord: dom7(relPc, relMode),
      sharedPivots: relPivots,
      description: 'Shares all 7 chords on your Circle of Fifths golden window for an effortless emotional shift.'
    });

    // 4. Clockwise Dominant Modulation (+7 / +1 sharp)
    var fifthUp = mod12(tonicPc + 7);
    options.push({
      id: 'circle-clockwise',
      title: 'Clockwise Fifths Shift (Brighter +1♯)',
      targetLabel: curKeyName + ' → ' + fmtKey(fifthUp, modeKey),
      newTonicPc: fifthUp,
      newModeKey: modeKey,
      deltaSemitones: 7,
      prepChord: dom7(fifthUp, modeKey),
      sharedPivots: [
        buildChordSymbol(fifthUp, isMinor ? 'min' : 'maj', '', shouldPreferFlats(fifthUp, modeKey)),
        buildChordSymbol(mod12(tonicPc + 9), 'min', '', curFlats)
      ],
      description: 'Moves 1 wedge clockwise on the Circle of Fifths using ' + dom7(fifthUp, modeKey) + ' (II7) to brighten the Bridge.'
    });

    // 5. Counter-Clockwise Subdominant Modulation (+5 / +1 flat)
    var fourthUp = mod12(tonicPc + 5);
    options.push({
      id: 'circle-ccw',
      title: 'Counter-Clockwise Lift (Warmer +1♭)',
      targetLabel: curKeyName + ' → ' + fmtKey(fourthUp, modeKey),
      newTonicPc: fourthUp,
      newModeKey: modeKey,
      deltaSemitones: 5,
      prepChord: dom7(fourthUp, modeKey),
      sharedPivots: [
        buildChordSymbol(fourthUp, isMinor ? 'min' : 'maj', '', shouldPreferFlats(fourthUp, modeKey)),
        buildChordSymbol(tonicPc, 'maj', '', curFlats)
      ],
      description: 'Moves 1 wedge counter-clockwise using ' + dom7(fourthUp, modeKey) + ' (I7 → new Home) for warm soul contrast.'
    });

    return options;
  }

  function getKeyScaleSummary(tonicPc, modeKey) {
    var mode = MODES[modeKey] || MODES.major;
    var preferFlats = shouldPreferFlats(tonicPc, modeKey);
    var isMinorFlavor = modeKey === 'minor' || modeKey === 'dorian' || modeKey === 'phrygian';
    var pentatonicIntervals = isMinorFlavor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
    var degreeNames = modeKey === 'minor'
      ? ['1', '2', '♭3', '4', '5', '♭6', '♭7']
      : (modeKey === 'dorian'
        ? ['1', '2', '♭3', '4', '5', '6', '♭7']
        : (modeKey === 'mixolydian'
          ? ['1', '2', '3', '4', '5', '6', '♭7']
          : (modeKey === 'lydian'
            ? ['1', '2', '3', '♯4', '5', '6', '7']
            : (modeKey === 'phrygian'
              ? ['1', '♭2', '♭3', '4', '5', '♭6', '♭7']
              : ['1', '2', '3', '4', '5', '6', '7']))));

    var scaleNotes = mode.scale.map(function (iv, idx) {
      var pc = mod12(tonicPc + iv);
      var midi = 60 + tonicPc + iv;
      if (midi > 79) midi -= 12;
      return {
        pc: pc,
        name: getNoteName(pc, preferFlats),
        midi: midi,
        isPentatonic: pentatonicIntervals.indexOf(iv) !== -1,
        degree: degreeNames[idx] || String(idx + 1)
      };
    });

    var keyProf = getKeyAffectProfile(tonicPc, modeKey);
    return {
      scaleNotes: scaleNotes,
      description: getNoteName(tonicPc, preferFlats) + ' ' + mode.shortName + ' — ' + keyProf.archetype + ' (gold = safest pentatonic hook notes)'
    };
  }

  function analyzeProgressionVisuals(chordObjs, tonicPc, modeKey, smartVoiceLeading, chordBeats) {
    if (!chordObjs || chordObjs.length === 0) return [];
    var analysis = analyzeWheelForKey(tonicPc, modeKey);
    var preferFlats = analysis.preferFlats;
    var prevUpper = null;
    var prevVoices = null;
    var items = [];

    for (var i = 0; i < chordObjs.length; i++) {
      var ch = chordObjs[i];
      if (!ch) continue;
      var wedge = findWedgeForChord(ch);
      var func = 'chromatic';
      var roman = getRomanForChord(ch.rootPc, ch.baseQuality, tonicPc, modeKey, ch.ext);
      if (wedge) {
        for (var w = 0; w < analysis.wedges.length; w++) {
          if (analysis.wedges[w].id === wedge.ring + '-' + wedge.index) {
            func = getHarmonicFunction(ch.rootPc, ch.baseQuality, tonicPc, modeKey, analysis.wedges[w].isDiatonic, ch.ext);
            roman = getRomanForChord(ch.rootPc, ch.baseQuality, tonicPc, modeKey, ch.ext);
            break;
          }
        }
      } else {
        func = getHarmonicFunction(ch.rootPc, ch.baseQuality, tonicPc, modeKey, false, ch.ext);
      }

      var voicing = getVoicingMidi(ch, prevUpper, smartVoiceLeading !== false);
      prevUpper = voicing.upper;

      var combined = [voicing.bass].concat(voicing.upper || []);
      while (combined.length < 4) {
        combined.push((combined[combined.length - 1] || 60) + 12);
      }
      var voices = combined.slice(0, 4).sort(function (a, b) { return a - b; });
      var voiceNames = voices.map(function (m) {
        return getNoteName(m, preferFlats) + (Math.floor(m / 12) - 1);
      });

      var baseTension = func === 'tonic' ? 22
        : func === 'subdominant' ? 46
        : func === 'borrowed' ? 62
        : func === 'secondary' ? 76
        : func === 'dominant' ? 82
        : 86;
      var extStr = ch.ext || '';
      var spiceBonus = 0;
      if (extStr.indexOf('7') !== -1 || extStr.indexOf('6') !== -1) spiceBonus += 6;
      if (extStr.indexOf('9') !== -1 || extStr.indexOf('sus') !== -1) spiceBonus += 9;
      if (ch.baseQuality === 'dim' || extStr.indexOf('b5') !== -1) spiceBonus += 12;
      if (ch.bassPc !== ch.rootPc) spiceBonus += 7;
      if (i === 0 && func === 'tonic' && !extStr) baseTension = 16;
      var tension = Math.max(10, Math.min(98, baseTension + spiceBonus));

      var commonTones = [];
      var halfSteps = [];
      if (prevVoices) {
        for (var p = 0; p < prevVoices.length; p++) {
          for (var c = 0; c < voices.length; c++) {
            if (prevVoices[p] === voices[c]) {
              commonTones.push({ prevVoiceIdx: p, curVoiceIdx: c, midi: voices[c] });
            } else if (Math.abs(voices[c] - prevVoices[p]) === 1) {
              halfSteps.push({ prevVoiceIdx: p, curVoiceIdx: c, fromMidi: prevVoices[p], toMidi: voices[c] });
            }
          }
        }
      }

      var rawB = (chordBeats && chordBeats[i]) ? Number(chordBeats[i]) : 4;
      var beats = (rawB === 2 || rawB === 4 || rawB === 8) ? rawB : 4;

      items.push({
        chordObj: ch,
        symbol: ch.symbol,
        roman: roman,
        harmonicFunction: func,
        beats: beats,
        tension: tension,
        voices: voices,
        voiceNames: voiceNames,
        commonTonesWithPrev: commonTones,
        halfStepResolutions: halfSteps
      });
      prevVoices = voices;
    }

    return items;
  }

  function getFullFretboardMap(tonicPc, modeKey, activeChordObj, capoFret, activeDiag) {
    var mode = MODES[modeKey] || MODES.major;
    var preferFlats = shouldPreferFlats(tonicPc, modeKey);
    var scalePcs = getScalePcs(tonicPc, modeKey);
    var isMinorFlavor = modeKey === 'minor' || modeKey === 'dorian' || modeKey === 'phrygian';
    var pentIntervals = isMinorFlavor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
    var pentPcs = pentIntervals.map(function (iv) { return mod12(tonicPc + iv); });
    var chordPcs = activeChordObj && activeChordObj.chordTonePcs ? activeChordObj.chordTonePcs : [];
    var capo = Math.max(0, Number(capoFret || 0));
    var openMidis = [40, 45, 50, 55, 59, 64]; // E2, A2, D3, G3, B3, E4
    var degreeNames = modeKey === 'minor'
      ? ['1', '2', '♭3', '4', '5', '♭6', '♭7']
      : (modeKey === 'dorian'
        ? ['1', '2', '♭3', '4', '5', '6', '♭7']
        : (modeKey === 'mixolydian'
          ? ['1', '2', '3', '4', '5', '6', '♭7']
          : (modeKey === 'lydian'
            ? ['1', '2', '3', '♯4', '5', '6', '7']
            : (modeKey === 'phrygian'
              ? ['1', '♭2', '♭3', '4', '5', '♭6', '♭7']
              : ['1', '2', '3', '4', '5', '6', '7']))));

    var refPc = activeChordObj ? mod12(activeChordObj.rootPc) : mod12(tonicPc);
    var INTERVAL_NAMES = ['R', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', 'M7'];
    var hasNinth = Boolean(activeChordObj && activeChordObj.ext && (activeChordObj.ext.indexOf('9') !== -1));
    var hasAugFifth = Boolean(activeChordObj && activeChordObj.ext && activeChordObj.ext.indexOf('aug') !== -1);

    // Map active chord diagram (capo-relative) onto physical frets
    var physShapeFrets = null;
    var physShapeFingers = null;
    var mutedStrings = [false, false, false, false, false, false];
    var positiveShapeFrets = [];
    if (activeDiag && Array.isArray(activeDiag.frets) && activeDiag.frets.length === 6) {
      physShapeFrets = [];
      physShapeFingers = Array.isArray(activeDiag.fingers) ? activeDiag.fingers.slice() : [0, 0, 0, 0, 0, 0];
      for (var sf = 0; sf < 6; sf++) {
        var df = activeDiag.frets[sf];
        if (df < 0) {
          physShapeFrets.push(-1);
          mutedStrings[sf] = true;
        } else {
          var pf = df + capo;
          physShapeFrets.push(pf);
          if (df > 0) positiveShapeFrets.push(pf);
        }
      }
    }

    // Playable 4-5 fret Arpeggio Box around active voicing
    var arpBoxMin = capo;
    var arpBoxMax = Math.min(12, capo + 4);
    if (positiveShapeFrets.length > 0) {
      var minS = Math.min.apply(null, positiveShapeFrets);
      var maxS = Math.max.apply(null, positiveShapeFrets);
      arpBoxMin = Math.max(capo, Math.min(8, minS > capo ? minS - 1 : capo));
      arpBoxMax = Math.min(12, Math.max(arpBoxMin + 4, maxS));
      if (arpBoxMax - arpBoxMin > 4) arpBoxMin = Math.max(capo, arpBoxMax - 4);
    }

    // Playable 4-fret Pentatonic Hook Box anchored cleanly to key root on E6 or A5 string
    var hookAnchor = mod12(tonicPc - 4); // Low E fret for tonic
    if (hookAnchor < capo) hookAnchor += 12;
    if (hookAnchor > 8) {
      var altA = mod12(tonicPc - 9);
      if (altA < capo) altA += 12;
      if (altA <= 9) hookAnchor = altA;
    }
    var hookBoxMin = Math.max(capo, Math.min(8, hookAnchor > capo ? hookAnchor - 1 : capo));
    var hookBoxMax = Math.min(12, hookBoxMin + 4);

    var strings = openMidis.map(function (openMidi, sIdx) {
      var frets = [];
      for (var f = 0; f <= 12; f++) {
        var midi = openMidi + f;
        var pc = mod12(midi);
        var scaleIdx = scalePcs.indexOf(pc);
        var inScale = scaleIdx !== -1;
        var relSemis = mod12(pc - refPc);
        var intervalLbl = INTERVAL_NAMES[relSemis] || String(relSemis);
        if (hasNinth && relSemis === 2) intervalLbl = '9';
        if (hasAugFifth && relSemis === 8) intervalLbl = '♯5';
        var isVoicingDot = Boolean(physShapeFrets && physShapeFrets[sIdx] === f);
        frets.push({
          stringIdx: sIdx,
          fret: f,
          midi: midi,
          pc: pc,
          noteName: getNoteName(pc, preferFlats),
          degree: inScale ? (degreeNames[scaleIdx] || String(scaleIdx + 1)) : '',
          interval: intervalLbl,
          inScale: inScale,
          isPentatonic: pentPcs.indexOf(pc) !== -1,
          isChordTone: chordPcs.indexOf(pc) !== -1,
          isRoot: Boolean(activeChordObj && pc === activeChordObj.rootPc),
          isBehindCapo: capo > 0 && f < capo,
          isOpenAtCapo: capo > 0 && f === capo,
          inVoicingShape: isVoicingDot,
          finger: isVoicingDot && physShapeFingers ? (physShapeFingers[sIdx] || 0) : 0,
          inArpBox: f >= arpBoxMin && f <= arpBoxMax,
          inHookBox: f >= hookBoxMin && f <= hookBoxMax
        });
      }
      return frets;
    });

    return {
      strings: strings,
      capoFret: capo,
      preferFlats: preferFlats,
      mutedStrings: mutedStrings,
      activeChordSymbol: activeChordObj ? activeChordObj.symbol : '',
      chordRootName: getNoteName(refPc, preferFlats),
      arpBoxRange: [arpBoxMin, arpBoxMax],
      hookBoxRange: [hookBoxMin, hookBoxMax]
    };
  }

  function buildNeckArpeggioSequence(fretMap) {
    if (!fretMap || !fretMap.strings) return [];
    var chosen = [];
    // Prefer exact voicing dots first; fallback to ascending chord tones inside Arpeggio Box
    for (var s = 0; s < 6; s++) {
      var row = fretMap.strings[s];
      var voicingCell = null;
      var boxChordCells = [];
      for (var f = 0; f < row.length; f++) {
        var cell = row[f];
        if (cell.isBehindCapo) continue;
        if (cell.inVoicingShape) {
          voicingCell = cell;
          break;
        }
        if (cell.inArpBox && cell.isChordTone) {
          boxChordCells.push(cell);
        }
      }
      if (voicingCell) chosen.push(voicingCell);
      else if (boxChordCells.length > 0) chosen.push(boxChordCells[0]);
    }
    if (chosen.length === 0) return [];
    // Up & graceful turn-around on top 2 strings for musical arpeggio phrasing
    var seq = chosen.slice();
    if (chosen.length >= 4) {
      seq.push(chosen[chosen.length - 2], chosen[chosen.length - 3]);
    }
    return seq.map(function (c) {
      return { stringIdx: c.stringIdx, fret: c.fret, midi: c.midi, noteName: c.noteName, interval: c.interval };
    });
  }

  function buildNeckHookSequence(fretMap) {
    if (!fretMap || !fretMap.strings) return [];
    var pool = [];
    // Gather playable Pentatonic Hook notes inside Hook Box from G/B/e strings (melodic treble pocket) first, falling back to D
    for (var s = 2; s < 6; s++) {
      var row = fretMap.strings[s];
      for (var f = 0; f < row.length; f++) {
        var cell = row[f];
        if (!cell.isBehindCapo && cell.inHookBox && (cell.isPentatonic || cell.isChordTone)) {
          pool.push(cell);
        }
      }
    }
    if (pool.length < 4) {
      for (var s2 = 0; s2 < 6; s2++) {
        var r2 = fretMap.strings[s2];
        for (var f2 = 0; f2 < r2.length; f2++) {
          var c2 = r2[f2];
          if (!c2.isBehindCapo && (c2.isPentatonic || c2.isChordTone)) pool.push(c2);
        }
      }
    }
    if (pool.length === 0) return [];
    pool.sort(function (a, b) { return a.midi - b.midi || a.fret - b.fret; });
    // Pick up to 6 unique-pitch ascending melodic steps and resolve back onto a Root/Chord-Tone landing note
    var unique = [];
    var seenMidi = {};
    for (var i = 0; i < pool.length; i++) {
      if (!seenMidi[pool[i].midi]) {
        seenMidi[pool[i].midi] = true;
        unique.push(pool[i]);
      }
    }
    var mid = Math.max(0, Math.floor(unique.length / 2) - 2);
    var slice = unique.slice(mid, mid + 5);
    var landing = slice.filter(function (n) { return n.isRoot || n.isChordTone; });
    var endNote = landing.length > 0 ? landing[0] : slice[0];
    var pattern = slice.length >= 4
      ? [slice[0], slice[1], slice[2], slice[3], slice[2], slice[1], endNote]
      : slice.concat([endNote]);
    return pattern.map(function (c) {
      return { stringIdx: c.stringIdx, fret: c.fret, midi: c.midi, noteName: c.noteName, interval: c.interval };
    });
  }

  var SECTION_ROLE_INFO = {
    'Intro': {
      name: 'Intro',
      roleBadge: 'Atmosphere & Tease',
      roleTone: 'cyan',
      summary: 'Sets the key, tempo, and mood in 2–4 bars before the Verse enters.',
      theoryTip: 'Best with 2 sustained chords (I–IV or vi–IV) so the Verse entrance feels fresh.',
      defaultGroove: 'acoustic',
      defaultBassFeel: 'root',
      defaultPlayStyle: 'arpUp',
      defaultMelodyStyle: 'arpeggio'
    },
    'Verse': {
      name: 'Verse',
      roleBadge: 'Story & Groove',
      roleTone: 'gold',
      summary: 'Establishes lyrical storytelling and leaves harmonic headroom for the Chorus.',
      theoryTip: 'Ground on I/vi or converse between i/iv; keep top range slightly lower than Chorus.',
      defaultGroove: 'acoustic',
      defaultBassFeel: 'root',
      defaultPlayStyle: 'strum',
      defaultMelodyStyle: 'lyrical'
    },
    'Pre-Chorus': {
      name: 'Pre-Chorus',
      roleBadge: 'Tension Climb',
      roleTone: 'coral',
      summary: 'Builds harmonic suspense and aims toward Dominant V so the Chorus explodes on beat 1.',
      theoryTip: 'Start on ii, vi, or IV (skipping tonic I) and finish on V, V7, or V7sus4.',
      defaultGroove: 'pop',
      defaultBassFeel: 'walking',
      defaultPlayStyle: 'pulse8',
      defaultMelodyStyle: 'callResponse'
    },
    'Chorus': {
      name: 'Chorus',
      roleBadge: 'Peak Payoff Hook',
      roleTone: 'gold',
      summary: 'Your song\'s most memorable emotional payoff, highest topline, and widest groove.',
      theoryTip: 'Contrast with the Verse opener (e.g. Verse starts on I → Chorus lifts on IV or vi) and repeat clear AA\'BA hook motifs.',
      defaultGroove: 'fourFloor',
      defaultBassFeel: 'octave',
      defaultPlayStyle: 'strum',
      defaultMelodyStyle: 'chorusLift'
    },
    'Bridge': {
      name: 'Bridge',
      roleBadge: 'Harmonic Contrast',
      roleTone: 'violet',
      summary: 'Resets ear fatigue after 2 Choruses by visiting new chords, relative minor, or borrowed colors.',
      theoryTip: 'Use borrowed iv/♭VI, secondary dominant V7/vi, or shift center to vi/IV, then end on V7 back to Chorus.',
      defaultGroove: 'halfTime',
      defaultBassFeel: 'fifth',
      defaultPlayStyle: 'pad',
      defaultMelodyStyle: 'soul'
    },
    'Outro': {
      name: 'Outro',
      roleBadge: 'Resolution & Tag',
      roleTone: 'emerald',
      summary: 'Brings finality with a lingering tonic cadence or fades out over a hypnotic hook tag.',
      theoryTip: 'Borrowed iv → I (plagal sigh) or Chorus fade-out loops give listeners a satisfying finish.',
      defaultGroove: 'acoustic',
      defaultBassFeel: 'root',
      defaultPlayStyle: 'arpDown',
      defaultMelodyStyle: 'pedalAnthem'
    }
  };

  function getSectionRoleInfo(sectionName) {
    return SECTION_ROLE_INFO[sectionName] || SECTION_ROLE_INFO.Verse;
  }

  var KEY_AFFECT_PROFILES = {
    major: {
      0: { label: "C Major", keySig: "0", archetype: "Pure White-Key Clarity", affect: "Candid, hymn-like, conversational warmth. All white keys ease gospel/pop triad walks while open C/Fmaj7 guitar shapes ring cleanly.", hits: "\"Let It Be\" (Beatles), \"Imagine\" (John Lennon), \"Lean on Me\" (Bill Withers)" },
      1: { label: "Db Major", keySig: "5♭", archetype: "Velvet Black-Key Glow", affect: "Lush noir piano warmth (all 5 black keys form Db pentatonic) and gritty Eb-tuned open-D arena rock chime.", hits: "\"Sweet Child o' Mine\" (Guns N' Roses), \"Mr. Brightside\" (The Killers), \"Someone You Loved\"" },
      2: { label: "D Major", keySig: "2♯", archetype: "Sunlit Open-String Triumph", affect: "Radiant festival lift fueled by the guitar's open D bass string, ringing Dsus2/4 shimmer, and bright violin resonance.", hits: "\"With or Without You\" (U2), \"Love Story\" (Taylor Swift), \"BIRDS OF A FEATHER\" (Billie Eilish)" },
      3: { label: "Eb Major", keySig: "3♭", archetype: "Heroic Soul & Brass Warmth", affect: "Noble gospel gravitas. Native concert home for Eb/Bb brass sections, Capo-3 C guitar shapes, and slack-tuned rock.", hits: "\"Fix You\" (Coldplay), \"Landslide\" (Fleetwood Mac), \"She Will Be Loved\" (Maroon 5)" },
      4: { label: "E Major", keySig: "4♯", archetype: "Six-String Electric Brilliance", affect: "Wide-open arena resonance anchored by the guitar's lowest open E2 string with shimmering unfretted B/e top drones.", hits: "\"Don't Stop Believin'\" (Journey), \"Under the Bridge\" (RHCP), \"What's Going On\" (Marvin Gaye)" },
      5: { label: "F Major", keySig: "1♭", archetype: "Pastoral Crooner Intimacy", affect: "Grounded fireside warmth with one flat on keys—flattering conversational vocal tessituras and soulful horn beds.", hits: "\"Hey Jude\" (Beatles), \"Yesterday\" (Beatles), \"Free Fallin'\" (Tom Petty)" },
      6: { label: "F# / Gb Major", keySig: "6♯/6♭", archetype: "Neon Black-Key Euphoria", affect: "High-gloss ecstatic pop shimmer on raised black-key pentatonics, pushing choruses into a sparkling upper vocal belt.", hits: "\"Born This Way\" (Lady Gaga), \"Pink Pony Club\" (Chappell Roan), \"When I Come Around\" (Green Day)" },
      7: { label: "G Major", keySig: "1♯", archetype: "Golden Folk-Rock Hearth", affect: "Earthy, communal storytelling—five standard guitar strings ring open in key, defining folk, country, and indie rock.", hits: "\"Wish You Were Here\" (Pink Floyd), \"Blackbird\" (Beatles), \"Creep\" (Radiohead)" },
      8: { label: "Ab Major", keySig: "4♭", archetype: "Plush R&B & Pop Velvet", affect: "Opulent, romantic midrange cushion beloved by Motown horns, neo-soul piano, and Capo-1 G-shape acoustic strummers.", hits: "\"Every Breath You Take\" (Police), \"Viva La Vida\" (Coldplay), \"I Want You Back\" (Jackson 5)" },
      9: { label: "A Major", keySig: "3♯", archetype: "Bright Pop-Rock Sunrise", affect: "Crisp, forward-leaning drive mixing open A2/E4 guitar sparkle with the prime pop chorus vocal belt.", hits: "\"Someone Like You\" (Adele), \"Here Comes the Sun\" (Beatles), \"Cruel Summer\" (Taylor Swift)" },
      10: { label: "Bb Major", keySig: "2♭", archetype: "Gospel Brass & Arena Soul", affect: "Bold concert authority—first-call key for Bb trumpets, tenor saxophones, swing standards, and piano-gospel anthems.", hits: "\"Purple Rain\" (Prince), \"Bohemian Rhapsody\" (Queen), \"drivers license\" (Olivia Rodrigo)" },
      11: { label: "B Major", keySig: "5♯", archetype: "Crystalline Indie Shimmer", affect: "Luminous jewel-like tension blending 5 black piano keys with ringing open B/e guitar strings over high barre chords.", hits: "\"Sir Duke\" (Stevie Wonder), \"Yellow\" (Coldplay), \"Sweet Caroline\" (Neil Diamond)" }
    },
    minor: {
      0: { label: "C Minor", keySig: "3♭", archetype: "Stormy Theatrical Gravitas", affect: "Defiant, cinematic drama and brass noir pairing heavy C2 bass weight with Bb/Eb horns and gospel stomps.", hits: "\"Rolling in the Deep\" (Adele), \"Crazy\" (Gnarls Barkley), \"All Along the Watchtower\" (Hendrix)" },
      1: { label: "C# Minor", keySig: "4♯", archetype: "Restless Nocturnal Drive", affect: "Urgent, brooding momentum—letting E-relative guitar players weave fretted minor roots around ringing B/e drones.", hits: "\"California Dreamin'\" (Mamas & Papas), \"Shape of You\" (Ed Sheeran), \"Counting Stars\" (OneRepublic)" },
      2: { label: "D Minor", keySig: "1♭", archetype: "Poignant Torch & Rock Bite", affect: "Solemn Requiem gravity and flamenco bite powered by open-D guitar sustain and smooth 1-flat keyboard walkdowns.", hits: "\"Sultans of Swing\" (Dire Straits), \"Back to Black\" (Amy Winehouse), \"Lose Yourself\" (Eminem)" },
      3: { label: "Eb / D# Minor", keySig: "6♭/6♯", archetype: "Black-Key Clavinet Funk", affect: "Sleek, high-voltage nocturnal groove sitting squarely on the 5 black piano keys with deep 39 Hz sub-bass punch.", hits: "\"Superstition\" (Stevie Wonder), \"Take Five\" (Dave Brubeck), \"Industry Baby\" (Lil Nas X)" },
      4: { label: "E Minor", keySig: "1♯", archetype: "Cavernous Open-E Resonance", affect: "Raw, spacious folk-to-heavy sustain anchored directly on the guitar's lowest open E2 string.", hits: "\"Nothing Else Matters\" (Metallica), \"Zombie\" (Cranberries), \"Seven Nation Army\" (White Stripes)" },
      5: { label: "F Minor", keySig: "4♭", archetype: "Chest-Punch Synth & Grunge", affect: "Fierce yearning and massive club impact—F1 (43.7 Hz) locks into the chest-thump sweet spot of sub-basses and 808s.", hits: "\"Smells Like Teen Spirit\" (Nirvana), \"Blinding Lights\" (The Weeknd), \"Hello\" (Adele)" },
      6: { label: "F# Minor", keySig: "3♯", archetype: "Hypnotic Bassline Tension", affect: "Taut nocturnal strut with tight 46 Hz synth bass punch and signature Capo-2 Em acoustic hooks.", hits: "\"Billie Jean\" (Michael Jackson), \"Wonderwall\" (Oasis), \"Numb\" (Linkin Park)" },
      7: { label: "G Minor", keySig: "2♭", archetype: "Sultry Noir & Brass Groove", affect: "Slinky, shadowy Latin/jazz cool on 2 flats with agile minimalist pop bass weight.", hits: "\"bad guy\" (Billie Eilish), \"Havana\" (Camila Cabello), \"Shine On You Crazy Diamond\" (Pink Floyd)" },
      8: { label: "G# / Ab Minor", keySig: "5♯/7♭", archetype: "Sleek Midnight Synth-Pop", affect: "Dark electro-glamour and moody hip-hop poise built from black-key clusters and Capo-4 Em guitar voicings.", hits: "\"Poker Face\" (Lady Gaga), \"Stan\" (Eminem ft. Dido), \"Work\" (Rihanna)" },
      9: { label: "A Minor", keySig: "0", archetype: "Pure Storytelling Melancholy", affect: "Immediate, unadorned emotion—all white keys and open A2 guitar bass invite flamenco descents and acoustic ballads.", hits: "\"Stairway to Heaven\" (Led Zeppelin), \"House of the Rising Sun\" (Animals), \"Flowers\" (Miley Cyrus)" },
      10: { label: "Bb Minor", keySig: "5♭", archetype: "Widescreen Vocal Melodrama", affect: "Shadowy 5-flat piano velvet framing soaring, high-stakes chorus belts.", hits: "\"Chandelier\" (Sia), \"Believer\" (Imagine Dragons), \"Papaoutai\" (Stromae)" },
      11: { label: "B Minor", keySig: "2♯", archetype: "Highway Mystique & Funk Strut", affect: "Wistful, propulsive groove bridging 2nd-fret barre grit with open G/D/A shimmer in rock, disco, and EDM.", hits: "\"Hotel California\" (Eagles), \"Get Lucky\" (Daft Punk), \"Levitating\" (Dua Lipa)" }
    }
  };

  var MODE_AFFECT_PROFILES = {
    major: { badge: "Bright & Anthemic (3 + Leading 7)", body: "Resolved Ionian clarity. Leading-tone 7→1 pull delivers classic triumphant pop arrivals.", hits: "\"Let It Be\", \"Don't Stop Believin'\"" },
    minor: { badge: "Cinematic & Earnest (♭3, ♭6, ♭7)", body: "Aeolian emotional depth. Replaces stiff classical pull with surging ♭VI–♭VII–i anthem lifts.", hits: "\"Rolling in the Deep\", \"Losing My Religion\"" },
    dorian: { badge: "Cool Funk & Soul (Natural ♮6 / IV)", body: "Minor groove without heavy gloom—the raised 6th creates Major IV for disco, Latin rock & neo-soul vamps.", hits: "\"Oye Como Va\", \"Uptown Funk\", \"Get Lucky\"" },
    mixolydian: { badge: "Bluesy Rock Swagger (Flat ♭7 / ♭VII)", body: "Rebellious, cyclical groove trading polite V7 cadences for stomping I–♭VII–IV arena motion.", hits: "\"Royals\", \"Sympathy for the Devil\", \"Hey Jude\" (Coda)" },
    lydian: { badge: "Dreamy Cinema Float (Raised ♯4 / II)", body: "Weightless wonder & dream-pop shimmer—keep bass anchored on I while shifting I ↔ Major II.", hits: "\"Dreams\" (Fleetwood Mac), \"Jane Says\"" },
    phrygian: { badge: "Flamenco Fire & Dark Tension (Flat ♭2)", body: "Hypnotic Spanish/psych/metal gravity driven by the tight ½-step ♭II → i drop into home.", hits: "\"White Rabbit\", \"Wherever I May Roam\", \"Pyramid Song\"" }
  };

  function getKeyAffectProfile(tonicPc, modeKey) {
    var pc = mod12(tonicPc || 0);
    var mKey = (modeKey && MODES[modeKey]) ? modeKey : 'major';
    var isMin = mKey === 'minor' || mKey === 'dorian' || mKey === 'phrygian';
    var table = isMin ? KEY_AFFECT_PROFILES.minor : KEY_AFFECT_PROFILES.major;
    return table[pc] || KEY_AFFECT_PROFILES.major[0];
  }

  function getKeyTheoryTooltip(tonicPc, modeKey) {
    var mKey = (modeKey && MODES[modeKey]) ? modeKey : 'major';
    var modeObj = MODES[mKey] || MODES.major;
    var preferFlats = shouldPreferFlats(tonicPc, mKey);
    var tonicName = getNoteName(tonicPc, preferFlats);
    var prof = getKeyAffectProfile(tonicPc, mKey);
    var modeProf = MODE_AFFECT_PROFILES[mKey] || MODE_AFFECT_PROFILES.major;
    return {
      title: tonicName + ' ' + modeObj.shortName + '  •  ' + prof.archetype,
      badge: 'Key Sig: ' + prof.keySig,
      tone: (mKey === 'minor' || mKey === 'phrygian') ? 'violet' : 'gold',
      body: prof.affect,
      meta: 'Hits: ' + prof.hits,
      hint: (mKey === 'major' || mKey === 'minor') ? ('Mode Character: ' + modeProf.badge + '.') : modeProf.body
    };
  }

  function getModeTheoryTooltip(modeKey, tonicPc) {
    var mKey = (modeKey && MODES[modeKey]) ? modeKey : 'major';
    var modeObj = MODES[mKey] || MODES.major;
    var modeProf = MODE_AFFECT_PROFILES[mKey] || MODE_AFFECT_PROFILES.major;
    var preferFlats = shouldPreferFlats(tonicPc || 0, mKey);
    var tName = getNoteName(tonicPc || 0, preferFlats);
    return {
      title: tName + ' ' + modeObj.name,
      badge: modeProf.badge,
      tone: (mKey === 'lydian' || mKey === 'dorian') ? 'cyan' : (mKey === 'phrygian' || mKey === 'minor' ? 'violet' : 'gold'),
      body: modeProf.body,
      meta: 'Modal Hits: ' + modeProf.hits,
      hint: 'Switching modes rotates the Wheel\'s golden 7-chord window and re-flavors all chord relationships.'
    };
  }

  function getWedgeTheoryTooltip(wedgeInfo, displaySymbol, analysis, progressionChords, sugItem) {
    if (!wedgeInfo || !analysis) return null;
    var parsed = parseChord(displaySymbol || wedgeInfo.symbol);
    var preferFlats = analysis.preferFlats;
    var tonicName = analysis.tonicName + (analysis.modeKey === 'minor' ? 'm' : '');
    var modeName = (MODES[analysis.modeKey] && MODES[analysis.modeKey].shortName) || 'Major';
    var notesStr = parsed ? parsed.noteNames.join(' – ') : '';
    var func = wedgeInfo.harmonicFunction;
    var ringLabel = wedgeInfo.ring === 'major' ? 'Major Triad' : (wedgeInfo.ring === 'minor' ? 'Minor Triad' : 'Diminished');
    var toneMap = { tonic: 'gold', subdominant: 'cyan', dominant: 'coral', borrowed: 'violet', secondary: 'violet', chromatic: 'emerald' };
    var funcTitle = {
      tonic: 'Tonic Home',
      subdominant: 'Subdominant Lift',
      dominant: 'Dominant Pull',
      borrowed: 'Borrowed Modal Color',
      secondary: 'Secondary Dominant',
      chromatic: 'Chromatic / Outside Key'
    }[func] || 'Harmonic Color';

    var body = '';
    var isHomeTonicChord = wedgeInfo.rootPc === analysis.tonicPc &&
      ((wedgeInfo.ring === 'major' && (analysis.modeKey === 'major' || analysis.modeKey === 'mixolydian' || analysis.modeKey === 'lydian')) ||
       (wedgeInfo.ring === 'minor' && (analysis.modeKey === 'minor' || analysis.modeKey === 'dorian' || analysis.modeKey === 'phrygian')));
    if (isHomeTonicChord) {
      var homeProf = getKeyAffectProfile(analysis.tonicPc, analysis.modeKey);
      body = homeProf.archetype + ': ' + homeProf.affect + ' (Hits: ' + homeProf.hits + ').';
    } else if (wedgeInfo.ring === 'dim') {
      var resTargetPc = mod12(wedgeInfo.rootPc + 1);
      body = 'Tight minor-3rd diminished tension (' + wedgeInfo.roman + ') containing a restless tritone. Naturally wants to squeeze inward by ½-step to ' + getNoteName(resTargetPc, preferFlats) + '.';
    } else if (func === 'tonic') {
      body = 'Feels like home base or an atmospheric tonic substitute in ' + tonicName + ' ' + modeName + '. Anchors melodies cleanly on beat 1.';
    } else if (func === 'subdominant') {
      body = 'Expansive lifted motion (' + wedgeInfo.roman + ') that opens harmonic space away from home—classic for Pre-Chorus climbs and Chorus emotional peaks.';
    } else if (func === 'dominant') {
      body = 'Strong leading-tone magnetic tension (' + wedgeInfo.roman + ') pulling the ear directly back to tonic ' + tonicName + ' at section ends and cadences.';
    } else if (func === 'secondary') {
      var targetPc = mod12(wedgeInfo.rootPc + 5);
      var secTargetSym = buildChordSymbol(targetPc, targetPc === mod12(analysis.tonicPc + 9) || targetPc === mod12(analysis.tonicPc + 2) || targetPc === mod12(analysis.tonicPc + 4) ? 'min' : 'maj', '', preferFlats);
      body = 'Secondary Dominant pull outside the home key: raises a leading tone to slingshot straight into ' + secTargetSym + ' (a 5th counter-clockwise on the wheel).';
    } else if (func === 'borrowed') {
      body = 'Modal Mixture chord borrowed from the parallel minor/major scale of ' + tonicName + '. Adds instant nostalgic heartbreak or stadium arena grit.';
    } else {
      body = 'Coloristic chord outside the ' + tonicName + ' ' + modeName + ' window—striking for dramatic Bridges or unexpected modulations.';
    }

    var voiceNote = '';
    if (progressionChords && progressionChords.length > 0 && parsed) {
      var lastCh = progressionChords[progressionChords.length - 1];
      var shared = [];
      for (var i = 0; i < parsed.chordTonePcs.length; i++) {
        var pc = parsed.chordTonePcs[i];
        if (lastCh.chordTonePcs.indexOf(pc) !== -1) {
          var nm = getNoteName(pc, preferFlats);
          if (shared.indexOf(nm) === -1) shared.push(nm);
        }
      }
      voiceNote = shared.length > 0
        ? ('From ' + lastCh.symbol + ': shares ' + shared.join(', ') + ' (smooth bridge)')
        : ('From ' + lastCh.symbol + ': fresh harmonic shift (0 shared tones)');
    }

    var hint = '';
    if (sugItem) {
      var pctText = typeof sugItem.pct === 'number' ? (' (' + sugItem.pct + '% of matching hits go here next)') : '';
      hint = '✦ Suggested Next Move: ' + sugItem.reason + pctText + '. Click to append, or Right-Click / Shift+Click to audition.';
    } else if (wedgeInfo.isDiatonic) {
      hint = func === 'subdominant'
        ? 'Great for Pre-Chorus lift or off-tonic Chorus bar 1. Click to append.'
        : (func === 'dominant' ? 'Place at Bar 4 or Pre-Chorus end to launch the Chorus. Click to append.' : 'Click to append to combo, or Shift+Click / Right-Click to audition.');
    } else {
      hint = 'Try in a Bridge or final Chorus bar for lush contrast! Click to append, or Shift+Click to audition.';
    }

    return {
      title: (parsed ? parsed.symbol : wedgeInfo.symbol) + '  •  ' + wedgeInfo.roman,
      badge: funcTitle + (wedgeInfo.isDiatonic ? ' (In Key)' : ''),
      tone: toneMap[func] || 'cyan',
      body: body,
      meta: ringLabel + (notesStr ? (' • Notes: ' + notesStr) : '') + (voiceNote ? (' • ' + voiceNote) : ''),
      hint: hint
    };
  }

  function getBezelTheoryTooltip(slotIdx, currentTonicPc, currentModeKey) {
    var idx = mod12(slotIdx);
    var slot = WHEEL_SLOTS[idx];
    if (!slot) return null;
    var mKey = (currentModeKey && MODES[currentModeKey]) ? currentModeKey : 'major';
    var analysis = analyzeWheelForKey(currentTonicPc || 0, mKey);
    var isMinMode = mKey === 'minor' || mKey === 'dorian' || mKey === 'phrygian';
    var curCenter = analysis.kCenter;
    var distCw = mod12(idx - curCenter);
    var distCcw = mod12(curCenter - idx);
    var shiftMsg = '';
    if (distCw === 0) {
      shiftMsg = 'Active key signature center (' + analysis.tonicName + ' ' + (MODES[mKey] ? MODES[mKey].shortName : 'Major') + ').';
    } else if (distCw <= distCcw) {
      shiftMsg = distCw + (distCw === 1 ? ' step' : ' steps') + ' clockwise (+' + distCw + '♯ brighter energy).';
    } else {
      shiftMsg = distCcw + (distCcw === 1 ? ' step' : ' steps') + ' counter-clockwise (+' + distCcw + '♭ warmer feel).';
    }

    var primaryPc = isMinMode ? slot.minorPc : slot.majorPc;
    var prof = getKeyAffectProfile(primaryPc, isMinMode ? 'minor' : 'major');
    return {
      title: 'Key of ' + (isMinMode ? (slot.minor + ' Minor / ' + slot.major + ' Major') : (slot.major + ' Major / ' + slot.minor + ' Minor')),
      badge: prof.archetype + ' (' + slot.keySig + ')',
      tone: distCw === 0 ? 'gold' : 'cyan',
      body: prof.affect,
      meta: shiftMsg + ' Hits: ' + prof.hits,
      hint: 'Click this bezel arc to rotate the golden harmonic window to ' + (isMinMode ? slot.minor : slot.major) + '.'
    };
  }

  function getNoteTheoryTooltip(midiOrPc, keyInfo, activeChordObj, contextLabel) {
    var hasOctave = midiOrPc >= 24;
    var pc = mod12(midiOrPc);
    var preferFlats = keyInfo ? Boolean(keyInfo.preferFlats) : false;
    var tonicPc = keyInfo ? (keyInfo.tonicPc || 0) : 0;
    var modeKey = keyInfo ? (keyInfo.modeKey || 'major') : 'major';
    var mode = MODES[modeKey] || MODES.major;
    var scale = mode.scale || [0, 2, 4, 5, 7, 9, 11];
    var isMinorFlavor = modeKey === 'minor' || modeKey === 'dorian' || modeKey === 'phrygian';
    var pentIntervals = isMinorFlavor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];

    var noteName = getNoteName(pc, preferFlats) + (hasOctave ? (Math.floor(midiOrPc / 12) - 1) : '');
    var rel = mod12(pc - tonicPc);
    var scaleIdx = scale.indexOf(rel);
    var degNames = ['1 Tonic (Home)', '2 Supertonic', '3 Mediant', '4 Subdominant', '5 Dominant', '6 Submediant', '7 Leading Tone'];
    var degLabel = scaleIdx !== -1 ? ('Scale Degree ' + degNames[scaleIdx]) : 'Chromatic Passing Tone';
    var isPent = pentIntervals.indexOf(rel) !== -1;
    var inChord = Boolean(activeChordObj && activeChordObj.chordTonePcs && activeChordObj.chordTonePcs.indexOf(pc) !== -1);
    var isChordRoot = Boolean(activeChordObj && mod12(activeChordObj.rootPc) === pc);

    var badge = isChordRoot ? 'Chord Root' : (inChord ? 'Chord Tone' : (isPent ? 'Pentatonic Hook Note' : (scaleIdx !== -1 ? 'In-Key Scale Note' : 'Chromatic Color')));
    var tone = (isChordRoot || inChord) ? 'gold' : (isPent ? 'cyan' : (scaleIdx !== -1 ? 'emerald' : 'violet'));

    var body = '';
    if (inChord && activeChordObj) {
      body = 'Core harmonic tone inside ' + activeChordObj.symbol + ' (' + activeChordObj.noteNames.join(' · ') + '). Sounds locked-in and memorable on downbeats.';
    } else if (isPent) {
      body = 'One of the 5 zero-clash Pentatonic hook tones in ' + getNoteName(tonicPc, preferFlats) + ' ' + mode.shortName + '—works effortlessly over almost any chord change.';
    } else if (scaleIdx === 3 || scaleIdx === 6) {
      body = 'Scale degree ' + (scaleIdx + 1) + ' creates melodic pull wanting to resolve by step onto a chord tone (beat-2/off-beat tension).';
    } else if (scaleIdx !== -1) {
      body = 'Diatonic scale color note adding smooth stepwise flow between ' + (activeChordObj ? activeChordObj.symbol : 'chord') + ' tones.';
    } else {
      body = 'Outside the key signature—great as a quick chromatic grace note or blues scoop leading into a chord tone.';
    }

    var hint = contextLabel || (inChord ? 'Best for strong beats (1 & 3) and held Chorus climaxes.' : 'Use on syncopated 8th notes or passing phrases into a gold Chord Tone.');
    return {
      title: noteName + '  •  ' + degLabel,
      badge: badge,
      tone: tone,
      body: body,
      meta: getNoteName(tonicPc, preferFlats) + ' ' + mode.shortName + (activeChordObj ? (' • Active Chord: ' + activeChordObj.symbol) : ''),
      hint: hint
    };
  }

  function getChordCardTooltip(chordObj, chordIndex, totalChords, beats, visualItem, analysis) {
    if (!chordObj) return null;
    var roman = visualItem ? visualItem.roman : getRomanForChord(chordObj.rootPc, chordObj.baseQuality, analysis.tonicPc, analysis.modeKey);
    var func = visualItem ? visualItem.harmonicFunction : 'chromatic';
    var tension = visualItem ? visualItem.tension : 40;
    var toneMap = { tonic: 'gold', subdominant: 'cyan', dominant: 'coral', borrowed: 'violet', secondary: 'violet', chromatic: 'emerald' };
    var commonCount = visualItem && visualItem.commonTonesWithPrev ? visualItem.commonTonesWithPrev.length : 0;
    var halfCount = visualItem && visualItem.halfStepResolutions ? visualItem.halfStepResolutions.length : 0;

    var posRole = chordIndex === 0
      ? 'Bar 1 Opener: sets the section\'s starting emotional anchor.'
      : (chordIndex === totalChords - 1
        ? 'Turnaround Slot: aims the loop back into Bar 1 (or the next section).'
        : 'Mid-Phrase Connector: carries forward momentum with tension ' + tension + '/100.');
    var vlDetail = (chordIndex > 0 && visualItem)
      ? (' Voice-leading from previous chord: ' + commonCount + ' common tone(s), ' + halfCount + ' ½-step pull(s).')
      : '';
    return {
      title: 'Bar ' + (chordIndex + 1) + ': ' + chordObj.symbol + ' (' + roman + ')',
      badge: func.charAt(0).toUpperCase() + func.slice(1) + ' • Tension ' + tension + '/100',
      tone: toneMap[func] || 'gold',
      body: posRole + vlDetail,
      meta: beats + ' beats • Notes: ' + chordObj.noteNames.join(' · ') + (visualItem ? (' • Voicing: ' + visualItem.voiceNames.join(' ')) : ''),
      hint: 'Click to focus on Piano & Guitar Neck; click "4b" to split bars or "✦" to add maj7 / add9 / slash bass.'
    };
  }

  function getSectionPairSuggestions(sectionName, allSections, tonicPc, modeKey) {
    var analysis = analyzeWheelForKey(tonicPc, modeKey);
    var preferFlats = analysis.preferFlats;
    var isMinor = modeKey === 'minor' || modeKey === 'dorian' || modeKey === 'phrygian';
    var poolMap = isMinor ? SECTION_VARIATIONS_MINOR : SECTION_VARIATIONS_MAJOR;
    var variants = poolMap[sectionName] || poolMap.Verse;
    var role = getSectionRoleInfo(sectionName);

    var verseFirstPc = null;
    var verseSig = '';
    if (allSections && allSections.Verse && allSections.Verse.chords && allSections.Verse.chords.length > 0) {
      verseSig = allSections.Verse.chords.join(',');
      var pv = parseChord(allSections.Verse.chords[0]);
      if (pv) verseFirstPc = pv.rootPc;
    }
    var chorusFirstPc = null;
    var chorusFirstSym = '';
    if (allSections && allSections.Chorus && allSections.Chorus.chords && allSections.Chorus.chords.length > 0) {
      chorusFirstSym = allSections.Chorus.chords[0];
      var pcObj = parseChord(chorusFirstSym);
      if (pcObj) chorusFirstPc = pcObj.rootPc;
    }

    var scored = [];
    for (var i = 0; i < variants.length; i++) {
      var v = variants[i];
      var chords = v.steps.map(function (st) {
        var pc = mod12(tonicPc + st[0]);
        var bassPc = typeof st[3] === 'number' ? mod12(tonicPc + st[3]) : undefined;
        return buildChordSymbol(pc, st[1], st[2], preferFlats, bassPc);
      });
      var beats = Array.isArray(v.beats) ? v.beats.slice() : chords.map(function () { return 4; });
      var romans = chords.map(function (sym) {
        var cObj = parseChord(sym);
        return cObj ? getRomanForChord(cObj.rootPc, cObj.baseQuality, tonicPc, modeKey) : sym;
      });
      var score = 10 - i;
      var contextNote = '';

      if (chords.join(',') === verseSig && sectionName !== 'Verse') {
        score -= 8;
      }
      var firstObj = parseChord(chords[0]);
      var lastObj = parseChord(chords[chords.length - 1]);
      if (sectionName === 'Chorus' && verseFirstPc !== null && firstObj && firstObj.rootPc !== verseFirstPc) {
        score += 6;
        contextNote = 'Opens on ' + chords[0] + ' for instant harmonic contrast against your Verse!';
      } else if (sectionName === 'Pre-Chorus' && lastObj && chorusFirstPc !== null && mod12(lastObj.rootPc - chorusFirstPc) === 7) {
        score += 7;
        contextNote = 'Ends on ' + chords[chords.length - 1] + ' (dominant V) resolving straight into Chorus ' + chorusFirstSym + '!';
      } else if (sectionName === 'Bridge' && verseFirstPc !== null && firstObj && firstObj.rootPc !== verseFirstPc) {
        score += 5;
        contextNote = 'Breaks away from the Verse root onto ' + chords[0] + ' to cure listener ear fatigue.';
      }

      scored.push({
        score: score,
        name: v.name,
        chords: chords,
        chordBeats: beats,
        romanSummary: romans.join(' – '),
        reason: contextNote || v.reason,
        theoryBody: v.reason + (contextNote ? (' ' + contextNote) : ''),
        suggestedGroove: role.defaultGroove,
        suggestedBassFeel: role.defaultBassFeel,
        melodyStyle: role.defaultMelodyStyle
      });
    }

    scored.sort(function (a, b) { return b.score - a.score; });
    return scored.slice(0, 3);
  }

  function analyzeSectionTransitions(sections, arrangement, tonicPc, modeKey) {
    var arr = Array.isArray(arrangement) ? arrangement : [];
    var items = [];
    var seenPairs = {};

    // Filter to populated sections in order
    var activeArr = [];
    for (var i = 0; i < arr.length; i++) {
      var nm = arr[i];
      if (sections && sections[nm] && sections[nm].chords && sections[nm].chords.length > 0) {
        activeArr.push(nm);
      }
    }

    for (var k = 0; k < activeArr.length - 1; k++) {
      var fromName = activeArr[k];
      var toName = activeArr[k + 1];
      if (fromName === toName) continue;
      var key = fromName + '->' + toName;
      if (seenPairs[key]) continue;
      seenPairs[key] = true;

      var fromSec = sections[fromName];
      var toSec = sections[toName];
      var fromLast = fromSec.chords[fromSec.chords.length - 1];
      var toFirst = toSec.chords[0];
      var fObj = parseChord(fromLast);
      var tObj = parseChord(toFirst);

      var quality = 'Smooth Shift';
      var badgeTone = 'cyan';
      var summary = fromLast + ' → ' + toFirst + ' moves smoothly across sections.';
      var suggestion = 'Pair contrasting grooves (e.g. Sparse Verse → 4-On-Floor Chorus) to maximize dynamics.';

      if (fromSec.chords.join(',') === toSec.chords.join(',')) {
        quality = 'Same Chords';
        badgeTone = 'coral';
        summary = fromName + ' and ' + toName + ' use the exact same chord loop (' + fromSec.chords.join('–') + ').';
        suggestion = 'Try clicking a Companion Suggestion on ' + toName + ' to give the new section harmonic lift.';
      } else if (fObj && tObj) {
        var intervalToTarget = mod12(fObj.rootPc - tObj.rootPc);
        if (intervalToTarget === 7) {
          quality = 'Authentic V → Target';
          badgeTone = 'emerald';
          summary = fromLast + ' creates a magnetic V→I dominant launch straight into ' + toFirst + '!';
          suggestion = 'A 1-beat drum fill or octave lift melody on ' + toName + ' makes this transition hit hard.';
        } else if (intervalToTarget === 5) {
          quality = 'Plagal IV → Target';
          badgeTone = 'gold';
          summary = fromLast + ' glides via warm plagal motion into ' + toFirst + '.';
          suggestion = 'Try holding the melody note or spicing ' + fromLast + ' with minor color for extra bittersweet lift.';
        } else if (fObj.rootPc === tObj.rootPc && fObj.baseQuality === tObj.baseQuality) {
          quality = 'Shared Pivot';
          badgeTone = 'violet';
          summary = 'Shared root (' + fromLast + ' → ' + toFirst + ') blurs the seam cleanly.';
          suggestion = 'Change bass feel or drum groove on ' + toName + ' so listeners immediately hear the new section!';
        }
      }

      items.push({
        pairLabel: fromName + ' → ' + toName,
        fromName: fromName,
        toName: toName,
        fromLast: fromLast,
        toFirst: toFirst,
        quality: quality,
        badgeTone: badgeTone,
        summary: summary,
        suggestion: suggestion
      });
    }

    var overallTip = items.length === 0
      ? 'Populate at least 2 adjacent sections (e.g. Verse + Chorus) to analyze section seams.'
      : 'Tip: Contrast grooves across sections (Acoustic Verse → Pumping Chorus → Half-Time Bridge) for studio dynamics.';

    return { items: items, overallTip: overallTip };
  }

  var SONG_BLUEPRINTS = [
    {
      id: 'pop-anthem',
      name: 'Chart Pop Anthem',
      description: 'Sparse acoustic Verse → rising Pre-Chorus → explosive 4-on-floor Chorus + half-time Bridge',
      bpmHint: 116,
      instrument: 'feltPiano',
      arrangement: ['Intro', 'Verse', 'Pre-Chorus', 'Chorus', 'Verse', 'Pre-Chorus', 'Chorus', 'Bridge', 'Chorus', 'Outro'],
      picks: {
        major: { 'Intro': 0, 'Verse': 0, 'Pre-Chorus': 0, 'Chorus': 0, 'Bridge': 1, 'Outro': 0 },
        minor: { 'Intro': 0, 'Verse': 0, 'Pre-Chorus': 0, 'Chorus': 0, 'Bridge': 1, 'Outro': 0 }
      },
      loops: {
        'Intro': { groove: 'acoustic', playStyle: 'arpUp', bassFeel: 'root', barsRepeat: 1, harmonyBoost: 'auto' },
        'Verse': { groove: 'acoustic', playStyle: 'strum', bassFeel: 'root', barsRepeat: 2, harmonyBoost: 'auto' },
        'Pre-Chorus': { groove: 'pop', playStyle: 'pulse8', bassFeel: 'walking', barsRepeat: 1, harmonyBoost: 'auto' },
        'Chorus': { groove: 'fourFloor', playStyle: 'strum', bassFeel: 'octave', barsRepeat: 2, harmonyBoost: 'on' },
        'Bridge': { groove: 'halfTime', playStyle: 'pad', bassFeel: 'fifth', barsRepeat: 1, harmonyBoost: 'on' },
        'Outro': { groove: 'acoustic', playStyle: 'arpDown', bassFeel: 'root', barsRepeat: 1, harmonyBoost: 'auto' }
      }
    },
    {
      id: 'indie-story',
      name: 'Indie Guitar Heartbreak',
      description: 'Warm add9 Verse → suspended Pre-Chorus → Beatles/Radiohead borrowed iv Chorus & outro sigh',
      bpmHint: 96,
      instrument: 'guitar',
      arrangement: ['Intro', 'Verse', 'Pre-Chorus', 'Chorus', 'Verse', 'Chorus', 'Bridge', 'Chorus', 'Outro'],
      picks: {
        major: { 'Intro': 1, 'Verse': 3, 'Pre-Chorus': 2, 'Chorus': 4, 'Bridge': 1, 'Outro': 0 },
        minor: { 'Intro': 3, 'Verse': 2, 'Pre-Chorus': 1, 'Chorus': 2, 'Bridge': 2, 'Outro': 0 }
      },
      loops: {
        'Intro': { groove: 'acoustic', playStyle: 'arpUp', bassFeel: 'root', barsRepeat: 1, harmonyBoost: 'auto' },
        'Verse': { groove: 'acoustic', playStyle: 'tresillo', bassFeel: 'fifth', barsRepeat: 2, harmonyBoost: 'auto' },
        'Pre-Chorus': { groove: 'pop', playStyle: 'strum', bassFeel: 'walking', barsRepeat: 1, harmonyBoost: 'auto' },
        'Chorus': { groove: 'pop', playStyle: 'strum', bassFeel: 'octave', barsRepeat: 2, harmonyBoost: 'on' },
        'Bridge': { groove: 'shuffle', playStyle: 'arpDown', bassFeel: 'root', barsRepeat: 1, harmonyBoost: 'auto' },
        'Outro': { groove: 'chordsOnly', playStyle: 'pad', bassFeel: 'root', barsRepeat: 1, harmonyBoost: 'auto' }
      }
    },
    {
      id: 'synth-dance',
      name: 'Neon Synthwave & Dance',
      description: 'Off-tonic Royal Road Chorus, driving 4-on-floor octave bass & shimmering plucked arpeggios',
      bpmHint: 122,
      instrument: 'synthPluck',
      arrangement: ['Intro', 'Verse', 'Pre-Chorus', 'Chorus', 'Verse', 'Pre-Chorus', 'Chorus', 'Bridge', 'Chorus', 'Outro'],
      picks: {
        major: { 'Intro': 3, 'Verse': 5, 'Pre-Chorus': 3, 'Chorus': 1, 'Bridge': 5, 'Outro': 1 },
        minor: { 'Intro': 1, 'Verse': 1, 'Pre-Chorus': 4, 'Chorus': 1, 'Bridge': 3, 'Outro': 1 }
      },
      loops: {
        'Intro': { groove: 'fourFloor', playStyle: 'pulse8', bassFeel: 'octave', barsRepeat: 1, harmonyBoost: 'auto' },
        'Verse': { groove: 'pop', playStyle: 'offbeat', bassFeel: 'root', barsRepeat: 2, harmonyBoost: 'auto' },
        'Pre-Chorus': { groove: 'fourFloor', playStyle: 'pulse8', bassFeel: 'walking', barsRepeat: 1, harmonyBoost: 'auto' },
        'Chorus': { groove: 'fourFloor', playStyle: 'tresillo', bassFeel: 'octave', barsRepeat: 2, harmonyBoost: 'on' },
        'Bridge': { groove: 'halfTime', playStyle: 'pad', bassFeel: 'root', barsRepeat: 1, harmonyBoost: 'auto' },
        'Outro': { groove: 'fourFloor', playStyle: 'arpUp', bassFeel: 'octave', barsRepeat: 1, harmonyBoost: 'on' }
      }
    },
    {
      id: 'neosoul-pocket',
      name: 'Neo-Soul & Rhodes Lo-Fi',
      description: 'Lush m7 & maj7 Rhodes voicings, laid-back Boom-Bap pocket & cascading circle-of-fifths Bridge',
      bpmHint: 86,
      instrument: 'rhodes',
      arrangement: ['Intro', 'Verse', 'Chorus', 'Verse', 'Chorus', 'Bridge', 'Chorus', 'Outro'],
      picks: {
        major: { 'Intro': 0, 'Verse': 4, 'Pre-Chorus': 2, 'Chorus': 2, 'Bridge': 2, 'Outro': 2 },
        minor: { 'Intro': 0, 'Verse': 4, 'Pre-Chorus': 2, 'Chorus': 4, 'Bridge': 0, 'Outro': 2 }
      },
      loops: {
        'Intro': { groove: 'boomBap', playStyle: 'pad', bassFeel: 'root', barsRepeat: 1, harmonyBoost: 'auto' },
        'Verse': { groove: 'boomBap', playStyle: 'offbeat', bassFeel: 'walking', barsRepeat: 2, harmonyBoost: 'auto' },
        'Pre-Chorus': { groove: 'boomBap', playStyle: 'strum', bassFeel: 'walking', barsRepeat: 1, harmonyBoost: 'auto' },
        'Chorus': { groove: 'halfTime', playStyle: 'strum', bassFeel: 'fifth', barsRepeat: 2, harmonyBoost: 'on' },
        'Bridge': { groove: 'bossa', playStyle: 'arpUp', bassFeel: 'walking', barsRepeat: 1, harmonyBoost: 'on' },
        'Outro': { groove: 'boomBap', playStyle: 'pad', bassFeel: 'root', barsRepeat: 1, harmonyBoost: 'auto' }
      }
    },
    {
      id: 'stadium-rock',
      name: 'Classic Rock & Mixolydian Arena',
      description: 'Grounded I–IV Verse into flat-VII driving stadium Chorus & secondary-dominant Bridge lift',
      bpmHint: 126,
      instrument: 'guitar',
      arrangement: ['Intro', 'Verse', 'Pre-Chorus', 'Chorus', 'Verse', 'Pre-Chorus', 'Chorus', 'Bridge', 'Chorus', 'Outro'],
      picks: {
        major: { 'Intro': 2, 'Verse': 2, 'Pre-Chorus': 1, 'Chorus': 3, 'Bridge': 3, 'Outro': 1 },
        minor: { 'Intro': 1, 'Verse': 0, 'Pre-Chorus': 0, 'Chorus': 0, 'Bridge': 4, 'Outro': 0 }
      },
      loops: {
        'Intro': { groove: 'pop', playStyle: 'pulse8', bassFeel: 'root', barsRepeat: 1, harmonyBoost: 'auto' },
        'Verse': { groove: 'pop', playStyle: 'strum', bassFeel: 'root', barsRepeat: 2, harmonyBoost: 'auto' },
        'Pre-Chorus': { groove: 'pop', playStyle: 'pulse8', bassFeel: 'fifth', barsRepeat: 1, harmonyBoost: 'auto' },
        'Chorus': { groove: 'fourFloor', playStyle: 'pulse8', bassFeel: 'octave', barsRepeat: 2, harmonyBoost: 'on' },
        'Bridge': { groove: 'halfTime', playStyle: 'strum', bassFeel: 'walking', barsRepeat: 1, harmonyBoost: 'on' },
        'Outro': { groove: 'pop', playStyle: 'strum', bassFeel: 'octave', barsRepeat: 1, harmonyBoost: 'on' }
      }
    },
    {
      id: 'classic-soul',
      name: '50s/60s Doo-Wop & Motown Soul',
      description: 'Timeless I–vi–IV–V shuffle Verse, uplifting Organ Chorus & dramatic III7 Bridge',
      bpmHint: 108,
      instrument: 'organ',
      arrangement: ['Intro', 'Verse', 'Chorus', 'Verse', 'Chorus', 'Bridge', 'Chorus', 'Outro'],
      picks: {
        major: { 'Intro': 0, 'Verse': 1, 'Pre-Chorus': 4, 'Chorus': 0, 'Bridge': 4, 'Outro': 3 },
        minor: { 'Intro': 2, 'Verse': 3, 'Pre-Chorus': 0, 'Chorus': 2, 'Bridge': 1, 'Outro': 3 }
      },
      loops: {
        'Intro': { groove: 'shuffle', playStyle: 'arpUp', bassFeel: 'walking', barsRepeat: 1, harmonyBoost: 'auto' },
        'Verse': { groove: 'shuffle', playStyle: 'strum', bassFeel: 'walking', barsRepeat: 2, harmonyBoost: 'auto' },
        'Pre-Chorus': { groove: 'shuffle', playStyle: 'pulse8', bassFeel: 'walking', barsRepeat: 1, harmonyBoost: 'auto' },
        'Chorus': { groove: 'shuffle', playStyle: 'strum', bassFeel: 'octave', barsRepeat: 2, harmonyBoost: 'on' },
        'Bridge': { groove: 'halfTime', playStyle: 'pad', bassFeel: 'fifth', barsRepeat: 1, harmonyBoost: 'on' },
        'Outro': { groove: 'shuffle', playStyle: 'pad', bassFeel: 'root', barsRepeat: 1, harmonyBoost: 'auto' }
      }
    }
  ];

  function generateFullSongBlueprint(blueprintId, tonicPc, modeKey, existingSections, keepSectionName) {
    var bp = SONG_BLUEPRINTS[0];
    for (var i = 0; i < SONG_BLUEPRINTS.length; i++) {
      if (SONG_BLUEPRINTS[i].id === blueprintId) {
        bp = SONG_BLUEPRINTS[i];
        break;
      }
    }
    var analysis = analyzeWheelForKey(tonicPc, modeKey);
    var preferFlats = analysis.preferFlats;
    var isMinor = modeKey === 'minor' || modeKey === 'dorian' || modeKey === 'phrygian';
    var poolMap = isMinor ? SECTION_VARIATIONS_MINOR : SECTION_VARIATIONS_MAJOR;
    var pickMap = isMinor ? bp.picks.minor : bp.picks.major;

    var sectionsOut = {};
    var sectionOrder = ['Intro', 'Verse', 'Pre-Chorus', 'Chorus', 'Bridge', 'Outro'];
    sectionOrder.forEach(function (secName) {
      if (keepSectionName === secName && existingSections && existingSections[secName] && existingSections[secName].chords && existingSections[secName].chords.length > 0) {
        var kept = existingSections[secName];
        var roleK = getSectionRoleInfo(secName);
        var lDefK = bp.loops[secName] || {};
        sectionsOut[secName] = {
          chords: kept.chords.slice(),
          chordBeats: Array.isArray(kept.chordBeats) && kept.chordBeats.length === kept.chords.length ? kept.chordBeats.slice() : kept.chords.map(function () { return 4; }),
          melodyNotes: Array.isArray(kept.melodyNotes) ? kept.melodyNotes.slice() : [],
          lyrics: kept.lyrics || '',
          groove: kept.groove || lDefK.groove || roleK.defaultGroove,
          playStyle: kept.playStyle || lDefK.playStyle || roleK.defaultPlayStyle,
          bassFeel: kept.bassFeel || lDefK.bassFeel || roleK.defaultBassFeel,
          barsRepeat: kept.barsRepeat || lDefK.barsRepeat || 1,
          harmonyBoost: kept.harmonyBoost || lDefK.harmonyBoost || 'auto',
          melodyStyle: roleK.defaultMelodyStyle,
          preserved: true
        };
        return;
      }

      var list = poolMap[secName] || poolMap.Verse;
      var pickIdx = (typeof pickMap[secName] === 'number' ? pickMap[secName] : 0) % list.length;
      var chosen = list[pickIdx];
      var chords = chosen.steps.map(function (st) {
        var pc = mod12(tonicPc + st[0]);
        var bassPc = typeof st[3] === 'number' ? mod12(tonicPc + st[3]) : undefined;
        return buildChordSymbol(pc, st[1], st[2], preferFlats, bassPc);
      });
      var chordBeats = Array.isArray(chosen.beats) ? chosen.beats.slice() : chords.map(function () { return 4; });
      var role = getSectionRoleInfo(secName);
      var lDef = bp.loops[secName] || {};
      sectionsOut[secName] = {
        chords: chords,
        chordBeats: chordBeats,
        melodyNotes: [],
        lyrics: '',
        groove: lDef.groove || role.defaultGroove,
        playStyle: lDef.playStyle || role.defaultPlayStyle,
        bassFeel: lDef.bassFeel || role.defaultBassFeel,
        barsRepeat: lDef.barsRepeat || 1,
        harmonyBoost: lDef.harmonyBoost || 'auto',
        melodyStyle: role.defaultMelodyStyle,
        preserved: false
      };
    });

    return {
      id: bp.id,
      name: bp.name,
      description: bp.description,
      bpmHint: bp.bpmHint,
      instrument: bp.instrument,
      arrangement: bp.arrangement.slice(),
      sections: sectionsOut
    };
  }

  function analyzeSongEnergyArc(sections, arrangement, tonicPc, modeKey) {
    var arr = Array.isArray(arrangement) ? arrangement : [];
    var grooveBoost = { off: 4, chordsOnly: 8, click: 10, ballad: 18, bossa: 24, acoustic: 26, countryTrain: 28, lofi: 28, shuffle: 30, motown: 32, boomBap: 32, reggaeton: 34, halfTime: 34, afrobeats: 36, discoFunk: 38, indie: 38, synthwave: 40, pop: 42, trap: 44, house: 48, fourFloor: 50, dnb: 54, custom: 38 };
    var styleBoost = { pad: 6, block: 10, strum: 16, arp: 18, arpUp: 20, arpDown: 18, offbeat: 22, tresillo: 24, pulse8: 28 };
    var out = [];

    for (var i = 0; i < arr.length; i++) {
      var secName = arr[i];
      var sec = sections && sections[secName] ? sections[secName] : null;
      var chords = (sec && Array.isArray(sec.chords)) ? sec.chords : [];
      var empty = chords.length === 0;
      if (empty) {
        out.push({
          arrIndex: i,
          sectionName: secName,
          empty: true,
          energy: 14,
          tension: 12,
          groove: (sec && sec.groove) || 'pop',
          playStyle: (sec && sec.playStyle) || 'strum',
          barsRepeat: (sec && sec.barsRepeat) || 1,
          chordCount: 0
        });
        continue;
      }

      var chordObjs = chords.map(function (sym) { return parseChord(sym); }).filter(Boolean);
      var vis = analyzeProgressionVisuals(chordObjs, tonicPc, modeKey, true, sec.chordBeats);
      var avgTension = vis.length
        ? Math.round(vis.reduce(function (sum, it) { return sum + (it.tension || 40); }, 0) / vis.length)
        : 35;

      var gScore = grooveBoost[sec.groove || 'pop'] || 30;
      var pScore = styleBoost[sec.playStyle || 'strum'] || 14;
      var noteDensity = Math.min(14, (sec.melodyNotes ? sec.melodyNotes.length : 0) * 0.8);
      var highNoteBonus = 0;
      if (sec.melodyNotes && sec.melodyNotes.length) {
        var maxM = sec.melodyNotes.reduce(function (mx, n) { return Math.max(mx, n.midi || 60); }, 60);
        if (maxM >= 72) highNoteBonus = 8;
        else if (maxM >= 68) highNoteBonus = 4;
      }
      var bassScore = sec.bassFeel === 'octave' ? 9 : (sec.bassFeel === 'walking' ? 6 : 3);
      var harmBonus = sec.harmonyBoost === 'on' ? 8 : (sec.harmonyBoost === 'off' ? 0 : 3);
      var energy = Math.max(15, Math.min(98, Math.round(gScore + pScore + noteDensity + highNoteBonus + bassScore + harmBonus + avgTension * 0.16 - 14)));

      out.push({
        arrIndex: i,
        sectionName: secName,
        empty: false,
        energy: energy,
        tension: avgTension,
        groove: sec.groove || 'pop',
        playStyle: sec.playStyle || 'strum',
        barsRepeat: Math.max(1, Math.min(4, Number(sec.barsRepeat) || 1)),
        chordCount: chords.length
      });
    }
    return out;
  }

  NS.Theory = {
    NOTE_NAMES_SHARP: NOTE_NAMES_SHARP,
    NOTE_NAMES_FLAT: NOTE_NAMES_FLAT,
    WHEEL_SLOTS: WHEEL_SLOTS,
    MODES: MODES,
    PROGRESSION_RECIPES: PROGRESSION_RECIPES,
    SONG_BLUEPRINTS: SONG_BLUEPRINTS,
    mod12: mod12,
    parseNoteName: parseNoteName,
    getNoteName: getNoteName,
    getWheelIndexForPc: getWheelIndexForPc,
    shouldPreferFlats: shouldPreferFlats,
    parseChord: parseChord,
    buildChordSymbol: buildChordSymbol,
    transposeChordSymbol: transposeChordSymbol,
    getScalePcs: getScalePcs,
    getRomanForChord: getRomanForChord,
    analyzeWheelForKey: analyzeWheelForKey,
    applyExtension: applyExtension,
    getVoicingMidi: getVoicingMidi,
    detectKeyFromChords: detectKeyFromChords,
    findWedgeForChord: findWedgeForChord,
    getGuitarDiagram: getGuitarDiagram,
    getCapoRecommendations: getCapoRecommendations,
    getReharmonizeOptions: getReharmonizeOptions,
    suggestContrastingSection: suggestContrastingSection,
    suggestSectionVariation: suggestSectionVariation,
    getSectionRoleInfo: getSectionRoleInfo,
    getKeyAffectProfile: getKeyAffectProfile,
    getKeyTheoryTooltip: getKeyTheoryTooltip,
    getModeTheoryTooltip: getModeTheoryTooltip,
    getWedgeTheoryTooltip: getWedgeTheoryTooltip,
    getBezelTheoryTooltip: getBezelTheoryTooltip,
    getNoteTheoryTooltip: getNoteTheoryTooltip,
    getChordCardTooltip: getChordCardTooltip,
    getSectionPairSuggestions: getSectionPairSuggestions,
    analyzeSectionTransitions: analyzeSectionTransitions,
    analyzeSongEnergyArc: analyzeSongEnergyArc,
    generateFullSongBlueprint: generateFullSongBlueprint,
    getDiatonicHarmonyMidi: getDiatonicHarmonyMidi,
    getSmartNextChords: getSmartNextChords,
    getProgressionUpgrades: getProgressionUpgrades,
    getHitmakerCoach: getHitmakerCoach,
    analyzeHookDna: analyzeHookDna,
    realizeRecipe: realizeRecipe,
    transposeSectionData: transposeSectionData,
    getChordStepLayout: getChordStepLayout,
    findChordIndexAtEighth: findChordIndexAtEighth,
    getGuitarVoicings: getGuitarVoicings,
    parseProgressionInput: parseProgressionInput,
    getModulationOptions: getModulationOptions,
    getKeyScaleSummary: getKeyScaleSummary,
    analyzeProgressionVisuals: analyzeProgressionVisuals,
    getFullFretboardMap: getFullFretboardMap,
    buildNeckArpeggioSequence: buildNeckArpeggioSequence,
    buildNeckHookSequence: buildNeckHookSequence
  };
})(window);
