(function (global) {
  'use strict';

  var NS = (global.OrbitalFifths = global.OrbitalFifths || {});

  var ctx = null;
  var masterGain = null;
  var compressor = null;
  var dryGain = null;
  var wetGain = null;
  var reverbNode = null;
  var wetSendBass = null;
  var wetSendChord = null;
  var wetSendPad = null;
  var wetSendLead = null;
  var wetSendClap = null;
  var analyser = null;
  var noiseBuffer = null;

  var freqData = null;
  var timeData = null;

  var activeSingleChordVoices = [];
  var activeLoopVoices = [];
  var activeLeadVoices = [];
  var leadVoicesMap = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  var noiseCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  var clipCurveCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  var openHatStateMap = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  var micReqToken = 0;
  var audioStateListeners = [];
  var lastUnlockBlocked = false;
  var singleChordReqId = 0;
  var loopStartReqId = 0;
  var iosUnlockAudioEl = null;
  var silentBufferPrimed = false;
  var SILENT_WAV_DATA_URI = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

  var transport = {
    isPlaying: false,
    bpm: 100,
    timerId: null,
    nextStepTime: 0,
    currentStep: 0,
    queueFill: false,
    planGetter: null,
    onStepCallback: null,
    onStopCallback: null,
    uiTimers: []
  };

  var settings = {
    instrument: 'feltPiano',
    playStyle: 'strum',
    groove: 'pop',
    drumKit: 'studio',
    swing: null,
    fillFrequency: 'transitions',
    beatPattern: null,
    bassFeel: 'root',
    leadTimbre: 'vocalLead',
    muteChords: false,
    muteBass: false,
    muteMelody: false,
    muteDrums: false,
    reverbMix: 0.28,
    volume: 0.85
  };

  var GROOVE_PRESETS = {
    pop: {
      kit: 'studio', swing: 0,
      pattern: ['2000001020100000', '0000200000002000', '2010201020102010', '0000000000000000']
    },
    fourFloor: {
      kit: 'studio', swing: 0,
      pattern: ['2000100010001000', '0000200000002000', '1020102010201030', '0000000000000000']
    },
    acoustic: {
      kit: 'brush', swing: 0,
      pattern: ['1000000010100000', '0000000000000000', '1010101010101010', '0000200000002000']
    },
    halfTime: {
      kit: 'studio', swing: 0,
      pattern: ['2000000000100000', '0000000020000000', '2010201020102010', '0000000000000000']
    },
    boomBap: {
      kit: 'vintage', swing: 32,
      pattern: ['2000000100100000', '0000200000002000', '2010201020102010', '0000000000000000']
    },
    lofi: {
      kit: 'vintage', swing: 28,
      pattern: ['2000000100100000', '0000000000000000', '1010101010101011', '0000200000002000']
    },
    indie: {
      kit: 'studio', swing: 0,
      pattern: ['2000000020000010', '0000200000002000', '2020202020202020', '0000000000000000']
    },
    ballad: {
      kit: 'brush', swing: 0,
      pattern: ['1000000000100000', '0000000000000000', '1000100010001000', '0000000020000000']
    },
    shuffle: {
      kit: 'vintage', swing: 50,
      pattern: ['2000000020010000', '0000200000002000', '2001200120012001', '0000000000000000']
    },
    bossa: {
      kit: 'brush', swing: 0,
      pattern: ['2001000010010000', '0000000000000000', '1010101010101010', '2002002000200200']
    },
    trap: {
      kit: 'tr808', swing: 0, kickType: 'kick808',
      pattern: ['2000000000100200', '0000000030000000', '2011211120112030', '0000000000000000']
    },
    reggaeton: {
      kit: 'tr808', swing: 0, kickType: 'kick808',
      pattern: ['2000200020002000', '0002001000020010', '1010101010101010', '0000003000000030']
    },
    afrobeats: {
      kit: 'studio', swing: 18,
      pattern: ['2000001000100000', '0000000000000000', '1010201010102010', '2003002000302000']
    },
    discoFunk: {
      kit: 'studio', swing: 0,
      pattern: ['2000100010001000', '0000200100002001', '1030103010301030', '0101010101010101']
    },
    house: {
      kit: 'tr808', swing: 12,
      pattern: ['2000200020002000', '0000300000003000', '1030103010301030', '0010001000100010']
    },
    dnb: {
      kit: 'studio', swing: 0,
      pattern: ['2000000000100000', '0000200101002000', '2111211121112130', '0000000000000000']
    },
    motown: {
      kit: 'vintage', swing: 18,
      pattern: ['2000000020100000', '0000200000002000', '1010101010101010', '0101210101012101']
    },
    countryTrain: {
      kit: 'brush', swing: 0,
      pattern: ['2000000010000000', '0010201000102010', '1010101010101010', '0000200000002000']
    },
    synthwave: {
      kit: 'tr808', swing: 0, kickType: 'kick808',
      pattern: ['2000000020000000', '0000300000003000', '2121212121212130', '0000000000000000']
    },
    click: {
      kit: 'studio', swing: 0, isMetronome: true,
      pattern: ['0000000000000000', '0000000000000000', '0000000000000000', '0000000000000000']
    },
    chordsOnly: {
      kit: 'studio', swing: 0, silent: true,
      pattern: ['0000000000000000', '0000000000000000', '0000000000000000', '0000000000000000']
    },
    off: {
      kit: 'studio', swing: 0, silent: true,
      pattern: ['0000000000000000', '0000000000000000', '0000000000000000', '0000000000000000']
    }
  };

  function decodeBeatPattern(input) {
    var blank = [];
    for (var l = 0; l < 4; l++) {
      var row = [];
      for (var s = 0; s < 16; s++) row.push(0);
      blank.push(row);
    }
    if (!input) return blank;
    if (typeof input === 'string') {
      var lanes = input.split('/');
      for (var i = 0; i < 4 && i < lanes.length; i++) {
        var str = lanes[i] || '';
        for (var j = 0; j < 16 && j < str.length; j++) {
          var v = parseInt(str.charAt(j), 10);
          blank[i][j] = (v >= 0 && v <= 3) ? v : 0;
        }
      }
      return blank;
    }
    if (Array.isArray(input)) {
      for (var li = 0; li < 4 && li < input.length; li++) {
        var laneVal = input[li];
        if (typeof laneVal === 'string') {
          for (var sj = 0; sj < 16 && sj < laneVal.length; sj++) {
            var sv = parseInt(laneVal.charAt(sj), 10);
            blank[li][sj] = (sv >= 0 && sv <= 3) ? sv : 0;
          }
        } else if (Array.isArray(laneVal)) {
          for (var si = 0; si < 16 && si < laneVal.length; si++) {
            var val = Number(laneVal[si]);
            blank[li][si] = Number.isFinite(val) ? Math.max(0, Math.min(3, Math.round(val))) : 0;
          }
        }
      }
    }
    return blank;
  }

  function hasBeatHits(input) {
    var grid = decodeBeatPattern(input);
    for (var l = 0; l < 4; l++) {
      for (var s = 0; s < 16; s++) {
        if (grid[l][s] > 0) return true;
      }
    }
    return false;
  }

  function encodeBeatPattern(gridOrStr) {
    var grid = decodeBeatPattern(gridOrStr);
    return grid.map(function (row) {
      return row.map(function (c) { return String(Math.max(0, Math.min(3, c | 0))); }).join('');
    }).join('/');
  }

  function getGroovePreset(groove) {
    var preset = GROOVE_PRESETS[groove] || GROOVE_PRESETS.pop;
    if (!preset._grid) preset._grid = decodeBeatPattern(preset.pattern);
    return {
      kit: preset.kit || 'studio',
      swing: preset.swing || 0,
      kickType: preset.kickType || 'kick',
      isMetronome: Boolean(preset.isMetronome),
      silent: Boolean(preset.silent),
      grid: preset._grid.map(function (r) { return r.slice(); })
    };
  }

  Object.keys(GROOVE_PRESETS).forEach(function (gk) {
    GROOVE_PRESETS[gk]._grid = decodeBeatPattern(GROOVE_PRESETS[gk].pattern);
  });

  var cachedCustomPatKey = null;
  var cachedCustomPatGrid = null;
  function getCachedBeatGrid(input) {
    if (typeof input === 'string') {
      if (input === cachedCustomPatKey && cachedCustomPatGrid) {
        return cachedCustomPatGrid;
      }
      cachedCustomPatKey = input;
      cachedCustomPatGrid = decodeBeatPattern(input);
      return cachedCustomPatGrid;
    }
    return decodeBeatPattern(input);
  }

  function getDefaultSwingForGroove(groove) {
    var p = GROOVE_PRESETS[groove];
    return p && typeof p.swing === 'number' ? p.swing : 0;
  }

  function createSoftClipCurve(audioCtx) {
    if (clipCurveCache && clipCurveCache.has(audioCtx)) {
      return clipCurveCache.get(audioCtx);
    }
    var n = 2048;
    var curve = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var x = (i / (n - 1)) * 2 - 1;
      var absX = Math.abs(x);
      if (absX <= 0.85) {
        curve[i] = x;
      } else {
        var sign = x < 0 ? -1 : 1;
        var excess = (absX - 0.85) / 0.15;
        curve[i] = sign * (0.85 + 0.13 * Math.tanh(excess * 1.4));
      }
    }
    if (clipCurveCache) clipCurveCache.set(audioCtx, curve);
    return curve;
  }

  var micState = {
    active: false,
    stream: null,
    source: null,
    analyser: null,
    timerId: null,
    buf: null,
    lastMidi: null,
    stableCount: 0,
    onPitch: null
  };

  var tapTimestamps = [];

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function createNoiseBuffer(audioCtx) {
    if (noiseCache && noiseCache.has(audioCtx)) {
      return noiseCache.get(audioCtx);
    }
    var length = Math.floor(audioCtx.sampleRate * 1.0);
    var buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    var data = buffer.getChannelData(0);
    var seed = 0x13579bdf;
    for (var i = 0; i < length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 2147483648) - 1;
    }
    if (noiseCache) noiseCache.set(audioCtx, buffer);
    return buffer;
  }

  function setIosAudioSession(sessionType) {
    try {
      if (navigator && navigator.audioSession) {
        navigator.audioSession.type = sessionType;
      }
    } catch (e) {}
  }

  function isAppleTouchDevice() {
    try {
      var ua = (navigator && navigator.userAgent) ? navigator.userAgent : '';
      return /iPhone|iPad|iPod/i.test(ua) || (navigator && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    } catch (e) {
      return false;
    }
  }

  function primeSilentHtmlAudio() {
    if (!isAppleTouchDevice()) return;
    if (navigator && navigator.audioSession) return;
    try {
      if (!iosUnlockAudioEl && typeof document !== 'undefined' && document.createElement) {
        iosUnlockAudioEl = document.createElement('audio');
        iosUnlockAudioEl.setAttribute('playsinline', '');
        iosUnlockAudioEl.setAttribute('webkit-playsinline', '');
        iosUnlockAudioEl.loop = true;
        iosUnlockAudioEl.preload = 'auto';
        iosUnlockAudioEl.src = SILENT_WAV_DATA_URI;
      }
      if (iosUnlockAudioEl && iosUnlockAudioEl.paused) {
        var p = iosUnlockAudioEl.play();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      }
    } catch (e) {}
  }

  function getAudioState() {
    if (!ctx) return lastUnlockBlocked ? 'blocked' : 'uninitialized';
    if (ctx.state === 'running') return 'running';
    if (lastUnlockBlocked) return 'blocked';
    return ctx.state || 'suspended';
  }

  function notifyAudioState() {
    var st = getAudioState();
    for (var i = 0; i < audioStateListeners.length; i++) {
      try {
        audioStateListeners[i](st);
      } catch (e) {}
    }
  }

  function onAudioStateChange(fn) {
    if (typeof fn === 'function' && audioStateListeners.indexOf(fn) === -1) {
      audioStateListeners.push(fn);
    }
  }

  function primeSilentBuffer(audioCtx) {
    if (!audioCtx || silentBufferPrimed) return;
    try {
      var b = audioCtx.createBuffer(1, 1, audioCtx.sampleRate || 44100);
      var src = audioCtx.createBufferSource();
      src.buffer = b;
      src.connect(audioCtx.destination);
      src.start(0);
      silentBufferPrimed = true;
    } catch (e) {}
  }

  function unlockAudio() {
    primeSilentHtmlAudio();
    var audioCtx = ensureContext();
    if (!audioCtx) return Promise.resolve(false);
    primeSilentBuffer(audioCtx);
    if (audioCtx.state === 'running') {
      lastUnlockBlocked = false;
      notifyAudioState();
      return Promise.resolve(true);
    }
    return audioCtx.resume().then(function () {
      lastUnlockBlocked = audioCtx.state !== 'running';
      primeSilentBuffer(audioCtx);
      notifyAudioState();
      return audioCtx.state === 'running';
    }).catch(function () {
      lastUnlockBlocked = true;
      notifyAudioState();
      return false;
    });
  }

  function bindGlobalUnlock() {
    if (!global || !global.addEventListener) return;
    var handleGesture = function () {
      primeSilentHtmlAudio();
      if (!ctx) {
        ensureContext();
        return;
      }
      setIosAudioSession(micState.active ? 'play-and-record' : 'playback');
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
        ctx.resume().then(function () {
          lastUnlockBlocked = false;
          primeSilentBuffer(ctx);
          notifyAudioState();
        }).catch(function () {});
      } else if (ctx.state === 'running' && lastUnlockBlocked) {
        lastUnlockBlocked = false;
        notifyAudioState();
      }
    };
    ['pointerdown', 'touchstart', 'pointerup', 'touchend', 'click', 'keydown'].forEach(function (evtName) {
      global.addEventListener(evtName, handleGesture, { capture: true, passive: true });
    });
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden && ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted') && transport.isPlaying) {
          setIosAudioSession(micState.active ? 'play-and-record' : 'playback');
          ctx.resume().then(function () {
            lastUnlockBlocked = false;
            notifyAudioState();
          }).catch(function () {});
        }
      });
    }
  }
  bindGlobalUnlock();

  function createReverbIR(audioCtx, durationSec, decayRate) {
    durationSec = durationSec || 1.15;
    decayRate = decayRate || 2.6;
    var length = Math.floor(audioCtx.sampleRate * durationSec);
    var impulse = audioCtx.createBuffer(2, length, audioCtx.sampleRate);
    var useFastEnv = Math.abs(decayRate - 2.6) < 0.01;
    var invLen = 1 / Math.max(1, length);
    var seed = 0x2468ace1;
    for (var ch = 0; ch < 2; ch++) {
      var channelData = impulse.getChannelData(ch);
      for (var i = 0; i < length; i++) {
        var u = 1 - i * invLen;
        var env = useFastEnv ? (u * u * (0.35 + 0.65 * u)) : Math.pow(u, decayRate);
        seed = (seed * 1664525 + 1013904223) >>> 0;
        var rand = (seed / 2147483648) - 1;
        var attack = i < 400 ? i * 0.0025 : 1;
        channelData[i] = rand * env * attack * 0.55;
      }
    }
    return impulse;
  }

  function ensureContext() {
    if (ctx && ctx.state === 'closed') {
      ctx = null;
      wetSendBass = wetSendChord = wetSendPad = wetSendLead = wetSendClap = null;
      activeSingleChordVoices.length = 0;
      activeLoopVoices.length = 0;
      activeLeadVoices.length = 0;
      silentBufferPrimed = false;
      if (micState.active) stopMicPitch();
    }
    if (!ctx) {
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx({ latencyHint: 'interactive' });
      } catch (eCtx) {
        ctx = new AudioCtx();
      }
      if (ctx.addEventListener) {
        ctx.addEventListener('statechange', function () {
          if (ctx && ctx.state === 'running') {
            lastUnlockBlocked = false;
          }
          notifyAudioState();
        });
      }

      dryGain = ctx.createGain();
      wetGain = ctx.createGain();
      var reverbHp = ctx.createBiquadFilter();
      reverbHp.type = 'highpass';
      reverbHp.frequency.value = 190;
      reverbHp.Q.value = 0.707;
      reverbNode = ctx.createConvolver();
      reverbNode.buffer = createReverbIR(ctx, 1.15, 2.6);

      wetSendBass = ctx.createGain(); wetSendBass.gain.value = 0.10; wetSendBass.connect(reverbHp);
      wetSendChord = ctx.createGain(); wetSendChord.gain.value = 0.52; wetSendChord.connect(reverbHp);
      wetSendPad = ctx.createGain(); wetSendPad.gain.value = 0.65; wetSendPad.connect(reverbHp);
      wetSendLead = ctx.createGain(); wetSendLead.gain.value = 0.65; wetSendLead.connect(reverbHp);
      wetSendClap = ctx.createGain(); wetSendClap.gain.value = 0.18; wetSendClap.connect(reverbHp);

      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -13;
      compressor.knee.value = 12;
      compressor.ratio.value = 4.2;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.16;

      var preClipGain = ctx.createGain();
      preClipGain.gain.value = 0.82;

      var softClipper = ctx.createWaveShaper();
      softClipper.curve = createSoftClipCurve(ctx);
      softClipper.oversample = 'none';

      masterGain = ctx.createGain();
      masterGain.gain.value = settings.volume;

      analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.82;

      freqData = new Uint8Array(analyser.frequencyBinCount);
      timeData = new Uint8Array(analyser.fftSize);

      dryGain.gain.value = 1 - settings.reverbMix * 0.45;
      wetGain.gain.value = settings.reverbMix;

      dryGain.connect(compressor);
      reverbNode._sendHp = reverbHp;
      reverbHp.connect(reverbNode);
      reverbNode.connect(wetGain);
      wetGain.connect(compressor);
      compressor.connect(preClipGain);
      preClipGain.connect(softClipper);
      softClipper.connect(masterGain);
      masterGain.connect(analyser);
      analyser.connect(ctx.destination);

      noiseBuffer = createNoiseBuffer(ctx);
    }

    setIosAudioSession(micState.active ? 'play-and-record' : 'playback');
    primeSilentHtmlAudio();
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
      ctx.resume().then(function () {
        lastUnlockBlocked = false;
        primeSilentBuffer(ctx);
        notifyAudioState();
      }).catch(function () {
        lastUnlockBlocked = true;
        notifyAudioState();
      });
    } else if (ctx.state === 'running') {
      lastUnlockBlocked = false;
      primeSilentBuffer(ctx);
    }
    return ctx;
  }

  function getRoutingNodes(targetCtx, customDest) {
    if (!customDest && targetCtx === ctx) {
      return {
        dry: dryGain,
        wet: (reverbNode && reverbNode._sendHp) ? reverbNode._sendHp : reverbNode,
        wetBass: wetSendBass,
        wetChord: wetSendChord,
        wetPad: wetSendPad,
        wetLead: wetSendLead,
        wetClap: wetSendClap,
        noise: noiseBuffer
      };
    }
    if (customDest && typeof customDest === 'object' && customDest.dry) {
      return {
        dry: customDest.dry,
        wet: customDest.wet || null,
        noise: createNoiseBuffer(targetCtx)
      };
    }
    return {
      dry: customDest || (targetCtx ? targetCtx.destination : null),
      wet: customDest || null,
      noise: createNoiseBuffer(targetCtx)
    };
  }

  function pruneExpiredVoices(list, now) {
    if (!list || list.length === 0) return;
    for (var i = list.length - 1; i >= 0; i--) {
      if (list[i].endTime && list[i].endTime <= now) {
        list.splice(i, 1);
      }
    }
  }

  function fadeOutVoiceList(list, now) {
    if (!ctx || !list || list.length === 0) return;
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      if (!v || (v.endTime && v.endTime <= now)) continue;
      if (v.chokedAt && v.chokedAt <= now + 0.03) continue;
      try {
        var rawCur = Number(v.gain.gain.value) || 0.0001;
        if (v.startTime && v.startTime > now) {
          v.gain.gain.cancelScheduledValues(now);
          v.gain.gain.setValueAtTime(0.0001, now);
          for (var j = 0; j < v.stops.length; j++) {
            v.stops[j].stop(v.startTime);
          }
        } else {
          if (typeof v.gain.gain.cancelAndHoldAtTime === 'function') {
            v.gain.gain.cancelAndHoldAtTime(now);
          } else {
            var safeCur = Math.max(0.0001, Math.min(0.35, rawCur));
            v.gain.gain.cancelScheduledValues(now);
            v.gain.gain.setValueAtTime(safeCur, now);
          }
          v.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
          for (var k = 0; k < v.stops.length; k++) {
            v.stops[k].stop(now + 0.08);
          }
        }
      } catch (e) {
        // Ignore already stopped oscillators
      }
    }
    list.length = 0;
  }

  function releaseActiveSingleVoices(now) {
    fadeOutVoiceList(activeSingleChordVoices, now);
    fadeOutVoiceList(activeLoopVoices, now);
    fadeOutVoiceList(activeLeadVoices, now);
  }

  function enforceVoicePolyphonyCap(list, maxVoices, now) {
    if (!ctx || !list || list.length < maxVoices) return;
    var excess = (list.length - maxVoices) + 1;
    for (var i = 0; i < excess && list.length > 0; i++) {
      var v = list.shift();
      if (!v || (v.endTime && v.endTime <= now)) continue;
      if (v.chokedAt && v.chokedAt <= now + 0.025) continue;
      try {
        if (v.startTime && v.startTime > now) {
          v.gain.gain.cancelScheduledValues(now);
          v.gain.gain.setValueAtTime(0.0001, now);
          for (var j = 0; j < v.stops.length; j++) {
            v.stops[j].stop(v.startTime);
          }
        } else {
          if (typeof v.gain.gain.cancelAndHoldAtTime === 'function') {
            v.gain.gain.cancelAndHoldAtTime(now);
          } else {
            var safeCur = Math.max(0.0001, Math.min(0.30, Number(v.gain.gain.value) || 0.05));
            v.gain.gain.cancelScheduledValues(now);
            v.gain.gain.setValueAtTime(safeCur, now);
          }
          v.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
          for (var k = 0; k < v.stops.length; k++) {
            v.stops[k].stop(now + 0.032);
          }
        }
      } catch (e) {}
    }
  }

  function disconnectOnEnded(srcNode, outNode, extraNode) {
    if (!srcNode || !outNode) return;
    srcNode.onended = function () {
      try { outNode.disconnect(); } catch (e) {}
      if (extraNode) {
        try { extraNode.disconnect(); } catch (e2) {}
      }
    };
  }

  function attachVoiceDisconnect(stops, voiceGain, sendGain) {
    if (!stops || !stops.length || !voiceGain) return;
    stops[0].onended = function () {
      try { voiceGain.disconnect(); } catch (e) {}
      if (sendGain) {
        try { sendGain.disconnect(); } catch (e2) {}
      }
    };
  }

  function scheduleSingleNoteVoice(audioCtx, nodes, midi, startTime, duration, instrument, vel, trackVoiceList, isPad) {
    if (!audioCtx || !Number.isFinite(midi) || !Number.isFinite(startTime)) return;
    duration = Math.max(0.04, Number(duration) || 0.25);
    var freq = midiToFreq(midi);
    if (!Number.isFinite(freq) || freq <= 0) return;
    var voiceGain = audioCtx.createGain();
    voiceGain.gain.value = 0.0001;
    var stops = [];
    var sendGain = null;

    voiceGain.connect(nodes.dry);
    var safeVel = Math.max(0.05, Math.min(1.0, vel || 0.7));
    var effectiveInst = isPad ? 'synthPad' : instrument;
    var maxFreq = Math.max(4000, (audioCtx.sampleRate || 44100) * 0.44);
    var useLushWet = isPad || effectiveInst === 'chamberChoir' || effectiveInst === 'concertHarp';
    if (nodes.wet && nodes.wet !== nodes.dry) {
      var sharedWet = midi < 52 ? nodes.wetBass : (useLushWet ? nodes.wetPad : nodes.wetChord);
      if (sharedWet) {
        voiceGain.connect(sharedWet);
      } else {
        sendGain = audioCtx.createGain();
        sendGain.gain.value = midi < 52 ? 0.10 : (useLushWet ? 0.65 : 0.52);
        voiceGain.connect(sendGain);
        sendGain.connect(nodes.wet);
      }
    }

    if (effectiveInst === 'grandPiano') {
      var gLp = audioCtx.createBiquadFilter();
      gLp.type = 'lowpass';
      gLp.frequency.setValueAtTime(Math.min(maxFreq, Math.max(900, Math.min(6200, freq * 9.5 * safeVel))), startTime);
      gLp.frequency.exponentialRampToValueAtTime(Math.min(maxFreq, 900), startTime + Math.min(duration + 0.25, 1.4));
      gLp.Q.value = 0.85;
      var gp1 = audioCtx.createOscillator();
      var gp2 = audioCtx.createOscillator();
      var gp3 = audioCtx.createOscillator();
      gp1.type = 'sine'; gp1.frequency.setValueAtTime(freq, startTime);
      gp2.type = 'triangle'; gp2.frequency.setValueAtTime(freq, startTime); gp2.detune.setValueAtTime(1.5, startTime);
      gp3.type = 'sawtooth'; gp3.frequency.setValueAtTime(Math.min(maxFreq, freq * 2.001), startTime);
      var gg1 = audioCtx.createGain(); gg1.gain.value = 0.56;
      var gg2 = audioCtx.createGain(); gg2.gain.value = 0.34;
      var gg3 = audioCtx.createGain(); gg3.gain.value = 0.08;
      gp1.connect(gg1); gg1.connect(gLp);
      gp2.connect(gg2); gg2.connect(gLp);
      gp3.connect(gg3); gg3.connect(gLp);
      var gpClk = null;
      if (nodes.noise) {
        gpClk = audioCtx.createBufferSource();
        gpClk.buffer = nodes.noise;
        var gpBp = audioCtx.createBiquadFilter();
        gpBp.type = 'bandpass'; gpBp.frequency.setValueAtTime(2800, startTime); gpBp.Q.value = 1.8;
        var gpCg = audioCtx.createGain();
        gpCg.gain.setValueAtTime(0.055 * safeVel, startTime);
        gpCg.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.014);
        gpClk.connect(gpBp); gpBp.connect(gpCg); gpCg.connect(voiceGain);
        disconnectOnEnded(gpClk, gpCg);
        gpClk.start(startTime); gpClk.stop(startTime + 0.02);
      }
      gLp.connect(voiceGain);
      voiceGain.gain.setValueAtTime(0.0001, startTime);
      voiceGain.gain.linearRampToValueAtTime(0.21 * safeVel, startTime + 0.006);
      voiceGain.gain.exponentialRampToValueAtTime(0.07 * safeVel, startTime + Math.min(duration * 0.85, 0.9));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.38);
      gp1.start(startTime); gp2.start(startTime); gp3.start(startTime);
      gp1.stop(startTime + duration + 0.42); gp2.stop(startTime + duration + 0.42); gp3.stop(startTime + duration + 0.42);
      stops.push(gp1, gp2, gp3);
      if (gpClk) stops.push(gpClk);
    } else if (effectiveInst === 'uprightPiano') {
      var uLp = audioCtx.createBiquadFilter();
      uLp.type = 'lowpass';
      uLp.frequency.setValueAtTime(Math.min(maxFreq, Math.max(900, Math.min(4200, freq * 6.8 * safeVel))), startTime);
      uLp.frequency.exponentialRampToValueAtTime(760, startTime + Math.min(duration + 0.22, 1.15));
      uLp.Q.value = 1.05;
      var up1 = audioCtx.createOscillator();
      var up2 = audioCtx.createOscillator();
      var up3 = audioCtx.createOscillator();
      up1.type = 'sine'; up1.frequency.setValueAtTime(freq, startTime);
      up2.type = 'triangle'; up2.frequency.setValueAtTime(freq, startTime); up2.detune.setValueAtTime(3.6, startTime);
      up3.type = 'sine'; up3.frequency.setValueAtTime(Math.min(maxFreq, freq * 3.003), startTime);
      var ug1 = audioCtx.createGain(); ug1.gain.value = 0.56;
      var ug2 = audioCtx.createGain(); ug2.gain.value = 0.34;
      var ug3 = audioCtx.createGain(); ug3.gain.value = 0.12;
      up1.connect(ug1); ug1.connect(uLp);
      up2.connect(ug2); ug2.connect(uLp);
      up3.connect(ug3); ug3.connect(uLp);
      var upClk = null;
      if (nodes.noise) {
        upClk = audioCtx.createBufferSource();
        upClk.buffer = nodes.noise;
        var upBp = audioCtx.createBiquadFilter();
        upBp.type = 'bandpass'; upBp.frequency.setValueAtTime(2150, startTime); upBp.Q.value = 1.9;
        var upCg = audioCtx.createGain();
        upCg.gain.setValueAtTime(0.065 * safeVel, startTime);
        upCg.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.016);
        upClk.connect(upBp); upBp.connect(upCg); upCg.connect(voiceGain);
        disconnectOnEnded(upClk, upCg);
        upClk.start(startTime); upClk.stop(startTime + 0.024);
      }
      uLp.connect(voiceGain);
      voiceGain.gain.setValueAtTime(0.0001, startTime);
      voiceGain.gain.linearRampToValueAtTime(0.22 * safeVel, startTime + 0.007);
      voiceGain.gain.exponentialRampToValueAtTime(0.065 * safeVel, startTime + Math.min(duration * 0.8, 0.85));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.32);
      up1.start(startTime); up2.start(startTime); up3.start(startTime);
      up1.stop(startTime + duration + 0.36); up2.stop(startTime + duration + 0.36); up3.stop(startTime + duration + 0.36);
      stops.push(up1, up2, up3);
      if (upClk) stops.push(upClk);
    } else if (effectiveInst === 'clavinet') {
      var cvHp = audioCtx.createBiquadFilter();
      cvHp.type = 'highpass'; cvHp.frequency.setValueAtTime(160, startTime);
      var cvLp = audioCtx.createBiquadFilter();
      cvLp.type = 'lowpass'; cvLp.Q.value = 2.5;
      cvLp.frequency.setValueAtTime(Math.min(maxFreq, 1400 + 3800 * safeVel), startTime);
      cvLp.frequency.exponentialRampToValueAtTime(880, startTime + 0.13);
      var cv1 = audioCtx.createOscillator();
      var cv2 = audioCtx.createOscillator();
      cv1.type = 'sawtooth'; cv1.frequency.setValueAtTime(freq, startTime);
      cv2.type = 'square'; cv2.frequency.setValueAtTime(Math.min(maxFreq, freq * 2), startTime); cv2.detune.setValueAtTime(2, startTime);
      var cvg1 = audioCtx.createGain(); cvg1.gain.value = 0.56;
      var cvg2 = audioCtx.createGain(); cvg2.gain.value = 0.24;
      cv1.connect(cvg1); cvg1.connect(cvHp);
      cv2.connect(cvg2); cvg2.connect(cvHp);
      cvHp.connect(cvLp);
      var cvClk = null;
      if (nodes.noise) {
        cvClk = audioCtx.createBufferSource();
        cvClk.buffer = nodes.noise;
        var cvBp = audioCtx.createBiquadFilter();
        cvBp.type = 'bandpass'; cvBp.frequency.setValueAtTime(3300, startTime); cvBp.Q.value = 2.1;
        var cvCg = audioCtx.createGain();
        cvCg.gain.setValueAtTime(0.055 * safeVel, startTime);
        cvCg.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.011);
        cvClk.connect(cvBp); cvBp.connect(cvCg); cvCg.connect(voiceGain);
        disconnectOnEnded(cvClk, cvCg);
        cvClk.start(startTime); cvClk.stop(startTime + 0.018);
      }
      cvLp.connect(voiceGain);
      voiceGain.gain.setValueAtTime(0.0001, startTime);
      voiceGain.gain.linearRampToValueAtTime(0.21 * safeVel, startTime + 0.004);
      voiceGain.gain.exponentialRampToValueAtTime(0.04 * safeVel, startTime + Math.min(duration, 0.42));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.18);
      cv1.start(startTime); cv2.start(startTime);
      cv1.stop(startTime + duration + 0.22); cv2.stop(startTime + duration + 0.22);
      stops.push(cv1, cv2);
      if (cvClk) stops.push(cvClk);
    } else if (effectiveInst === 'vibraphone') {
      var vb1 = audioCtx.createOscillator();
      var vb4 = audioCtx.createOscillator();
      var vbTrem = audioCtx.createOscillator();
      var vbTremG = audioCtx.createGain();
      var vbOut = audioCtx.createGain();
      vb1.type = 'sine'; vb1.frequency.setValueAtTime(freq, startTime);
      vb4.type = 'sine'; vb4.frequency.setValueAtTime(Math.min(maxFreq, freq * 4.0), startTime);
      var vbg1 = audioCtx.createGain(); vbg1.gain.value = 0.86;
      var vbg4 = audioCtx.createGain();
      vbg4.gain.setValueAtTime(0.24 * safeVel, startTime);
      vbg4.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.26);
      vbOut.gain.value = 0.84;
      vbTrem.type = 'sine'; vbTrem.frequency.setValueAtTime(5.6, startTime);
      vbTremG.gain.value = 0.16;
      vbTrem.connect(vbTremG); vbTremG.connect(vbOut.gain);
      vb1.connect(vbg1); vbg1.connect(vbOut);
      vb4.connect(vbg4); vbg4.connect(vbOut);
      var vbMal = null;
      if (nodes.noise) {
        vbMal = audioCtx.createBufferSource();
        vbMal.buffer = nodes.noise;
        var vbBp = audioCtx.createBiquadFilter();
        vbBp.type = 'bandpass'; vbBp.frequency.setValueAtTime(950, startTime); vbBp.Q.value = 1.4;
        var vbMg = audioCtx.createGain();
        vbMg.gain.setValueAtTime(0.045 * safeVel, startTime);
        vbMg.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.015);
        vbMal.connect(vbBp); vbBp.connect(vbMg); vbMg.connect(voiceGain);
        disconnectOnEnded(vbMal, vbMg);
        vbMal.start(startTime); vbMal.stop(startTime + 0.022);
      }
      vbOut.connect(voiceGain);
      voiceGain.gain.setValueAtTime(0.0001, startTime);
      voiceGain.gain.linearRampToValueAtTime(0.23 * safeVel, startTime + 0.008);
      voiceGain.gain.exponentialRampToValueAtTime(0.075 * safeVel, startTime + Math.min(duration + 0.1, 0.95));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.42);
      vb1.start(startTime); vb4.start(startTime); vbTrem.start(startTime);
      vb1.stop(startTime + duration + 0.46); vb4.stop(startTime + Math.min(duration + 0.46, 0.42)); vbTrem.stop(startTime + duration + 0.46);
      stops.push(vb1, vb4, vbTrem);
      if (vbMal) stops.push(vbMal);
    } else if (effectiveInst === 'celesta') {
      var ceLp = audioCtx.createBiquadFilter();
      ceLp.type = 'lowpass'; ceLp.frequency.setValueAtTime(Math.min(maxFreq, 5200), startTime);
      var clCar = audioCtx.createOscillator();
      var clMod = audioCtx.createOscillator();
      var clOct = audioCtx.createOscillator();
      var clModG = audioCtx.createGain();
      clCar.type = 'sine'; clCar.frequency.setValueAtTime(freq, startTime);
      clMod.type = 'sine'; clMod.frequency.setValueAtTime(Math.min(maxFreq, freq * 3.5), startTime);
      clOct.type = 'sine'; clOct.frequency.setValueAtTime(Math.min(maxFreq, freq * 2.0), startTime);
      clModG.gain.setValueAtTime(freq * 1.1 * safeVel, startTime);
      clModG.gain.exponentialRampToValueAtTime(0.5, startTime + 0.18);
      clMod.connect(clModG); clModG.connect(clCar.frequency);
      var clg1 = audioCtx.createGain(); clg1.gain.value = 0.78;
      var clg2 = audioCtx.createGain(); clg2.gain.value = 0.18;
      clCar.connect(clg1); clg1.connect(ceLp);
      clOct.connect(clg2); clg2.connect(ceLp);
      ceLp.connect(voiceGain);
      voiceGain.gain.setValueAtTime(0.0001, startTime);
      voiceGain.gain.linearRampToValueAtTime(0.21 * safeVel, startTime + 0.005);
      voiceGain.gain.exponentialRampToValueAtTime(0.045 * safeVel, startTime + Math.min(duration, 0.58));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.34);
      clCar.start(startTime); clMod.start(startTime); clOct.start(startTime);
      clCar.stop(startTime + duration + 0.38); clMod.stop(startTime + duration + 0.38); clOct.stop(startTime + duration + 0.38);
      stops.push(clCar, clMod, clOct);
    } else if (effectiveInst === 'guitar12String') {
      var g12Lp = audioCtx.createBiquadFilter();
      g12Lp.type = 'lowpass';
      g12Lp.frequency.setValueAtTime(Math.min(maxFreq, Math.min(5800, freq * 10)), startTime);
      g12Lp.frequency.exponentialRampToValueAtTime(Math.max(480, Math.min(2400, freq * 2.4)), startTime + Math.min(duration + 0.1, 0.95));
      g12Lp.Q.value = 1.25;
      var g12a = audioCtx.createOscillator();
      var g12b = audioCtx.createOscillator();
      g12a.type = 'triangle'; g12a.frequency.setValueAtTime(freq, startTime); g12a.detune.setValueAtTime(midi >= 64 ? -5 : 0, startTime);
      g12b.type = 'sawtooth';
      g12b.frequency.setValueAtTime(midi < 64 ? Math.min(maxFreq, freq * 2) : freq, startTime);
      g12b.detune.setValueAtTime(midi >= 64 ? 5 : 4, startTime);
      var g12g1 = audioCtx.createGain(); g12g1.gain.value = 0.64;
      var g12g2 = audioCtx.createGain(); g12g2.gain.value = midi < 64 ? 0.26 : 0.32;
      g12a.connect(g12g1); g12g1.connect(g12Lp);
      g12b.connect(g12g2); g12g2.connect(g12Lp);
      var g12Pk = null;
      if (nodes.noise) {
        g12Pk = audioCtx.createBufferSource();
        g12Pk.buffer = nodes.noise;
        var g12Bp = audioCtx.createBiquadFilter();
        g12Bp.type = 'bandpass'; g12Bp.frequency.setValueAtTime(3100, startTime); g12Bp.Q.value = 1.7;
        var g12Pg = audioCtx.createGain();
        g12Pg.gain.setValueAtTime(0.05 * safeVel, startTime);
        g12Pg.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.014);
        g12Pk.connect(g12Bp); g12Bp.connect(g12Pg); g12Pg.connect(voiceGain);
        disconnectOnEnded(g12Pk, g12Pg);
        g12Pk.start(startTime); g12Pk.stop(startTime + 0.022);
      }
      g12Lp.connect(voiceGain);
      voiceGain.gain.setValueAtTime(0.0001, startTime);
      voiceGain.gain.linearRampToValueAtTime(0.21 * safeVel, startTime + 0.006);
      voiceGain.gain.exponentialRampToValueAtTime(0.045 * safeVel, startTime + Math.min(duration, 0.7));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.28);
      g12a.start(startTime); g12b.start(startTime);
      g12a.stop(startTime + duration + 0.32); g12b.stop(startTime + duration + 0.32);
      stops.push(g12a, g12b);
      if (g12Pk) stops.push(g12Pk);
    } else if (effectiveInst === 'chorusGuitar') {
      var chLp = audioCtx.createBiquadFilter();
      chLp.type = 'lowpass'; chLp.Q.value = 1.35;
      chLp.frequency.setValueAtTime(Math.min(maxFreq, 4400), startTime);
      chLp.frequency.exponentialRampToValueAtTime(1750, startTime + Math.min(duration + 0.1, 0.85));
      var chLfo = audioCtx.createOscillator();
      var chLfoG = audioCtx.createGain();
      chLfo.type = 'sine'; chLfo.frequency.setValueAtTime(1.65, startTime);
      chLfoG.gain.value = 9;
      chLfo.connect(chLfoG);
      var ch1 = audioCtx.createOscillator();
      var ch2 = audioCtx.createOscillator();
      ch1.type = 'triangle'; ch1.frequency.setValueAtTime(freq, startTime);
      ch2.type = 'sawtooth'; ch2.frequency.setValueAtTime(freq, startTime);
      chLfoG.connect(ch2.detune);
      var chg1 = audioCtx.createGain(); chg1.gain.value = 0.62;
      var chg2 = audioCtx.createGain(); chg2.gain.value = 0.24;
      ch1.connect(chg1); chg1.connect(chLp);
      ch2.connect(chg2); chg2.connect(chLp);
      var chPk = null;
      if (nodes.noise) {
        chPk = audioCtx.createBufferSource();
        chPk.buffer = nodes.noise;
        var chBp = audioCtx.createBiquadFilter();
        chBp.type = 'bandpass'; chBp.frequency.setValueAtTime(2800, startTime); chBp.Q.value = 1.9;
        var chPg = audioCtx.createGain();
        chPg.gain.setValueAtTime(0.04 * safeVel, startTime);
        chPg.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.011);
        chPk.connect(chBp); chBp.connect(chPg); chPg.connect(voiceGain);
        disconnectOnEnded(chPk, chPg);
        chPk.start(startTime); chPk.stop(startTime + 0.018);
      }
      chLp.connect(voiceGain);
      voiceGain.gain.setValueAtTime(0.0001, startTime);
      voiceGain.gain.linearRampToValueAtTime(0.20 * safeVel, startTime + 0.006);
      voiceGain.gain.exponentialRampToValueAtTime(0.06 * safeVel, startTime + Math.min(duration, 0.72));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.30);
      ch1.start(startTime); ch2.start(startTime); chLfo.start(startTime);
      ch1.stop(startTime + duration + 0.34); ch2.stop(startTime + duration + 0.34); chLfo.stop(startTime + duration + 0.34);
      stops.push(ch1, ch2, chLfo);
      if (chPk) stops.push(chPk);
    } else if (effectiveInst === 'concertHarp') {
      var hrLp = audioCtx.createBiquadFilter();
      hrLp.type = 'lowpass';
      hrLp.frequency.setValueAtTime(Math.min(maxFreq, Math.max(850, Math.min(4400, freq * 7.2 * safeVel))), startTime);
      hrLp.frequency.exponentialRampToValueAtTime(560, startTime + Math.min(duration + 0.25, 1.1));
      hrLp.Q.value = 0.85;
      var hr1 = audioCtx.createOscillator();
      var hr2 = audioCtx.createOscillator();
      var hr3 = audioCtx.createOscillator();
      hr1.type = 'sine'; hr1.frequency.setValueAtTime(freq, startTime);
      hr2.type = 'triangle'; hr2.frequency.setValueAtTime(Math.min(maxFreq, freq * 2), startTime);
      hr3.type = 'sawtooth'; hr3.frequency.setValueAtTime(Math.min(maxFreq, freq * 3), startTime);
      var hrg1 = audioCtx.createGain(); hrg1.gain.value = 0.66;
      var hrg2 = audioCtx.createGain(); hrg2.gain.value = 0.24;
      var hrg3 = audioCtx.createGain(); hrg3.gain.value = 0.09;
      hr1.connect(hrg1); hrg1.connect(hrLp);
      hr2.connect(hrg2); hrg2.connect(hrLp);
      hr3.connect(hrg3); hrg3.connect(hrLp);
      var hrPk = null;
      if (nodes.noise) {
        hrPk = audioCtx.createBufferSource();
        hrPk.buffer = nodes.noise;
        var hrBp = audioCtx.createBiquadFilter();
        hrBp.type = 'bandpass'; hrBp.frequency.setValueAtTime(1150, startTime); hrBp.Q.value = 1.5;
        var hrPg = audioCtx.createGain();
        hrPg.gain.setValueAtTime(0.045 * safeVel, startTime);
        hrPg.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.016);
        hrPk.connect(hrBp); hrBp.connect(hrPg); hrPg.connect(voiceGain);
        disconnectOnEnded(hrPk, hrPg);
        hrPk.start(startTime); hrPk.stop(startTime + 0.024);
      }
      hrLp.connect(voiceGain);
      voiceGain.gain.setValueAtTime(0.0001, startTime);
      voiceGain.gain.linearRampToValueAtTime(0.22 * safeVel, startTime + 0.008);
      voiceGain.gain.exponentialRampToValueAtTime(0.065 * safeVel, startTime + Math.min(duration + 0.1, 0.92));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.44);
      hr1.start(startTime); hr2.start(startTime); hr3.start(startTime);
      hr1.stop(startTime + duration + 0.48); hr2.stop(startTime + duration + 0.48); hr3.stop(startTime + duration + 0.48);
      stops.push(hr1, hr2, hr3);
      if (hrPk) stops.push(hrPk);
    } else if (effectiveInst === 'chamberChoir') {
      var ccSrcBus = audioCtx.createGain(); ccSrcBus.gain.value = 1.0;
      var ccF1 = audioCtx.createBiquadFilter(); ccF1.type = 'bandpass'; ccF1.frequency.setValueAtTime(730, startTime); ccF1.Q.value = 3.6;
      var ccF2 = audioCtx.createBiquadFilter(); ccF2.type = 'bandpass'; ccF2.frequency.setValueAtTime(1150, startTime); ccF2.Q.value = 4.2;
      var ccBody = audioCtx.createBiquadFilter(); ccBody.type = 'lowpass'; ccBody.frequency.setValueAtTime(520, startTime);
      var ccLfo = audioCtx.createOscillator();
      var ccLfoG = audioCtx.createGain();
      ccLfo.type = 'sine'; ccLfo.frequency.setValueAtTime(4.8, startTime);
      ccLfoG.gain.value = 6.5;
      ccLfo.connect(ccLfoG);
      var ccDet = [-7, 0, 7];
      for (var cd = 0; cd < ccDet.length; cd++) {
        var ccO = audioCtx.createOscillator();
        ccO.type = cd === 1 ? 'triangle' : 'sawtooth';
        ccO.frequency.setValueAtTime(freq, startTime);
        ccO.detune.setValueAtTime(ccDet[cd], startTime);
        ccLfoG.connect(ccO.detune);
        var ccG = audioCtx.createGain(); ccG.gain.value = cd === 1 ? 0.34 : 0.24;
        ccO.connect(ccG); ccG.connect(ccSrcBus);
        ccO.start(startTime); ccO.stop(startTime + duration + 0.46);
        stops.push(ccO);
      }
      ccLfo.start(startTime); ccLfo.stop(startTime + duration + 0.46);
      stops.push(ccLfo);
      var ccf1G = audioCtx.createGain(); ccf1G.gain.value = 0.72;
      var ccf2G = audioCtx.createGain(); ccf2G.gain.value = 0.45;
      var ccbG = audioCtx.createGain(); ccbG.gain.value = 0.48;
      ccSrcBus.connect(ccF1); ccF1.connect(ccf1G); ccf1G.connect(voiceGain);
      ccSrcBus.connect(ccF2); ccF2.connect(ccf2G); ccf2G.connect(voiceGain);
      ccSrcBus.connect(ccBody); ccBody.connect(ccbG); ccbG.connect(voiceGain);
      var ccAir = null;
      if (nodes.noise) {
        ccAir = audioCtx.createBufferSource();
        ccAir.buffer = nodes.noise;
        var ccAbp = audioCtx.createBiquadFilter();
        ccAbp.type = 'bandpass'; ccAbp.frequency.setValueAtTime(2300, startTime); ccAbp.Q.value = 1.4;
        var ccAg = audioCtx.createGain();
        ccAg.gain.setValueAtTime(0.0001, startTime);
        ccAg.gain.linearRampToValueAtTime(0.018 * safeVel, startTime + 0.045);
        ccAg.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.min(duration + 0.1, 0.24));
        ccAir.connect(ccAbp); ccAbp.connect(ccAg); ccAg.connect(voiceGain);
        disconnectOnEnded(ccAir, ccAg);
        ccAir.start(startTime); ccAir.stop(startTime + 0.26);
        stops.push(ccAir);
      }
      var ccAtk = duration < 0.25 ? 0.025 : 0.085;
      voiceGain.gain.setValueAtTime(0.0001, startTime);
      voiceGain.gain.linearRampToValueAtTime(0.21 * safeVel, startTime + ccAtk);
      voiceGain.gain.setValueAtTime(0.18 * safeVel, startTime + Math.max(ccAtk + 0.02, duration * 0.84));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.42);
    } else if (effectiveInst === 'wurlitzer') {
      var wLp = audioCtx.createBiquadFilter();
      wLp.type = 'lowpass'; wLp.frequency.setValueAtTime(3200, startTime); wLp.Q.value = 1.1;
      var wCar = audioCtx.createOscillator();
      var wMod = audioCtx.createOscillator();
      var wModG = audioCtx.createGain();
      var wTrem = audioCtx.createOscillator();
      var wTremG = audioCtx.createGain();
      wCar.type = 'sine'; wCar.frequency.setValueAtTime(freq, startTime);
      wMod.type = 'sine'; wMod.frequency.setValueAtTime(freq * 2, startTime);
      wModG.gain.setValueAtTime(freq * 0.85 * safeVel, startTime);
      wModG.gain.exponentialRampToValueAtTime(0.1, startTime + 0.14);
      wMod.connect(wModG); wModG.connect(wCar.frequency);
      var wOut = audioCtx.createGain(); wOut.gain.value = 0.88;
      wTrem.type = 'sine'; wTrem.frequency.setValueAtTime(5.5, startTime);
      wTremG.gain.value = 0.14;
      wTrem.connect(wTremG); wTremG.connect(wOut.gain);
      wCar.connect(wLp); wLp.connect(wOut); wOut.connect(voiceGain);
      voiceGain.gain.setValueAtTime(0.0001, startTime);
      voiceGain.gain.linearRampToValueAtTime(0.20 * safeVel, startTime + 0.006);
      voiceGain.gain.exponentialRampToValueAtTime(0.065 * safeVel, startTime + Math.min(duration, 0.72));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.28);
      wCar.start(startTime); wMod.start(startTime); wTrem.start(startTime);
      wCar.stop(startTime + duration + 0.32); wMod.stop(startTime + duration + 0.32); wTrem.stop(startTime + duration + 0.32);
      stops.push(wCar, wMod, wTrem);
    } else if (effectiveInst === 'cleanElectric') {
      var ceLp = audioCtx.createBiquadFilter();
      ceLp.type = 'lowpass';
      ceLp.frequency.setValueAtTime(3800, startTime);
      ceLp.frequency.exponentialRampToValueAtTime(1250, startTime + Math.min(duration, 0.8));
      ceLp.Q.value = 1.8;
      var ce1 = audioCtx.createOscillator();
      var ce2 = audioCtx.createOscillator();
      ce1.type = 'triangle'; ce1.frequency.setValueAtTime(freq, startTime);
      ce2.type = 'square'; ce2.frequency.setValueAtTime(freq * 2, startTime); ce2.detune.setValueAtTime(3, startTime);
      var ceg1 = audioCtx.createGain(); ceg1.gain.value = 0.62;
      var ceg2 = audioCtx.createGain(); ceg2.gain.value = 0.15;
      ce1.connect(ceg1); ceg1.connect(ceLp);
      ce2.connect(ceg2); ceg2.connect(ceLp);
      ceLp.connect(voiceGain);
      voiceGain.gain.setValueAtTime(0.0001, startTime);
      voiceGain.gain.linearRampToValueAtTime(0.20 * safeVel, startTime + 0.005);
      voiceGain.gain.exponentialRampToValueAtTime(0.06 * safeVel, startTime + Math.min(duration, 0.7));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.28);
      ce1.start(startTime); ce2.start(startTime);
      ce1.stop(startTime + duration + 0.32); ce2.stop(startTime + duration + 0.32);
      stops.push(ce1, ce2);
    } else if (effectiveInst === 'nylonGuitar') {
      var ngLp = audioCtx.createBiquadFilter();
      ngLp.type = 'lowpass';
      ngLp.frequency.setValueAtTime(2400, startTime);
      ngLp.frequency.exponentialRampToValueAtTime(520, startTime + Math.min(duration, 0.75));
      ngLp.Q.value = 0.9;
      var ng1 = audioCtx.createOscillator();
      var ng2 = audioCtx.createOscillator();
      ng1.type = 'sine'; ng1.frequency.setValueAtTime(freq, startTime);
      ng2.type = 'triangle'; ng2.frequency.setValueAtTime(freq * 2, startTime);
      var ngg1 = audioCtx.createGain(); ngg1.gain.value = 0.68;
      var ngg2 = audioCtx.createGain(); ngg2.gain.value = 0.20;
      ng1.connect(ngg1); ngg1.connect(ngLp);
      ng2.connect(ngg2); ngg2.connect(ngLp);
      if (nodes.noise) {
        var ngP = audioCtx.createBufferSource();
        ngP.buffer = nodes.noise;
        var ngBp = audioCtx.createBiquadFilter();
        ngBp.type = 'bandpass'; ngBp.frequency.setValueAtTime(950, startTime); ngBp.Q.value = 1.6;
        var ngPg = audioCtx.createGain();
        ngPg.gain.setValueAtTime(0.045 * safeVel, startTime);
        ngPg.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.015);
        ngP.connect(ngBp); ngBp.connect(ngPg); ngPg.connect(voiceGain);
        disconnectOnEnded(ngP, ngPg);
        ngP.start(startTime); ngP.stop(startTime + 0.022);
      }
      ngLp.connect(voiceGain);
      voiceGain.gain.setValueAtTime(0.0001, startTime);
      voiceGain.gain.linearRampToValueAtTime(0.22 * safeVel, startTime + 0.007);
      voiceGain.gain.exponentialRampToValueAtTime(0.05 * safeVel, startTime + Math.min(duration, 0.6));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.25);
      ng1.start(startTime); ng2.start(startTime);
      ng1.stop(startTime + duration + 0.28); ng2.stop(startTime + duration + 0.28);
      stops.push(ng1, ng2);
    } else if (effectiveInst === 'strings') {
      var stLp = audioCtx.createBiquadFilter();
      stLp.type = 'lowpass'; stLp.frequency.setValueAtTime(2300, startTime); stLp.Q.value = 0.8;
      var stDet = [-9, 0, 9];
      for (var sd = 0; sd < stDet.length; sd++) {
        var stO = audioCtx.createOscillator();
        stO.type = sd === 1 ? 'triangle' : 'sawtooth';
        stO.frequency.setValueAtTime(freq, startTime);
        stO.detune.setValueAtTime(stDet[sd], startTime);
        var stG = audioCtx.createGain();
        stG.gain.value = sd === 1 ? 0.32 : 0.28;
        stO.connect(stG); stG.connect(stLp);
        stO.start(startTime); stO.stop(startTime + duration + 0.42);
        stops.push(stO);
      }
      stLp.connect(voiceGain);
      var stAtk = duration < 0.25 ? 0.025 : 0.085;
      voiceGain.gain.setValueAtTime(0.0001, startTime);
      voiceGain.gain.linearRampToValueAtTime(0.15 * safeVel, startTime + stAtk);
      voiceGain.gain.setValueAtTime(0.135 * safeVel, startTime + Math.max(stAtk + 0.02, duration * 0.82));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.38);
    } else if (effectiveInst === 'brassSynth') {
      var brLp = audioCtx.createBiquadFilter();
      brLp.type = 'lowpass'; brLp.Q.value = 2.4;
      brLp.frequency.setValueAtTime(320, startTime);
      brLp.frequency.linearRampToValueAtTime(Math.min(4600, freq * 7.5), startTime + 0.055);
      brLp.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 3.2), startTime + Math.max(0.12, duration * 0.75));
      var br1 = audioCtx.createOscillator();
      var br2 = audioCtx.createOscillator();
      br1.type = 'sawtooth'; br1.frequency.setValueAtTime(freq, startTime); br1.detune.setValueAtTime(-8, startTime);
      br2.type = 'sawtooth'; br2.frequency.setValueAtTime(freq, startTime); br2.detune.setValueAtTime(8, startTime);
      var brg1 = audioCtx.createGain(); brg1.gain.value = 0.38;
      var brg2 = audioCtx.createGain(); brg2.gain.value = 0.38;
      br1.connect(brg1); brg1.connect(brLp);
      br2.connect(brg2); brg2.connect(brLp);
      brLp.connect(voiceGain);
      voiceGain.gain.setValueAtTime(0.0001, startTime);
      voiceGain.gain.linearRampToValueAtTime(0.16 * safeVel, startTime + 0.028);
      voiceGain.gain.setValueAtTime(0.13 * safeVel, startTime + Math.max(0.05, duration * 0.82));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.22);
      br1.start(startTime); br2.start(startTime);
      br1.stop(startTime + duration + 0.26); br2.stop(startTime + duration + 0.26);
      stops.push(br1, br2);
    } else if (effectiveInst === 'rhodes') {
      var osc1 = audioCtx.createOscillator();
      var osc2 = audioCtx.createOscillator();
      var mod = audioCtx.createOscillator();
      var modGain = audioCtx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, startTime);

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq, startTime);

      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 7, startTime);
      modGain.gain.setValueAtTime(freq * 1.45 * safeVel, startTime);
      modGain.gain.exponentialRampToValueAtTime(0.5, startTime + 0.22);

      mod.connect(modGain);
      modGain.connect(osc1.frequency);

      var g1 = audioCtx.createGain();
      g1.gain.value = 0.75;
      var g2 = audioCtx.createGain();
      g2.gain.value = 0.18;

      osc1.connect(g1);
      osc2.connect(g2);
      g1.connect(voiceGain);
      g2.connect(voiceGain);

      voiceGain.gain.setValueAtTime(0.0001, startTime);
      voiceGain.gain.linearRampToValueAtTime(0.21 * safeVel, startTime + 0.008);
      voiceGain.gain.exponentialRampToValueAtTime(0.06 * safeVel, startTime + Math.min(duration, 0.7));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.32);

      osc1.start(startTime);
      osc2.start(startTime);
      mod.start(startTime);
      osc1.stop(startTime + duration + 0.36);
      osc2.stop(startTime + duration + 0.36);
      mod.stop(startTime + duration + 0.36);
      stops.push(osc1, osc2, mod);
    } else if (effectiveInst === 'guitar') {
      var filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(5500, freq * 8.5), startTime);
      filter.frequency.exponentialRampToValueAtTime(Math.max(360, freq * 2.1), startTime + Math.min(duration, 0.9));
      filter.Q.value = 1.4;

      var gOsc1 = audioCtx.createOscillator();
      var gOsc2 = audioCtx.createOscillator();
      gOsc1.type = 'sawtooth';
      gOsc1.frequency.setValueAtTime(freq, startTime);
      gOsc2.type = 'triangle';
      gOsc2.frequency.setValueAtTime(freq * 1.0015, startTime);

      var mix1 = audioCtx.createGain();
      mix1.gain.value = 0.35;
      var mix2 = audioCtx.createGain();
      mix2.gain.value = 0.65;

      gOsc1.connect(mix1);
      gOsc2.connect(mix2);
      mix1.connect(filter);
      mix2.connect(filter);
      filter.connect(voiceGain);
      var gPick = null;
      if (nodes.noise) {
        gPick = audioCtx.createBufferSource();
        gPick.buffer = nodes.noise;
        var gPkBp = audioCtx.createBiquadFilter();
        gPkBp.type = 'bandpass'; gPkBp.frequency.setValueAtTime(2500, startTime); gPkBp.Q.value = 1.7;
        var gPkGain = audioCtx.createGain();
        gPkGain.gain.setValueAtTime(0.042 * safeVel, startTime);
        gPkGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.012);
        gPick.connect(gPkBp); gPkBp.connect(gPkGain); gPkGain.connect(voiceGain);
        disconnectOnEnded(gPick, gPkGain);
        gPick.start(startTime); gPick.stop(startTime + 0.02);
      }

      voiceGain.gain.setValueAtTime(0.0001, startTime);
      voiceGain.gain.linearRampToValueAtTime(0.22 * safeVel, startTime + 0.006);
      voiceGain.gain.exponentialRampToValueAtTime(0.045 * safeVel, startTime + Math.min(duration, 0.65));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.25);

      gOsc1.start(startTime);
      gOsc2.start(startTime);
      gOsc1.stop(startTime + duration + 0.28);
      gOsc2.stop(startTime + duration + 0.28);
      stops.push(gOsc1, gOsc2);
      if (gPick) stops.push(gPick);
    } else if (effectiveInst === 'synthPad') {
      var padFilter = audioCtx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.setValueAtTime(1450, startTime);
      padFilter.frequency.linearRampToValueAtTime(1900, startTime + duration * 0.45);
      padFilter.frequency.exponentialRampToValueAtTime(750, startTime + duration + 0.3);

      var detunes = [-8, 0, 8];
      for (var d = 0; d < detunes.length; d++) {
        var pOsc = audioCtx.createOscillator();
        pOsc.type = d === 1 ? 'triangle' : 'sawtooth';
        pOsc.frequency.setValueAtTime(freq, startTime);
        pOsc.detune.setValueAtTime(detunes[d], startTime);
        var pGain = audioCtx.createGain();
        pGain.gain.value = d === 1 ? 0.38 : 0.22;
        pOsc.connect(pGain);
        pGain.connect(padFilter);
        pOsc.start(startTime);
        pOsc.stop(startTime + duration + 0.45);
        stops.push(pOsc);
      }
      padFilter.connect(voiceGain);

      voiceGain.gain.setValueAtTime(0.0001, startTime);
      voiceGain.gain.linearRampToValueAtTime(0.16 * safeVel, startTime + 0.095);
      voiceGain.gain.setValueAtTime(0.14 * safeVel, startTime + Math.max(0.12, duration * 0.8));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.42);
    } else if (effectiveInst === 'organ') {
      // Warm Drawbar Organ with subtle rotary chorus
      var oFilter = audioCtx.createBiquadFilter();
      oFilter.type = 'lowpass';
      oFilter.frequency.setValueAtTime(2200, startTime);

      var drawbars = [
        { mult: 0.5, gain: 0.26 },
        { mult: 1.0, gain: 0.48 },
        { mult: 2.0, gain: 0.30 },
        { mult: 3.0, gain: 0.14 }
      ];
      var rotLfo = audioCtx.createOscillator();
      var rotGain = audioCtx.createGain();
      rotLfo.type = 'sine';
      rotLfo.frequency.setValueAtTime(5.8, startTime);
      rotGain.gain.setValueAtTime(freq * 0.0035, startTime);
      rotLfo.connect(rotGain);

      for (var db = 0; db < drawbars.length; db++) {
        var oOsc = audioCtx.createOscillator();
        oOsc.type = 'sine';
        oOsc.frequency.setValueAtTime(freq * drawbars[db].mult, startTime);
        rotGain.connect(oOsc.frequency);
        var oG = audioCtx.createGain();
        oG.gain.value = drawbars[db].gain;
        oOsc.connect(oG);
        oG.connect(oFilter);
        oOsc.start(startTime);
        oOsc.stop(startTime + duration + 0.18);
        stops.push(oOsc);
      }
      rotLfo.start(startTime);
      rotLfo.stop(startTime + duration + 0.18);
      stops.push(rotLfo);

      oFilter.connect(voiceGain);
      voiceGain.gain.setValueAtTime(0.0001, startTime);
      voiceGain.gain.linearRampToValueAtTime(0.19 * safeVel, startTime + 0.018);
      voiceGain.gain.setValueAtTime(0.17 * safeVel, startTime + Math.max(0.05, duration * 0.92));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.15);
    } else if (effectiveInst === 'synthPluck') {
      // 80s Analog Synth Pluck with dual detuned oscillators and crisp resonant filter decay
      var pFilter = audioCtx.createBiquadFilter();
      pFilter.type = 'lowpass';
      pFilter.Q.value = 3.2;
      pFilter.frequency.setValueAtTime(4200, startTime);
      pFilter.frequency.exponentialRampToValueAtTime(380, startTime + 0.24);

      var sOsc1 = audioCtx.createOscillator();
      var sOsc2 = audioCtx.createOscillator();
      sOsc1.type = 'sawtooth';
      sOsc1.frequency.setValueAtTime(freq, startTime);
      sOsc1.detune.setValueAtTime(-6, startTime);
      sOsc2.type = 'square';
      sOsc2.frequency.setValueAtTime(freq, startTime);
      sOsc2.detune.setValueAtTime(6, startTime);

      var sg1 = audioCtx.createGain(); sg1.gain.value = 0.52;
      var sg2 = audioCtx.createGain(); sg2.gain.value = 0.24;
      sOsc1.connect(sg1); sg1.connect(pFilter);
      sOsc2.connect(sg2); sg2.connect(pFilter);
      pFilter.connect(voiceGain);

      voiceGain.gain.setValueAtTime(0.0001, startTime);
      voiceGain.gain.linearRampToValueAtTime(0.22 * safeVel, startTime + 0.005);
      voiceGain.gain.exponentialRampToValueAtTime(0.03 * safeVel, startTime + Math.min(duration, 0.55));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.22);

      sOsc1.start(startTime);
      sOsc2.start(startTime);
      sOsc1.stop(startTime + duration + 0.25);
      sOsc2.stop(startTime + duration + 0.25);
      stops.push(sOsc1, sOsc2);
    } else {
      // feltPiano (default): warm fundamental + triangle + soft 2nd harmonic + felt hammer transient
      var lp = audioCtx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2600, startTime);
      lp.frequency.exponentialRampToValueAtTime(680, startTime + Math.min(duration + 0.2, 1.3));
      lp.Q.value = 0.7;

      var f1 = audioCtx.createOscillator();
      var f2 = audioCtx.createOscillator();
      var f3 = audioCtx.createOscillator();

      f1.type = 'sine';
      f1.frequency.setValueAtTime(freq, startTime);
      f2.type = 'triangle';
      f2.frequency.setValueAtTime(freq, startTime);
      f3.type = 'sine';
      f3.frequency.setValueAtTime(freq * 2, startTime);

      var fg1 = audioCtx.createGain(); fg1.gain.value = 0.62;
      var fg2 = audioCtx.createGain(); fg2.gain.value = 0.36;
      var fg3 = audioCtx.createGain(); fg3.gain.value = 0.09;

      f1.connect(fg1); fg1.connect(lp);
      f2.connect(fg2); fg2.connect(lp);
      f3.connect(fg3); fg3.connect(lp);

      // Soft felt hammer transient
      if (nodes.noise) {
        var clickSrc = audioCtx.createBufferSource();
        clickSrc.buffer = nodes.noise;
        var bp = audioCtx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(Math.min(1800, freq * 2.2), startTime);
        bp.Q.value = 2.0;
        var clickGain = audioCtx.createGain();
        clickGain.gain.setValueAtTime(0.045 * safeVel, startTime);
        clickGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.022);
        clickSrc.connect(bp);
        bp.connect(clickGain);
        clickGain.connect(voiceGain);
        disconnectOnEnded(clickSrc, clickGain);
        clickSrc.start(startTime);
        clickSrc.stop(startTime + 0.03);
      }

      lp.connect(voiceGain);

      voiceGain.gain.setValueAtTime(0.0001, startTime);
      voiceGain.gain.linearRampToValueAtTime(0.24 * safeVel, startTime + 0.011);
      voiceGain.gain.exponentialRampToValueAtTime(0.08 * safeVel, startTime + Math.min(duration * 0.85, 0.9));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.35);

      f1.start(startTime);
      f2.start(startTime);
      f3.start(startTime);
      f1.stop(startTime + duration + 0.38);
      f2.stop(startTime + duration + 0.38);
      f3.stop(startTime + duration + 0.38);
      stops.push(f1, f2, f3);
      if (clickSrc) stops.push(clickSrc);
    }

    attachVoiceDisconnect(stops, voiceGain, sendGain);
    if (trackVoiceList) {
      var nowT = audioCtx.currentTime || 0;
      pruneExpiredVoices(trackVoiceList, nowT);
      var capLimit = (trackVoiceList === activeSingleChordVoices) ? 24 : 44;
      if (trackVoiceList.length >= capLimit) {
        enforceVoicePolyphonyCap(trackVoiceList, capLimit, nowT);
      }
      trackVoiceList.push({ gain: voiceGain, stops: stops, startTime: startTime, endTime: startTime + duration + 0.48 });
    }
  }

  function scheduleSubBassVoice(audioCtx, nodes, midi, startTime, duration, vel) {
    if (!audioCtx || !Number.isFinite(midi) || !Number.isFinite(startTime)) return;
    var safeMidi = Math.max(33, Math.min(60, midi));
    var freq = midiToFreq(safeMidi);
    var safeVel = Math.max(0.1, Math.min(1.0, vel || 0.9));
    var subGain = audioCtx.createGain();
    subGain.gain.value = 0.0001;
    var lp = audioCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(260, startTime);
    lp.Q.value = 0.8;

    var o1 = audioCtx.createOscillator();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(freq * 1.15, startTime);
    o1.frequency.exponentialRampToValueAtTime(freq, startTime + 0.035);
    var g1 = audioCtx.createGain(); g1.gain.value = 0.78;

    var o2 = audioCtx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.setValueAtTime(freq * 2, startTime);
    var g2 = audioCtx.createGain(); g2.gain.value = 0.18;

    o1.connect(g1); g1.connect(lp);
    o2.connect(g2); g2.connect(lp);
    lp.connect(subGain);
    subGain.connect(nodes.dry);

    var safeDur = Math.max(0.12, duration);
    subGain.gain.setValueAtTime(0.0001, startTime);
    subGain.gain.linearRampToValueAtTime(0.24 * safeVel, startTime + 0.008);
    subGain.gain.exponentialRampToValueAtTime(0.12 * safeVel, startTime + safeDur * 0.75);
    subGain.gain.exponentialRampToValueAtTime(0.0001, startTime + safeDur + 0.14);

    o1.start(startTime); o2.start(startTime);
    o1.stop(startTime + safeDur + 0.16); o2.stop(startTime + safeDur + 0.16);
    attachVoiceDisconnect([o1, o2], subGain, null);
    if (audioCtx === ctx) {
      pruneExpiredVoices(activeLoopVoices, audioCtx.currentTime || 0);
      activeLoopVoices.push({ gain: subGain, stops: [o1, o2], startTime: startTime, endTime: startTime + safeDur + 0.18 });
    }
  }

  function scheduleChordVoices(audioCtx, destNode, midiNotes, startTime, duration, options) {
    if (!audioCtx || !midiNotes || midiNotes.length === 0) return;
    options = options || {};
    var instrument = options.instrument || settings.instrument;
    var playStyle = options.playStyle || settings.playStyle;
    var bassFeel = options.bassFeel || settings.bassFeel;
    var isSingleAudition = Boolean(options.trackSingleVoices);
    var muteBass = !isSingleAudition && Boolean(options.muteBass !== undefined ? options.muteBass : settings.muteBass);
    var muteChords = !isSingleAudition && Boolean(options.muteChords !== undefined ? options.muteChords : settings.muteChords);
    var nodes = getRoutingNodes(audioCtx, destNode);
    var trackList = isSingleAudition ? activeSingleChordVoices : (audioCtx === ctx ? activeLoopVoices : null);

    var sorted = midiNotes.slice().sort(function (a, b) { return a - b; });
    var n = sorted.length;
    var baseVel = Math.min(0.85, 1.05 / Math.sqrt(Math.max(2, n)));

    // Separate lowest bass note from upper triad/extensions
    var bassMidi = sorted[0];
    var upper = sorted.length > 1 ? sorted.slice(1) : sorted.slice();
    var beats = options.beats || 4;
    var beatDur = duration / Math.max(1, beats);

    // 1. Schedule Bass Voice
    if (!muteBass) {
      var swingPctBass = Math.max(0, Math.min(65, Number(options.swing) || 0));
      if (isSingleAudition || bassFeel === 'root' || duration < 0.45) {
        scheduleSingleNoteVoice(audioCtx, nodes, bassMidi, startTime, duration * 0.94, instrument, baseVel * 1.05, trackList, false);
      } else if (bassFeel === 'subDrop') {
        scheduleSubBassVoice(audioCtx, nodes, bassMidi - 12, startTime, duration * 0.92, baseVel * 1.06);
      } else if (bassFeel === 'pedal') {
        var pedMidi = typeof options.pedalMidi === 'number' ? options.pedalMidi : bassMidi;
        var ped8 = Math.max(2, Math.round(beats * 2));
        var pedStepDur = duration / ped8;
        for (var pi = 0; pi < ped8; pi++) {
          scheduleSingleNoteVoice(audioCtx, nodes, pedMidi, startTime + pi * pedStepDur, Math.max(0.10, pedStepDur * 0.86), instrument, baseVel * (pi % 2 === 0 ? 1.02 : 0.78), trackList, false);
        }
      } else if (bassFeel === 'syncopated') {
        var stepDur16 = duration / Math.max(4, Math.round(beats * 4));
        var tot16B = Math.max(4, Math.round(beats * 4));
        var syncSteps = [0, 3, 6, 8, 10, 14];
        var bass5th = Math.min(64, bassMidi + 7);
        for (var si = 0; si < syncSteps.length; si++) {
          var sSt = syncSteps[si];
          if (sSt >= tot16B) continue;
          var sNxt = (si + 1 < syncSteps.length && syncSteps[si + 1] < tot16B) ? syncSteps[si + 1] : tot16B;
          var swOff = (sSt % 2 === 1) ? (swingPctBass / 100) * 0.45 * stepDur16 : 0;
          var sStart = startTime + sSt * stepDur16 + swOff;
          var sDur = Math.max(0.06, ((sNxt - sSt) * stepDur16 - swOff) * 0.84);
          var noteVal = (si % 3 === 2) ? bass5th : bassMidi;
          scheduleSingleNoteVoice(audioCtx, nodes, noteVal, sStart, sDur, instrument, baseVel * (sSt === 0 ? 1.06 : 0.88), trackList, false);
        }
      } else if (bassFeel === 'octave') {
        var stepB = Math.max(2, Math.floor(beats));
        for (var bi = 0; bi < stepB; bi++) {
          var bNote = (bi % 2 === 1) ? Math.min(64, bassMidi + 12) : bassMidi;
          scheduleSingleNoteVoice(audioCtx, nodes, bNote, startTime + bi * beatDur, Math.max(0.16, beatDur * 0.86), instrument, baseVel * (bi === 0 ? 1.04 : 0.82), trackList, false);
        }
      } else if (bassFeel === 'fifth') {
        scheduleSingleNoteVoice(audioCtx, nodes, bassMidi, startTime, Math.max(0.2, beatDur * 1.8), instrument, baseVel * 1.05, trackList, false);
        if (beats >= 2) {
          var hasDimFifth = upper.some(function (u) { return ((u - bassMidi) % 12 + 12) % 12 === 6; });
          scheduleSingleNoteVoice(audioCtx, nodes, Math.min(64, bassMidi + (hasDimFifth ? 6 : 7)), startTime + duration * 0.5, Math.max(0.2, duration * 0.42), instrument, baseVel * 0.88, trackList, false);
        }
      } else if (bassFeel === 'walking') {
        var walkSteps = Math.max(2, Math.round(beats));
        var hasMin3 = upper.some(function (u) { return ((u - bassMidi) % 12 + 12) % 12 === 3; });
        var hasDim5 = upper.some(function (u) { return ((u - bassMidi) % 12 + 12) % 12 === 6; });
        var thirdMidi = bassMidi + (hasMin3 ? 3 : 4);
        var fifthMidi = bassMidi + (hasDim5 ? 6 : 7);
        var nextBass = typeof options.nextBassMidi === 'number' ? options.nextBassMidi : bassMidi;
        var approach = nextBass > bassMidi ? nextBass - 1 : nextBass + 1;
        var walkPool = walkSteps <= 2 ? [bassMidi, approach] : [bassMidi, thirdMidi, fifthMidi, approach];
        for (var wi = 0; wi < walkSteps; wi++) {
          var wNote = walkPool[wi % walkPool.length];
          scheduleSingleNoteVoice(audioCtx, nodes, wNote, startTime + wi * beatDur, Math.max(0.16, beatDur * 0.88), instrument, baseVel * (wi === 0 ? 1.04 : 0.86), trackList, false);
        }
      }
    }

    // 2. Schedule Upper Chord Harmony
    if (muteChords) return;
    var activeStyle = isSingleAudition && (playStyle === 'pulse8' || playStyle === 'tresillo' || playStyle === 'offbeat') ? 'strum' : playStyle;
    if (isSingleAudition && (playStyle === 'arpUp' || playStyle === 'arpDown')) {
      var singleArp = sorted.slice();
      if (playStyle === 'arpDown') singleArp.reverse();
      var singleDelay = Math.min(0.085, (duration * 0.55) / Math.max(1, singleArp.length));
      for (var sa = 0; sa < singleArp.length; sa++) {
        var saStart = startTime + sa * singleDelay;
        var saDur = Math.max(0.25, duration * 0.94 - sa * singleDelay);
        scheduleSingleNoteVoice(audioCtx, nodes, singleArp[sa], saStart, saDur, instrument, baseVel * 0.92, trackList, false);
      }
      return;
    }

    function fireUpperBlock(atTime, segDur, velMult, padMode) {
      for (var u = 0; u < upper.length; u++) {
        scheduleSingleNoteVoice(audioCtx, nodes, upper[u], atTime + (padMode ? 0 : u * 0.012), segDur, instrument, baseVel * velMult, trackList, Boolean(padMode));
      }
    }

    if (activeStyle === 'arpUp' || activeStyle === 'arpDown') {
      var seqPool = (isSingleAudition ? sorted : upper).slice();
      if (activeStyle === 'arpDown') seqPool.reverse();
      var eighthTotal = Math.max(2, Math.round(beats * 2));
      var stepDur = duration / eighthTotal;
      for (var ap = 0; ap < eighthTotal; ap++) {
        var apMidi = seqPool[ap % seqPool.length];
        scheduleSingleNoteVoice(audioCtx, nodes, apMidi, startTime + ap * stepDur, Math.max(0.16, stepDur * 1.15), instrument, baseVel * (ap % 2 === 0 ? 0.94 : 0.78), trackList, false);
      }
    } else if (activeStyle === 'arp') {
      var arpTargets = isSingleAudition ? sorted : upper;
      var stepDelay = Math.min(0.095, (duration * 0.6) / Math.max(1, arpTargets.length));
      for (var i = 0; i < arpTargets.length; i++) {
        var noteStart = startTime + i * stepDelay;
        var remDur = Math.max(0.25, duration * 0.94 - i * stepDelay);
        scheduleSingleNoteVoice(audioCtx, nodes, arpTargets[i], noteStart, remDur, instrument, baseVel * 0.92, trackList, false);
      }
    } else if (activeStyle === 'pad') {
      fireUpperBlock(startTime, Math.max(0.28, duration * 0.96), 0.9, true);
    } else if (activeStyle === 'pulse8') {
      var eighthCount = Math.max(2, Math.round(beats * 2));
      var eighthDur = duration / eighthCount;
      for (var e = 0; e < eighthCount; e++) {
        fireUpperBlock(startTime + e * eighthDur, Math.max(0.14, eighthDur * 0.85), (e % 2 === 0) ? 0.9 : 0.68, false);
      }
    } else if (activeStyle === 'tresillo') {
      var totalEighthsT = Math.max(2, Math.round(beats * 2));
      var eighthDurT = duration / totalEighthsT;
      var hitsT = [0, 3, 6, 8, 11, 14];
      for (var ht = 0; ht < hitsT.length; ht++) {
        if (hitsT[ht] < totalEighthsT) {
          var nextH = (ht + 1 < hitsT.length && hitsT[ht + 1] < totalEighthsT) ? hitsT[ht + 1] : totalEighthsT;
          fireUpperBlock(startTime + hitsT[ht] * eighthDurT, Math.max(0.18, (nextH - hitsT[ht]) * eighthDurT * 0.88), ht % 3 === 0 ? 0.94 : 0.82, false);
        }
      }
    } else if (activeStyle === 'offbeat') {
      var totalEighthsO = Math.max(2, Math.round(beats * 2));
      var eighthDurO = duration / totalEighthsO;
      for (var eo = 1; eo < totalEighthsO; eo += 2) {
        fireUpperBlock(startTime + eo * eighthDurO, Math.max(0.12, eighthDurO * 0.72), 0.88, false);
      }
    } else if (activeStyle === 'strum') {
      var stagger = (instrument === 'guitar' || instrument === 'nylonGuitar' || instrument === 'cleanElectric' || instrument === 'guitar12String' || instrument === 'chorusGuitar' || instrument === 'concertHarp')
        ? ((instrument === 'nylonGuitar' || instrument === 'concertHarp') ? 0.029 : 0.023)
        : 0.024;
      for (var s = 0; s < upper.length; s++) {
        var st = startTime + s * stagger;
        var dur = Math.max(0.25, duration * 0.94 - s * stagger);
        scheduleSingleNoteVoice(audioCtx, nodes, upper[s], st, dur, instrument, baseVel * 0.92, trackList, false);
      }
    } else {
      for (var b = 0; b < upper.length; b++) {
        scheduleSingleNoteVoice(audioCtx, nodes, upper[b], startTime, duration * 0.94, instrument, baseVel * 0.92, trackList, false);
      }
    }
  }

  function scheduleMelodyNote(audioCtx, destNode, midiNote, startTime, duration, velocity, timbreOverride) {
    if (!audioCtx || typeof midiNote !== 'number' || !Number.isFinite(midiNote) || !Number.isFinite(startTime)) return;
    duration = Math.max(0.04, Number(duration) || 0.25);
    var nodes = getRoutingNodes(audioCtx, destNode);
    var freq = midiToFreq(midiNote);
    if (!Number.isFinite(freq) || freq <= 0) return;
    var vel = Math.max(0.05, Math.min(1.0, velocity || 0.8));
    var timbre = timbreOverride || settings.leadTimbre || 'vocalLead';
    var maxFreqLead = Math.max(4000, (audioCtx.sampleRate || 44100) * 0.44);

    var vGain = audioCtx.createGain();
    vGain.gain.value = 0.0001;
    vGain.connect(nodes.dry);
    var mWet = null;
    if (nodes.wet && nodes.wet !== nodes.dry) {
      if (nodes.wetLead) {
        vGain.connect(nodes.wetLead);
      } else {
        mWet = audioCtx.createGain();
        mWet.gain.value = 0.65;
        vGain.connect(mWet);
        mWet.connect(nodes.wet);
      }
    }

    function trackMelStops(mStops, mEndSec) {
      attachVoiceDisconnect(mStops, vGain, mWet);
      if (mStops && mStops.length) {
        var ctxLeadList = null;
        if (audioCtx === ctx) {
          ctxLeadList = activeLeadVoices;
        } else if (leadVoicesMap) {
          ctxLeadList = leadVoicesMap.get(audioCtx);
          if (!ctxLeadList) {
            ctxLeadList = [];
            leadVoicesMap.set(audioCtx, ctxLeadList);
          }
        }
        if (ctxLeadList) {
          // Legato choke: release earlier lead voices before triggering a new melodic note while keeping simultaneous +3rd harmony voices intact
          for (var lvIdx = ctxLeadList.length - 1; lvIdx >= 0; lvIdx--) {
            var lv = ctxLeadList[lvIdx];
            if (!lv || lv.endTime <= startTime - 0.01) {
              ctxLeadList.splice(lvIdx, 1);
              continue;
            }
            if (lv.startTime < startTime - 0.025 && lv.endTime > startTime + 0.01) {
              lv.chokedAt = startTime;
              try {
                if (typeof lv.gain.gain.cancelAndHoldAtTime === 'function') {
                  lv.gain.gain.cancelAndHoldAtTime(startTime);
                } else {
                  var safeLv = Math.max(0.0001, Math.min(0.28, Number(lv.gain.gain.value) || 0.12));
                  lv.gain.gain.cancelScheduledValues(startTime);
                  lv.gain.gain.setValueAtTime(safeLv, startTime);
                }
                lv.gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.025);
                for (var sIdx = 0; sIdx < lv.stops.length; sIdx++) {
                  lv.stops[sIdx].stop(startTime + 0.03);
                }
              } catch (e) {}
              ctxLeadList.splice(lvIdx, 1);
            }
          }
          if (audioCtx === ctx && ctxLeadList.length >= 8) {
            enforceVoicePolyphonyCap(ctxLeadList, 8, audioCtx.currentTime || 0);
          }
          var melEntry = { gain: vGain, stops: mStops, startTime: startTime, endTime: mEndSec, chokedAt: 0 };
          ctxLeadList.push(melEntry);
          if (audioCtx === ctx) {
            var loopNow = audioCtx.currentTime || 0;
            pruneExpiredVoices(activeLoopVoices, loopNow);
            if (activeLoopVoices.length >= 44) {
              enforceVoicePolyphonyCap(activeLoopVoices, 44, loopNow);
            }
            activeLoopVoices.push(melEntry);
          }
        }
      }
    }

    if (timbre === 'harmonyBacking') {
      // Soft, warm, tucked-back vocal pad voice so +3rd harmony supports the lead without competing
      var hbLp = audioCtx.createBiquadFilter();
      hbLp.type = 'lowpass';
      hbLp.Q.value = 0.7;
      hbLp.frequency.setValueAtTime(Math.min(maxFreqLead, 1450), startTime);
      hbLp.frequency.exponentialRampToValueAtTime(Math.min(maxFreqLead, 850), startTime + Math.max(0.12, duration));
      var hb1 = audioCtx.createOscillator();
      var hb2 = audioCtx.createOscillator();
      hb1.type = 'sine';
      hb1.frequency.setValueAtTime(freq, startTime);
      hb2.type = 'triangle';
      hb2.frequency.setValueAtTime(freq, startTime);
      var hbg1 = audioCtx.createGain(); hbg1.gain.value = 0.72;
      var hbg2 = audioCtx.createGain(); hbg2.gain.value = 0.22;
      hb1.connect(hbg1); hbg1.connect(hbLp);
      hb2.connect(hbg2); hbg2.connect(hbLp);
      hbLp.connect(vGain);

      vGain.gain.setValueAtTime(0.0001, startTime);
      vGain.gain.linearRampToValueAtTime(0.22 * vel, startTime + Math.min(0.036, duration * 0.25));
      vGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, 0.14 * vel), startTime + Math.max(0.06, duration * 0.78));
      vGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.14);
      hb1.start(startTime); hb2.start(startTime);
      hb1.stop(startTime + duration + 0.16); hb2.stop(startTime + duration + 0.16);
      trackMelStops([hb1, hb2], startTime + duration + 0.18);
      return;
    }

    if (timbre === 'soloViolin') {
      var svPeak = audioCtx.createBiquadFilter();
      svPeak.type = 'peaking'; svPeak.frequency.setValueAtTime(460, startTime); svPeak.Q.value = 1.4; svPeak.gain.value = 4.5;
      var svLp = audioCtx.createBiquadFilter();
      svLp.type = 'lowpass'; svLp.frequency.setValueAtTime(Math.min(maxFreqLead, 3400), startTime);
      var sv1 = audioCtx.createOscillator();
      var sv2 = audioCtx.createOscillator();
      var svLfo = audioCtx.createOscillator();
      var svLfoG = audioCtx.createGain();
      sv1.type = 'sawtooth'; sv1.frequency.setValueAtTime(freq, startTime);
      sv2.type = 'triangle'; sv2.frequency.setValueAtTime(freq, startTime); sv2.detune.setValueAtTime(2.5, startTime);
      svLfo.type = 'sine'; svLfo.frequency.setValueAtTime(5.8, startTime);
      svLfoG.gain.setValueAtTime(0, startTime);
      svLfoG.gain.linearRampToValueAtTime(freq * 0.0065, startTime + 0.16);
      svLfo.connect(svLfoG); svLfoG.connect(sv1.frequency); svLfoG.connect(sv2.frequency);
      var svg1 = audioCtx.createGain(); svg1.gain.value = 0.56;
      var svg2 = audioCtx.createGain(); svg2.gain.value = 0.30;
      sv1.connect(svg1); svg1.connect(svPeak);
      sv2.connect(svg2); svg2.connect(svPeak);
      svPeak.connect(svLp); svLp.connect(vGain);
      var svBow = null;
      if (nodes.noise) {
        svBow = audioCtx.createBufferSource();
        svBow.buffer = nodes.noise;
        var svBp = audioCtx.createBiquadFilter();
        svBp.type = 'bandpass'; svBp.frequency.setValueAtTime(2600, startTime); svBp.Q.value = 1.8;
        var svBg = audioCtx.createGain();
        svBg.gain.setValueAtTime(0.03 * vel, startTime);
        svBg.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.035);
        svBow.connect(svBp); svBp.connect(svBg); svBg.connect(vGain);
        disconnectOnEnded(svBow, svBg);
        svBow.start(startTime); svBow.stop(startTime + 0.045);
      }
      var svAtk = duration < 0.16 ? 0.018 : 0.04;
      vGain.gain.setValueAtTime(0.0001, startTime);
      vGain.gain.linearRampToValueAtTime(0.21 * vel, startTime + svAtk);
      vGain.gain.setValueAtTime(0.18 * vel, startTime + Math.max(svAtk + 0.02, duration * 0.82));
      vGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.17);
      sv1.start(startTime); sv2.start(startTime); svLfo.start(startTime);
      sv1.stop(startTime + duration + 0.20); sv2.stop(startTime + duration + 0.20); svLfo.stop(startTime + duration + 0.20);
      var svStops = [sv1, sv2, svLfo];
      if (svBow) svStops.push(svBow);
      trackMelStops(svStops, startTime + duration + 0.22);
      return;
    }

    if (timbre === 'soloCello') {
      var scLp = audioCtx.createBiquadFilter();
      scLp.type = 'lowpass'; scLp.frequency.setValueAtTime(1950, startTime); scLp.Q.value = 1.25;
      var sc1 = audioCtx.createOscillator();
      var sc2 = audioCtx.createOscillator();
      var sc3 = audioCtx.createOscillator();
      var scLfo = audioCtx.createOscillator();
      var scLfoG = audioCtx.createGain();
      sc1.type = 'sawtooth'; sc1.frequency.setValueAtTime(freq, startTime);
      sc2.type = 'triangle'; sc2.frequency.setValueAtTime(freq, startTime);
      sc3.type = 'sine'; sc3.frequency.setValueAtTime(freq * 0.5, startTime);
      scLfo.type = 'sine'; scLfo.frequency.setValueAtTime(5.1, startTime);
      scLfoG.gain.setValueAtTime(0, startTime);
      scLfoG.gain.linearRampToValueAtTime(freq * 0.0055, startTime + 0.18);
      scLfo.connect(scLfoG); scLfoG.connect(sc1.frequency); scLfoG.connect(sc2.frequency);
      var scg1 = audioCtx.createGain(); scg1.gain.value = 0.54;
      var scg2 = audioCtx.createGain(); scg2.gain.value = 0.26;
      var scg3 = audioCtx.createGain(); scg3.gain.value = 0.24;
      sc1.connect(scg1); scg1.connect(scLp);
      sc2.connect(scg2); scg2.connect(scLp);
      sc3.connect(scg3); scg3.connect(scLp);
      scLp.connect(vGain);
      var scAtk = duration < 0.18 ? 0.02 : 0.044;
      vGain.gain.setValueAtTime(0.0001, startTime);
      vGain.gain.linearRampToValueAtTime(0.22 * vel, startTime + scAtk);
      vGain.gain.setValueAtTime(0.19 * vel, startTime + Math.max(scAtk + 0.02, duration * 0.84));
      vGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.18);
      sc1.start(startTime); sc2.start(startTime); sc3.start(startTime); scLfo.start(startTime);
      sc1.stop(startTime + duration + 0.21); sc2.stop(startTime + duration + 0.21); sc3.stop(startTime + duration + 0.21); scLfo.stop(startTime + duration + 0.21);
      trackMelStops([sc1, sc2, sc3, scLfo], startTime + duration + 0.23);
      return;
    }

    if (timbre === 'altoSax') {
      var sxPeak = audioCtx.createBiquadFilter();
      sxPeak.type = 'peaking'; sxPeak.frequency.setValueAtTime(1150, startTime); sxPeak.Q.value = 2.0; sxPeak.gain.value = 4.0;
      var sxLp = audioCtx.createBiquadFilter();
      sxLp.type = 'lowpass'; sxLp.frequency.setValueAtTime(2900, startTime); sxLp.Q.value = 1.2;
      var sxCar = audioCtx.createOscillator();
      var sxMod = audioCtx.createOscillator();
      var sxModG = audioCtx.createGain();
      var sxLfo = audioCtx.createOscillator();
      var sxLfoG = audioCtx.createGain();
      sxCar.type = 'sawtooth'; sxCar.frequency.setValueAtTime(freq, startTime);
      sxCar.detune.setValueAtTime(-16, startTime);
      sxCar.detune.linearRampToValueAtTime(0, startTime + 0.028);
      sxMod.type = 'sine'; sxMod.frequency.setValueAtTime(freq, startTime);
      sxModG.gain.setValueAtTime(freq * 0.55 * vel, startTime);
      sxModG.gain.exponentialRampToValueAtTime(Math.max(0.5, freq * 0.18), startTime + 0.12);
      sxMod.connect(sxModG); sxModG.connect(sxCar.frequency);
      sxLfo.type = 'sine'; sxLfo.frequency.setValueAtTime(5.3, startTime);
      sxLfoG.gain.setValueAtTime(0, startTime);
      sxLfoG.gain.linearRampToValueAtTime(freq * 0.0055, startTime + 0.18);
      sxLfo.connect(sxLfoG); sxLfoG.connect(sxCar.frequency);
      sxCar.connect(sxPeak); sxPeak.connect(sxLp); sxLp.connect(vGain);
      var sxCh = null;
      if (nodes.noise) {
        sxCh = audioCtx.createBufferSource();
        sxCh.buffer = nodes.noise;
        var sxBp = audioCtx.createBiquadFilter();
        sxBp.type = 'bandpass'; sxBp.frequency.setValueAtTime(1900, startTime); sxBp.Q.value = 2.0;
        var sxCg = audioCtx.createGain();
        sxCg.gain.setValueAtTime(0.032 * vel, startTime);
        sxCg.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.028);
        sxCh.connect(sxBp); sxBp.connect(sxCg); sxCg.connect(vGain);
        disconnectOnEnded(sxCh, sxCg);
        sxCh.start(startTime); sxCh.stop(startTime + 0.036);
      }
      vGain.gain.setValueAtTime(0.0001, startTime);
      vGain.gain.linearRampToValueAtTime(0.22 * vel, startTime + 0.024);
      vGain.gain.setValueAtTime(0.18 * vel, startTime + Math.max(0.04, duration * 0.82));
      vGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.15);
      sxCar.start(startTime); sxMod.start(startTime); sxLfo.start(startTime);
      sxCar.stop(startTime + duration + 0.18); sxMod.stop(startTime + duration + 0.18); sxLfo.stop(startTime + duration + 0.18);
      var sxStops = [sxCar, sxMod, sxLfo];
      if (sxCh) sxStops.push(sxCh);
      trackMelStops(sxStops, startTime + duration + 0.20);
      return;
    }

    if (timbre === 'mutedTrumpet') {
      var mtBp = audioCtx.createBiquadFilter();
      mtBp.type = 'bandpass'; mtBp.frequency.setValueAtTime(2150, startTime); mtBp.Q.value = 3.5;
      var mtLp = audioCtx.createBiquadFilter();
      mtLp.type = 'lowpass'; mtLp.frequency.setValueAtTime(1350, startTime);
      var mtBus = audioCtx.createGain(); mtBus.gain.value = 1.0;
      var mt1 = audioCtx.createOscillator();
      var mt2 = audioCtx.createOscillator();
      mt1.type = 'sawtooth'; mt1.frequency.setValueAtTime(freq, startTime); mt1.detune.setValueAtTime(-4, startTime);
      mt2.type = 'sawtooth'; mt2.frequency.setValueAtTime(freq, startTime); mt2.detune.setValueAtTime(4, startTime);
      var mtg1 = audioCtx.createGain(); mtg1.gain.value = 0.44;
      var mtg2 = audioCtx.createGain(); mtg2.gain.value = 0.44;
      mt1.connect(mtg1); mtg1.connect(mtBus);
      mt2.connect(mtg2); mtg2.connect(mtBus);
      var mtBpg = audioCtx.createGain(); mtBpg.gain.value = 0.72;
      var mtLpg = audioCtx.createGain(); mtLpg.gain.value = 0.56;
      mtBus.connect(mtBp); mtBp.connect(mtBpg); mtBpg.connect(vGain);
      mtBus.connect(mtLp); mtLp.connect(mtLpg); mtLpg.connect(vGain);
      vGain.gain.setValueAtTime(0.0001, startTime);
      vGain.gain.linearRampToValueAtTime(0.21 * vel, startTime + 0.018);
      vGain.gain.setValueAtTime(0.17 * vel, startTime + Math.max(0.04, duration * 0.8));
      vGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.14);
      mt1.start(startTime); mt2.start(startTime);
      mt1.stop(startTime + duration + 0.17); mt2.stop(startTime + duration + 0.17);
      trackMelStops([mt1, mt2], startTime + duration + 0.19);
      return;
    }

    if (timbre === 'kalimba') {
      var klCar = audioCtx.createOscillator();
      var klHollow = audioCtx.createOscillator();
      var klTine = audioCtx.createOscillator();
      klCar.type = 'sine'; klCar.frequency.setValueAtTime(freq, startTime);
      klHollow.type = 'triangle'; klHollow.frequency.setValueAtTime(freq, startTime);
      klTine.type = 'sine'; klTine.frequency.setValueAtTime(Math.min(maxFreqLead, freq * 6.2), startTime);
      var klg1 = audioCtx.createGain(); klg1.gain.value = 0.82;
      var klg2 = audioCtx.createGain(); klg2.gain.value = 0.18;
      var klgT = audioCtx.createGain();
      klgT.gain.setValueAtTime(0.24 * vel, startTime);
      klgT.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.032);
      klCar.connect(klg1); klg1.connect(vGain);
      klHollow.connect(klg2); klg2.connect(vGain);
      klTine.connect(klgT); klgT.connect(vGain);
      var klClk = null;
      if (nodes.noise) {
        klClk = audioCtx.createBufferSource();
        klClk.buffer = nodes.noise;
        var klBp = audioCtx.createBiquadFilter();
        klBp.type = 'bandpass'; klBp.frequency.setValueAtTime(3100, startTime); klBp.Q.value = 2.0;
        var klCg = audioCtx.createGain();
        klCg.gain.setValueAtTime(0.04 * vel, startTime);
        klCg.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.01);
        klClk.connect(klBp); klBp.connect(klCg); klCg.connect(vGain);
        disconnectOnEnded(klClk, klCg);
        klClk.start(startTime); klClk.stop(startTime + 0.016);
      }
      var klEnd = Math.min(duration + 0.14, 0.52);
      vGain.gain.setValueAtTime(0.0001, startTime);
      vGain.gain.linearRampToValueAtTime(0.25 * vel, startTime + 0.004);
      vGain.gain.exponentialRampToValueAtTime(0.0001, startTime + klEnd);
      klCar.start(startTime); klHollow.start(startTime); klTine.start(startTime);
      klCar.stop(startTime + klEnd + 0.04); klHollow.stop(startTime + klEnd + 0.04); klTine.stop(startTime + 0.05);
      var klStops = [klCar, klHollow, klTine];
      if (klClk) klStops.push(klClk);
      trackMelStops(klStops, startTime + klEnd + 0.06);
      return;
    }

    if (timbre === 'chiptuneLead') {
      var chpLp = audioCtx.createBiquadFilter();
      chpLp.type = 'lowpass'; chpLp.frequency.setValueAtTime(Math.min(maxFreqLead, 4800), startTime); chpLp.Q.value = 1.1;
      var chp1 = audioCtx.createOscillator();
      var chp2 = audioCtx.createOscillator();
      var chpLfo = audioCtx.createOscillator();
      var chpLfoG = audioCtx.createGain();
      chp1.type = 'square'; chp1.frequency.setValueAtTime(freq, startTime);
      chp2.type = 'sawtooth'; chp2.frequency.setValueAtTime(freq, startTime); chp2.detune.setValueAtTime(5, startTime);
      chpLfo.type = 'sine'; chpLfo.frequency.setValueAtTime(3.4, startTime);
      chpLfoG.gain.value = 6.5;
      chpLfo.connect(chpLfoG); chpLfoG.connect(chp2.detune);
      var chpg1 = audioCtx.createGain(); chpg1.gain.value = 0.44;
      var chpg2 = audioCtx.createGain(); chpg2.gain.value = 0.28;
      chp1.connect(chpg1); chpg1.connect(chpLp);
      chp2.connect(chpg2); chpg2.connect(chpLp);
      chpLp.connect(vGain);
      vGain.gain.setValueAtTime(0.0001, startTime);
      vGain.gain.linearRampToValueAtTime(0.18 * vel, startTime + 0.004);
      vGain.gain.setValueAtTime(0.16 * vel, startTime + Math.max(0.04, duration * 0.85));
      vGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.09);
      chp1.start(startTime); chp2.start(startTime); chpLfo.start(startTime);
      chp1.stop(startTime + duration + 0.12); chp2.stop(startTime + duration + 0.12); chpLfo.stop(startTime + duration + 0.12);
      trackMelStops([chp1, chp2, chpLfo], startTime + duration + 0.14);
      return;
    }

    if (timbre === 'fluteLead') {
      var flLp = audioCtx.createBiquadFilter();
      flLp.type = 'lowpass'; flLp.frequency.setValueAtTime(3000, startTime);
      var fl1 = audioCtx.createOscillator();
      var fl2 = audioCtx.createOscillator();
      var flLfo = audioCtx.createOscillator();
      var flLfoG = audioCtx.createGain();
      fl1.type = 'sine'; fl1.frequency.setValueAtTime(freq, startTime);
      fl2.type = 'triangle'; fl2.frequency.setValueAtTime(freq * 2, startTime);
      flLfo.type = 'sine'; flLfo.frequency.setValueAtTime(5.2, startTime);
      flLfoG.gain.setValueAtTime(0, startTime);
      flLfoG.gain.linearRampToValueAtTime(freq * 0.0055, startTime + 0.16);
      flLfo.connect(flLfoG); flLfoG.connect(fl1.frequency);
      var flg1 = audioCtx.createGain(); flg1.gain.value = 0.78;
      var flg2 = audioCtx.createGain(); flg2.gain.value = 0.10;
      fl1.connect(flg1); flg1.connect(flLp);
      fl2.connect(flg2); flg2.connect(flLp);
      if (nodes.noise) {
        var flBr = audioCtx.createBufferSource();
        flBr.buffer = nodes.noise;
        var flBp = audioCtx.createBiquadFilter();
        flBp.type = 'bandpass'; flBp.frequency.setValueAtTime(Math.min(4000, freq * 2), startTime); flBp.Q.value = 2.4;
        var flBg = audioCtx.createGain();
        flBg.gain.setValueAtTime(0.04 * vel, startTime);
        flBg.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.045);
        flBr.connect(flBp); flBp.connect(flBg); flBg.connect(flLp);
        disconnectOnEnded(flBr, flBg);
        flBr.start(startTime); flBr.stop(startTime + 0.055);
      }
      flLp.connect(vGain);
      vGain.gain.setValueAtTime(0.0001, startTime);
      vGain.gain.linearRampToValueAtTime(0.22 * vel, startTime + 0.038);
      vGain.gain.setValueAtTime(0.18 * vel, startTime + Math.max(0.05, duration * 0.82));
      vGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.16);
      fl1.start(startTime); fl2.start(startTime); flLfo.start(startTime);
      fl1.stop(startTime + duration + 0.19); fl2.stop(startTime + duration + 0.19); flLfo.stop(startTime + duration + 0.19);
      trackMelStops([fl1, fl2, flLfo], startTime + duration + 0.22);
      return;
    }

    if (timbre === 'electricLead') {
      var elShaper = audioCtx.createWaveShaper();
      elShaper.curve = createSoftClipCurve(audioCtx);
      var elLp = audioCtx.createBiquadFilter();
      elLp.type = 'lowpass'; elLp.frequency.setValueAtTime(2600, startTime); elLp.Q.value = 1.6;
      var el1 = audioCtx.createOscillator();
      var el2 = audioCtx.createOscillator();
      el1.type = 'sawtooth'; el1.frequency.setValueAtTime(freq, startTime); el1.detune.setValueAtTime(-5, startTime);
      el2.type = 'square'; el2.frequency.setValueAtTime(freq, startTime); el2.detune.setValueAtTime(5, startTime);
      var elg1 = audioCtx.createGain(); elg1.gain.value = 0.45;
      var elg2 = audioCtx.createGain(); elg2.gain.value = 0.30;
      el1.connect(elg1); elg1.connect(elShaper);
      el2.connect(elg2); elg2.connect(elShaper);
      elShaper.connect(elLp); elLp.connect(vGain);
      vGain.gain.setValueAtTime(0.0001, startTime);
      vGain.gain.linearRampToValueAtTime(0.18 * vel, startTime + 0.01);
      vGain.gain.setValueAtTime(0.15 * vel, startTime + Math.max(0.04, duration * 0.8));
      vGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.16);
      el1.start(startTime); el2.start(startTime);
      el1.stop(startTime + duration + 0.19); el2.stop(startTime + duration + 0.19);
      trackMelStops([el1, el2], startTime + duration + 0.22);
      return;
    }

    if (timbre === 'marimba') {
      var mCar = audioCtx.createOscillator();
      var mBar = audioCtx.createOscillator();
      mCar.type = 'sine'; mCar.frequency.setValueAtTime(freq, startTime);
      mBar.type = 'sine'; mBar.frequency.setValueAtTime(freq * 4, startTime);
      var mg1 = audioCtx.createGain(); mg1.gain.value = 0.85;
      var mg2 = audioCtx.createGain();
      mg2.gain.setValueAtTime(0.32, startTime);
      mg2.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.045);
      mCar.connect(mg1); mg1.connect(vGain);
      mBar.connect(mg2); mg2.connect(vGain);
      var mEnd = Math.min(duration + 0.08, 0.34);
      vGain.gain.setValueAtTime(0.0001, startTime);
      vGain.gain.linearRampToValueAtTime(0.25 * vel, startTime + 0.003);
      vGain.gain.exponentialRampToValueAtTime(0.0001, startTime + mEnd);
      mCar.start(startTime); mBar.start(startTime);
      mCar.stop(startTime + mEnd + 0.04); mBar.stop(startTime + 0.06);
      trackMelStops([mCar], startTime + mEnd + 0.06);
      return;
    }

    if (timbre === 'subPluck') {
      var spLp = audioCtx.createBiquadFilter();
      spLp.type = 'lowpass'; spLp.Q.value = 3.0;
      spLp.frequency.setValueAtTime(3200, startTime);
      spLp.frequency.exponentialRampToValueAtTime(280, startTime + 0.095);
      var sp1 = audioCtx.createOscillator();
      var sp2 = audioCtx.createOscillator();
      var sp3 = audioCtx.createOscillator();
      sp1.type = 'triangle'; sp1.frequency.setValueAtTime(freq, startTime);
      sp2.type = 'sine'; sp2.frequency.setValueAtTime(freq * 0.5, startTime);
      sp3.type = 'sawtooth'; sp3.frequency.setValueAtTime(freq, startTime);
      var spg1 = audioCtx.createGain(); spg1.gain.value = 0.62;
      var spg2 = audioCtx.createGain(); spg2.gain.value = 0.28;
      var spg3 = audioCtx.createGain(); spg3.gain.value = 0.22;
      sp1.connect(spg1); spg1.connect(spLp);
      sp2.connect(spg2); spg2.connect(spLp);
      sp3.connect(spg3); spg3.connect(spLp);
      spLp.connect(vGain);
      var spEnd = Math.min(duration + 0.08, 0.28);
      vGain.gain.setValueAtTime(0.0001, startTime);
      vGain.gain.linearRampToValueAtTime(0.22 * vel, startTime + 0.004);
      vGain.gain.exponentialRampToValueAtTime(0.0001, startTime + spEnd);
      sp1.start(startTime); sp2.start(startTime); sp3.start(startTime);
      sp1.stop(startTime + spEnd + 0.04); sp2.stop(startTime + spEnd + 0.04); sp3.stop(startTime + spEnd + 0.04);
      trackMelStops([sp1, sp2, sp3], startTime + spEnd + 0.06);
      return;
    }

    if (timbre === 'bellPluck') {
      var carrier = audioCtx.createOscillator();
      var mod = audioCtx.createOscillator();
      var modGain = audioCtx.createGain();
      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(freq, startTime);
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 2, startTime);
      modGain.gain.setValueAtTime(freq * 1.15 * vel, startTime);
      modGain.gain.exponentialRampToValueAtTime(1, startTime + Math.min(0.24, duration * 0.65));
      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(vGain);

      vGain.gain.setValueAtTime(0.0001, startTime);
      vGain.gain.linearRampToValueAtTime(0.24 * vel, startTime + 0.004);
      vGain.gain.exponentialRampToValueAtTime(0.05 * vel, startTime + Math.max(0.08, duration * 0.7));
      vGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.18);

      carrier.start(startTime);
      mod.start(startTime);
      carrier.stop(startTime + duration + 0.22);
      mod.stop(startTime + duration + 0.22);
      trackMelStops([carrier, mod], startTime + duration + 0.24);
      return;
    }

    if (timbre === 'sawLead') {
      var sFilter = audioCtx.createBiquadFilter();
      sFilter.type = 'lowpass';
      sFilter.Q.value = 2.6;
      sFilter.frequency.setValueAtTime(3800, startTime);
      sFilter.frequency.exponentialRampToValueAtTime(1100, startTime + Math.max(0.1, duration));
      var oA = audioCtx.createOscillator();
      var oB = audioCtx.createOscillator();
      oA.type = 'sawtooth';
      oA.frequency.setValueAtTime(freq, startTime);
      oA.detune.setValueAtTime(-7, startTime);
      oB.type = 'sawtooth';
      oB.frequency.setValueAtTime(freq, startTime);
      oB.detune.setValueAtTime(7, startTime);
      var gA = audioCtx.createGain(); gA.gain.value = 0.44;
      var gB = audioCtx.createGain(); gB.gain.value = 0.44;
      oA.connect(gA); gA.connect(sFilter);
      oB.connect(gB); gB.connect(sFilter);
      sFilter.connect(vGain);

      vGain.gain.setValueAtTime(0.0001, startTime);
      vGain.gain.linearRampToValueAtTime(0.20 * vel, startTime + 0.015);
      vGain.gain.setValueAtTime(0.17 * vel, startTime + Math.max(0.05, duration * 0.8));
      vGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.14);
      oA.start(startTime); oB.start(startTime);
      oA.stop(startTime + duration + 0.16); oB.stop(startTime + duration + 0.16);
      trackMelStops([oA, oB], startTime + duration + 0.18);
      return;
    }

    var osc1 = audioCtx.createOscillator();
    var osc2 = audioCtx.createOscillator();
    var lfo = audioCtx.createOscillator();
    var lfoGain = audioCtx.createGain();
    var filter = audioCtx.createBiquadFilter();

    osc1.type = timbre === 'whistle' ? 'sine' : 'triangle';
    osc1.frequency.setValueAtTime(freq, startTime);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, startTime);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.4, startTime);
    lfoGain.gain.setValueAtTime(0, startTime);
    lfoGain.gain.linearRampToValueAtTime(freq * (timbre === 'whistle' ? 0.007 : 0.0045), startTime + 0.24);
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(timbre === 'whistle' ? 2800 : 3400, startTime);
    filter.frequency.exponentialRampToValueAtTime(1400, startTime + Math.max(0.12, duration));

    var g1 = audioCtx.createGain(); g1.gain.value = timbre === 'whistle' ? 0.85 : 0.78;
    var g2 = audioCtx.createGain(); g2.gain.value = timbre === 'whistle' ? 0.12 : 0.16;

    osc1.connect(g1); g1.connect(filter);
    osc2.connect(g2); g2.connect(filter);
    filter.connect(vGain);

    vGain.gain.setValueAtTime(0.0001, startTime);
    vGain.gain.linearRampToValueAtTime(0.24 * vel, startTime + (timbre === 'whistle' ? 0.032 : 0.012));
    vGain.gain.exponentialRampToValueAtTime(0.13 * vel, startTime + Math.max(0.05, duration * 0.75));
    vGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.14);

    osc1.start(startTime);
    osc2.start(startTime);
    lfo.start(startTime);
    osc1.stop(startTime + duration + 0.16);
    osc2.stop(startTime + duration + 0.16);
    lfo.stop(startTime + duration + 0.16);
    trackMelStops([osc1, osc2, lfo], startTime + duration + 0.18);
  }

  function scheduleDrumHit(audioCtx, destNode, type, time, gainScale, drumKit) {
    var nodes = getRoutingNodes(audioCtx, destNode);
    var scale = gainScale || 1.0;
    var kit = drumKit || settings.drumKit || 'studio';
    var is808 = kit === 'tr808';
    var isVintage = kit === 'vintage';
    var isBrush = kit === 'brush';
    var isNeoSoul = kit === 'neoSoul';
    var isLinn80s = kit === 'linn80s';

    if (type === 'clickHi' || type === 'clickLo') {
      var cOsc = audioCtx.createOscillator();
      var cGain = audioCtx.createGain();
      cOsc.type = 'sine';
      cOsc.frequency.setValueAtTime(type === 'clickHi' ? 1400 : 920, time);
      cGain.gain.setValueAtTime(0.16 * scale, time);
      cGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.035);
      cOsc.connect(cGain);
      cGain.connect(nodes.dry);
      disconnectOnEnded(cOsc, cGain);
      cOsc.start(time);
      cOsc.stop(time + 0.04);
      return;
    }

    if (type === 'kick808' || (type === 'kick' && is808)) {
      var k8Osc = audioCtx.createOscillator();
      var k8Gain = audioCtx.createGain();
      k8Osc.type = 'sine';
      k8Osc.frequency.setValueAtTime(160, time);
      k8Osc.frequency.exponentialRampToValueAtTime(52, time + 0.03);
      k8Osc.frequency.exponentialRampToValueAtTime(41, time + 0.42);
      k8Gain.gain.setValueAtTime(0.42 * scale, time);
      k8Gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.44);
      k8Osc.connect(k8Gain);
      k8Gain.connect(nodes.dry);
      disconnectOnEnded(k8Osc, k8Gain);
      k8Osc.start(time);
      k8Osc.stop(time + 0.46);
      return;
    }

    if (type === 'kick') {
      var kOsc = audioCtx.createOscillator();
      var kGain = audioCtx.createGain();
      kOsc.type = 'sine';
      kOsc.frequency.setValueAtTime(isNeoSoul ? 104 : (isLinn80s ? 152 : (isVintage ? 118 : (isBrush ? 98 : 135))), time);
      kOsc.frequency.exponentialRampToValueAtTime(isNeoSoul ? 43 : (isLinn80s ? 47 : (isVintage ? 48 : 46)), time + 0.11);
      kGain.gain.setValueAtTime((isBrush ? 0.36 : (isNeoSoul ? 0.42 : 0.45)) * scale, time);
      kGain.gain.exponentialRampToValueAtTime(0.0001, time + (isBrush ? 0.16 : (isNeoSoul ? 0.19 : (isLinn80s ? 0.26 : 0.22))));
      kOsc.connect(kGain);
      kGain.connect(nodes.dry);
      disconnectOnEnded(kOsc, kGain);
      kOsc.start(time);
      kOsc.stop(time + 0.28);
      return;
    }

    if (type === 'clap') {
      if (!nodes.noise) return;
      var clSrc = audioCtx.createBufferSource();
      clSrc.buffer = nodes.noise;
      var clBp = audioCtx.createBiquadFilter();
      clBp.type = 'bandpass';
      clBp.frequency.setValueAtTime(1250, time);
      clBp.Q.value = 1.6;
      var clGain = audioCtx.createGain();
      var peakC = 0.25 * scale;
      clGain.gain.setValueAtTime(peakC, time);
      clGain.gain.exponentialRampToValueAtTime(0.015 * scale, time + 0.009);
      clGain.gain.setValueAtTime(peakC * 0.9, time + 0.011);
      clGain.gain.exponentialRampToValueAtTime(0.015 * scale, time + 0.020);
      clGain.gain.setValueAtTime(peakC * 0.85, time + 0.022);
      clGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.17);
      clSrc.connect(clBp);
      clBp.connect(clGain);
      clGain.connect(nodes.dry);
      var cw = null;
      if (nodes.wet && nodes.wet !== nodes.dry) {
        if (nodes.wetClap) {
          clGain.connect(nodes.wetClap);
        } else {
          cw = audioCtx.createGain(); cw.gain.value = 0.18;
          clGain.connect(cw); cw.connect(nodes.wet);
        }
      }
      disconnectOnEnded(clSrc, clGain, cw);
      clSrc.start(time);
      clSrc.stop(time + 0.19);
      return;
    }

    if (type === 'snare' || type === 'rim') {
      if (nodes.noise) {
        var nSrc = audioCtx.createBufferSource();
        nSrc.buffer = nodes.noise;
        var bp = audioCtx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(type === 'rim' ? 1700 : (isLinn80s ? 1650 : (isNeoSoul ? 1950 : (isVintage ? 1750 : (isBrush ? 2400 : 2100)))), time);
        bp.Q.value = type === 'rim' ? 2.6 : (isBrush ? 0.7 : (isNeoSoul ? 1.4 : (isLinn80s ? 0.85 : 1.0)));
        var nGain = audioCtx.createGain();
        var nPeak = (type === 'rim' ? 0.15 : (isLinn80s ? 0.26 : (isBrush ? 0.14 : 0.22))) * scale;
        nGain.gain.setValueAtTime(nPeak, time);
        if (isLinn80s && type === 'snare') {
          nGain.gain.setValueAtTime(nPeak * 0.72, time + 0.08);
          nGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.21);
        } else {
          nGain.gain.exponentialRampToValueAtTime(0.0001, time + (type === 'rim' ? 0.065 : (isNeoSoul ? 0.095 : (isBrush ? 0.18 : 0.14))));
        }
        nSrc.connect(bp);
        bp.connect(nGain);
        nGain.connect(nodes.dry);
        var snW = null;
        if (isLinn80s && type === 'snare' && nodes.wet && nodes.wet !== nodes.dry) {
          if (nodes.wetClap) {
            nGain.connect(nodes.wetClap);
          } else {
            snW = audioCtx.createGain(); snW.gain.value = 0.22;
            nGain.connect(snW); snW.connect(nodes.wet);
          }
        }
        disconnectOnEnded(nSrc, nGain, snW);
        nSrc.start(time);
        nSrc.stop(time + 0.23);
      }
      if (!isBrush || type === 'rim') {
        var sOsc = audioCtx.createOscillator();
        var sGain = audioCtx.createGain();
        sOsc.type = 'triangle';
        sOsc.frequency.setValueAtTime(type === 'rim' ? 420 : (isLinn80s ? 195 : (is808 ? 205 : 185)), time);
        sOsc.frequency.exponentialRampToValueAtTime(isLinn80s ? 105 : 110, time + 0.06);
        sGain.gain.setValueAtTime((type === 'rim' ? 0.11 : (isLinn80s ? 0.21 : 0.16)) * scale, time);
        sGain.gain.exponentialRampToValueAtTime(0.0001, time + (isLinn80s ? 0.11 : 0.08));
        sOsc.connect(sGain);
        sGain.connect(nodes.dry);
        disconnectOnEnded(sOsc, sGain);
        sOsc.start(time);
        sOsc.stop(time + 0.12);
      }
      return;
    }

    if (type === 'hat' || type === 'openHat') {
      if (!nodes.noise) return;
      if (type === 'hat' && openHatStateMap && openHatStateMap.has(audioCtx)) {
        var ohState = openHatStateMap.get(audioCtx);
        if (ohState && time > ohState.startTime && time < ohState.endTime) {
          try {
            var elapsed = time - ohState.startTime;
            var durOh = ohState.endTime - ohState.startTime;
            var valAtChoke = Math.max(0.0002, ohState.peak * Math.pow(0.0001 / ohState.peak, elapsed / durOh));
            ohState.gainNode.gain.cancelScheduledValues(time);
            ohState.gainNode.gain.setValueAtTime(valAtChoke, time);
            ohState.gainNode.gain.exponentialRampToValueAtTime(0.0001, time + 0.015);
          } catch (e) {}
        }
      }
      var hSrc = audioCtx.createBufferSource();
      hSrc.buffer = nodes.noise;
      var hp = audioCtx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(type === 'openHat' ? 6400 : (isNeoSoul ? 5200 : (isLinn80s ? 7200 : (isVintage ? 5800 : 6800))), time);
      var hGain = audioCtx.createGain();
      var peakH = (type === 'openHat' ? 0.11 : (isBrush ? 0.065 : (isNeoSoul ? 0.075 : 0.09))) * scale;
      var decayH = type === 'openHat' ? (isNeoSoul ? 0.26 : 0.34) : (isNeoSoul ? 0.038 : 0.045);
      hGain.gain.setValueAtTime(peakH, time);
      hGain.gain.exponentialRampToValueAtTime(0.0001, time + decayH);
      hSrc.connect(hp);
      hp.connect(hGain);
      hGain.connect(nodes.dry);
      disconnectOnEnded(hSrc, hGain);
      hSrc.start(time);
      hSrc.stop(time + decayH + 0.02);
      if (type === 'openHat' && openHatStateMap) {
        openHatStateMap.set(audioCtx, {
          gainNode: hGain,
          peak: peakH,
          startTime: time,
          endTime: time + decayH
        });
      }
      return;
    }

    if (type === 'shaker') {
      if (!nodes.noise) return;
      var shSrc = audioCtx.createBufferSource();
      shSrc.buffer = nodes.noise;
      var shBp = audioCtx.createBiquadFilter();
      shBp.type = 'bandpass';
      shBp.frequency.setValueAtTime(5800, time);
      shBp.Q.value = 2.2;
      var shGain = audioCtx.createGain();
      shGain.gain.setValueAtTime(0.0001, time);
      shGain.gain.linearRampToValueAtTime(0.085 * scale, time + 0.014);
      shGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.062);
      shSrc.connect(shBp); shBp.connect(shGain); shGain.connect(nodes.dry);
      disconnectOnEnded(shSrc, shGain);
      shSrc.start(time); shSrc.stop(time + 0.075);
      return;
    }

    if (type === 'tomHi' || type === 'tomLo') {
      var tmOsc = audioCtx.createOscillator();
      var tmGain = audioCtx.createGain();
      tmOsc.type = 'sine';
      var f0 = type === 'tomHi' ? (isLinn80s ? 240 : 210) : (isLinn80s ? 165 : 142);
      var f1 = type === 'tomHi' ? (isLinn80s ? 110 : 125) : (isLinn80s ? 74 : 82);
      tmOsc.frequency.setValueAtTime(f0, time);
      tmOsc.frequency.exponentialRampToValueAtTime(f1, time + 0.15);
      tmGain.gain.setValueAtTime(0.30 * scale, time);
      tmGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.17);
      tmOsc.connect(tmGain); tmGain.connect(nodes.dry);
      disconnectOnEnded(tmOsc, tmGain);
      tmOsc.start(time); tmOsc.stop(time + 0.18);
      return;
    }

    if (type === 'clave') {
      var clv1 = audioCtx.createOscillator();
      var clv2 = audioCtx.createOscillator();
      clv1.type = 'sine'; clv1.frequency.setValueAtTime(2480, time);
      clv2.type = 'triangle'; clv2.frequency.setValueAtTime(1240, time);
      var cg1 = audioCtx.createGain(); cg1.gain.value = 0.85;
      var cg2 = audioCtx.createGain(); cg2.gain.value = 0.15;
      var clvG = audioCtx.createGain();
      clvG.gain.setValueAtTime(0.20 * scale, time);
      clvG.gain.exponentialRampToValueAtTime(0.0001, time + 0.038);
      clv1.connect(cg1); cg1.connect(clvG);
      clv2.connect(cg2); cg2.connect(clvG);
      clvG.connect(nodes.dry);
      disconnectOnEnded(clv1, clvG);
      clv1.start(time); clv2.start(time);
      clv1.stop(time + 0.045); clv2.stop(time + 0.045);
    }
  }

  function resolveStepDrumEvents(groove, stepInBar, customPattern, drumKit) {
    var evs = [];
    var s = ((stepInBar % 16) + 16) % 16;
    if (!groove || groove === 'off' || groove === 'chordsOnly' || groove === 'none') return evs;
    if (groove === 'click') {
      if (s === 0) evs.push({ type: 'clickHi', gain: 1.0, midi: 37, vel: 105, len: 70 });
      else if (s % 4 === 0) evs.push({ type: 'clickLo', gain: 0.85, midi: 37, vel: 75, len: 70 });
      return evs;
    }
    var preset = (groove && groove !== 'custom' && GROOVE_PRESETS[groove]) ? GROOVE_PRESETS[groove] : null;
    var kit = drumKit || (preset && preset.kit) || settings.drumKit || 'studio';
    var grid = (!preset && customPattern)
      ? getCachedBeatGrid(customPattern)
      : (preset ? preset._grid : (customPattern ? getCachedBeatGrid(customPattern) : GROOVE_PRESETS.pop._grid));

    var kCode = grid[0][s] || 0;
    if (kCode > 0) {
      var isSubKick = kCode === 3 || kit === 'tr808' || (preset && preset.kickType === 'kick808');
      var kGain = kCode === 2 ? 1.04 : (kCode === 3 ? 0.96 : 0.84);
      evs.push({
        type: isSubKick ? 'kick808' : 'kick',
        gain: kGain,
        midi: isSubKick ? 35 : 36,
        vel: Math.round(kGain * 102),
        len: 100
      });
    }
    var snCode = grid[1][s] || 0;
    if (snCode > 0) {
      var useClap = snCode === 3;
      var snGain = snCode === 2 ? 1.0 : (useClap ? 0.84 : 0.78);
      evs.push({
        type: useClap ? 'clap' : 'snare',
        gain: snGain,
        midi: useClap ? 39 : (kit === 'tr808' ? 40 : 38),
        vel: Math.round(snGain * 100),
        len: 100
      });
    }
    var htCode = grid[2][s] || 0;
    if (htCode > 0) {
      var isOpen = htCode === 3;
      var htGain = htCode === 2 ? 0.88 : (isOpen ? 0.82 : 0.52);
      evs.push({
        type: isOpen ? 'openHat' : 'hat',
        gain: htGain,
        midi: isOpen ? 46 : 42,
        vel: Math.round(htGain * 96),
        len: isOpen ? 220 : 70,
        isOpenHat: isOpen
      });
    }
    var prCode = grid[3][s] || 0;
    if (prCode === 1) {
      evs.push({ type: 'shaker', gain: 0.68, midi: 70, vel: 72, len: 70 });
    } else if (prCode === 2) {
      evs.push({ type: 'rim', gain: 0.84, midi: 37, vel: 86, len: 80 });
    } else if (prCode === 3) {
      evs.push({ type: 'clave', gain: 0.78, midi: 75, vel: 84, len: 70 });
    }
    return evs;
  }

  function scheduleDrumStep(audioCtx, destNode, groove, stepInBar, time, customPattern, drumKit) {
    var evs = resolveStepDrumEvents(groove, stepInBar, customPattern, drumKit);
    var kit = drumKit || (groove !== 'custom' && GROOVE_PRESETS[groove] ? GROOVE_PRESETS[groove].kit : null) || settings.drumKit || 'studio';
    for (var i = 0; i < evs.length; i++) {
      scheduleDrumHit(audioCtx, destNode, evs[i].type, time, evs[i].gain, kit);
    }
  }

  function scheduleDrumFillStep(audioCtx, destNode, fillSubStep, time, drumKit) {
    if (fillSubStep === 0) {
      scheduleDrumHit(audioCtx, destNode, 'snare', time, 0.65, drumKit);
    } else if (fillSubStep === 1) {
      scheduleDrumHit(audioCtx, destNode, 'tomHi', time, 0.92, drumKit);
    } else if (fillSubStep === 2) {
      scheduleDrumHit(audioCtx, destNode, 'tomLo', time, 0.96, drumKit);
    } else if (fillSubStep === 3) {
      scheduleDrumHit(audioCtx, destNode, 'snare', time, 0.98, drumKit);
      scheduleDrumHit(audioCtx, destNode, 'openHat', time, 0.85, drumKit);
    }
  }

  function playGuitarPluck(midiNote, duration, vel, delaySec) {
    var audioCtx = ensureContext();
    if (!audioCtx || typeof midiNote !== 'number' || !Number.isFinite(midiNote)) return;
    var offset = Math.max(0, Number(delaySec) || 0);
    var scheduleFn = function () {
      var nodes = getRoutingNodes(audioCtx, null);
      scheduleSingleNoteVoice(audioCtx, nodes, midiNote, audioCtx.currentTime + 0.014 + offset, duration || 0.72, 'guitar', vel || 0.88, activeSingleChordVoices, false);
    };
    if (audioCtx.state !== 'running') {
      audioCtx.resume().then(function () {
        lastUnlockBlocked = false;
        notifyAudioState();
        scheduleFn();
      }).catch(function () {
        lastUnlockBlocked = true;
        notifyAudioState();
      });
      return;
    }
    scheduleFn();
  }

  function playDrumHit(type, drumKit, vel) {
    var audioCtx = ensureContext();
    if (!audioCtx) return;
    var hitFn = function () {
      scheduleDrumHit(audioCtx, null, type || 'kick', audioCtx.currentTime + 0.012, vel || 0.95, drumKit || settings.drumKit);
    };
    if (audioCtx.state !== 'running') {
      audioCtx.resume().then(function () {
        lastUnlockBlocked = false;
        notifyAudioState();
        hitFn();
      }).catch(function () {
        lastUnlockBlocked = true;
        notifyAudioState();
      });
      return;
    }
    hitFn();
  }

  function triggerLiveFill() {
    var audioCtx = ensureContext();
    if (!audioCtx) return false;
    if (transport.isPlaying) {
      transport.queueFill = true;
      return 'queued';
    }
    var fillFn = function () {
      var stepDur = (60 / transport.bpm) / 4;
      var t0 = audioCtx.currentTime + 0.016;
      for (var f = 0; f < 4; f++) {
        scheduleDrumFillStep(audioCtx, null, f, t0 + f * stepDur, settings.drumKit);
      }
    };
    if (audioCtx.state !== 'running') {
      audioCtx.resume().then(fillFn).catch(function () {});
    } else {
      fillFn();
    }
    return 'played';
  }

  function playChord(midiNotes, options) {
    var audioCtx = ensureContext();
    if (!audioCtx || !midiNotes || !midiNotes.length) return;
    options = options || {};
    var reqId = ++singleChordReqId;
    var playNow = function () {
      if (reqId !== singleChordReqId) return;
      var now = audioCtx.currentTime;
      fadeOutVoiceList(activeSingleChordVoices, now);
      scheduleChordVoices(audioCtx, null, midiNotes, now + 0.016, options.duration || 1.35, {
        instrument: options.instrument || settings.instrument,
        playStyle: options.playStyle || settings.playStyle,
        trackSingleVoices: true
      });
    };
    if (audioCtx.state !== 'running') {
      audioCtx.resume().then(function () {
        lastUnlockBlocked = false;
        primeSilentBuffer(audioCtx);
        notifyAudioState();
        playNow();
      }).catch(function () {
        lastUnlockBlocked = true;
        notifyAudioState();
      });
      return;
    }
    playNow();
  }

  function playMelodyNote(midiNote, duration, timbreOverride) {
    var audioCtx = ensureContext();
    if (!audioCtx || typeof midiNote !== 'number' || !Number.isFinite(midiNote)) return;
    var melFn = function () {
      scheduleMelodyNote(audioCtx, null, midiNote, audioCtx.currentTime + 0.014, duration || 0.42, 0.85, timbreOverride || settings.leadTimbre);
    };
    if (audioCtx.state !== 'running') {
      audioCtx.resume().then(function () {
        lastUnlockBlocked = false;
        notifyAudioState();
        melFn();
      }).catch(function () {
        lastUnlockBlocked = true;
        notifyAudioState();
      });
      return;
    }
    melFn();
  }

  function clearUiTimers() {
    for (var i = 0; i < transport.uiTimers.length; i++) {
      clearTimeout(transport.uiTimers[i]);
    }
    transport.uiTimers = [];
  }

  function schedulerTick() {
    if (!transport.isPlaying || !ctx) return;
    if (ctx.state !== 'running') return;
    var plan = transport.planGetter ? transport.planGetter() : null;
    if (!plan || !plan.chords || plan.chords.length === 0) {
      stopLoop();
      return;
    }

    var totalChords = plan.chords.length;
    var Theory = NS.Theory;
    var layout = (Theory && Theory.getChordStepLayout)
      ? Theory.getChordStepLayout(totalChords, plan.chordBeats)
      : null;
    var totalSteps = layout ? layout.totalSixteenthSteps : totalChords * 16;
    var secPerSixteenth = (60 / transport.bpm) / 4;
    var lookaheadSec = 0.18;

    if (transport.nextStepTime < ctx.currentTime - 0.15) {
      transport.nextStepTime = ctx.currentTime + 0.02;
    }

    while (transport.nextStepTime < ctx.currentTime + lookaheadSec) {
      var stepIndex = transport.currentStep % totalSteps;
      var chordIdx = 0;
      var offsetInChord = 0;
      var itemStartSixteenth = 0;
      var chordBeats = 4;
      var chordSixteenths = 16;

      if (layout) {
        for (var li = 0; li < layout.items.length; li++) {
          var item = layout.items[li];
          if (stepIndex >= item.startSixteenth && stepIndex < item.endSixteenth) {
            chordIdx = li;
            offsetInChord = stepIndex - item.startSixteenth;
            itemStartSixteenth = item.startSixteenth;
            chordBeats = item.beats;
            chordSixteenths = item.sixteenthSteps;
            break;
          }
        }
      } else {
        chordIdx = Math.floor(stepIndex / 16);
        offsetInChord = stepIndex % 16;
        itemStartSixteenth = chordIdx * 16;
      }

      var stepInBar = (itemStartSixteenth + offsetInChord) % 16;
      var barIdx = Math.floor(stepIndex / 16);
      var stepTime = transport.nextStepTime;
      var isDrumsOnlyPlan = Boolean(plan.drumsOnly);
      var slotStyle = (plan.slotStyles && plan.slotStyles[chordIdx]) ? plan.slotStyles[chordIdx] : null;
      var stepInst = (slotStyle && slotStyle.instrument) ? slotStyle.instrument : settings.instrument;
      var stepPlayStyle = (slotStyle && slotStyle.playStyle) ? slotStyle.playStyle : settings.playStyle;
      var stepBassFeel = (slotStyle && slotStyle.bassFeel) ? slotStyle.bassFeel : settings.bassFeel;
      var stepGroove = (slotStyle && slotStyle.groove) ? slotStyle.groove : settings.groove;
      var stepKit = (slotStyle && slotStyle.drumKit) ? slotStyle.drumKit : settings.drumKit;
      var stepCustomPat = (slotStyle && slotStyle.beatPattern) ? slotStyle.beatPattern : settings.beatPattern;
      var rawSwing = (slotStyle && typeof slotStyle.swing === 'number')
        ? slotStyle.swing
        : (typeof settings.swing === 'number' ? settings.swing : getDefaultSwingForGroove(stepGroove));
      var effectiveSwing = Math.max(0, Math.min(65, Number(rawSwing) || 0));
      var swingOffsetSec = (stepInBar % 2 === 1) ? (effectiveSwing / 100) * 0.45 * secPerSixteenth : 0;

      // Schedule chord at start of chord slot using exact BPM grid duration
      try {
        if (!isDrumsOnlyPlan && offsetInChord === 0) {
          var slotDur = secPerSixteenth * chordSixteenths;
          var chordVoicing = plan.chords[chordIdx];
          var nextVoicing = plan.chords[(chordIdx + 1) % totalChords];
          if (chordVoicing && chordVoicing.length > 0) {
            scheduleChordVoices(ctx, null, chordVoicing, stepTime, slotDur, {
              instrument: stepInst,
              playStyle: stepPlayStyle,
              bassFeel: stepBassFeel,
              beats: chordBeats,
              swing: effectiveSwing,
              pedalMidi: (slotStyle && typeof slotStyle.pedalMidi === 'number') ? slotStyle.pedalMidi : plan.pedalMidi,
              nextBassMidi: (nextVoicing && nextVoicing.length) ? nextVoicing[0] : chordVoicing[0],
              muteBass: slotStyle && typeof slotStyle.muteBass === 'boolean' ? slotStyle.muteBass : undefined,
              muteChords: slotStyle && typeof slotStyle.muteChords === 'boolean' ? slotStyle.muteChords : undefined,
              trackSingleVoices: false
            });
          }
        }

        // Schedule backing drums (or 1-beat fill on transitions / every 4 bars / live trigger)
        var allowDrumsNow = isDrumsOnlyPlan || !settings.muteDrums;
        if (allowDrumsNow && stepGroove && stepGroove !== 'off' && stepGroove !== 'chordsOnly' && stepGroove !== 'none') {
          var fillFreq = (slotStyle && slotStyle.fillFrequency) || settings.fillFrequency || 'transitions';
          var periodicFill = (fillFreq === 'every4' && barIdx % 4 === 3 && stepInBar >= 12) ||
            (fillFreq === 'every2' && barIdx % 2 === 1 && stepInBar >= 12);
          var transitionFill = Boolean(fillFreq !== 'off' && slotStyle && slotStyle.fillAtEnd && offsetInChord >= chordSixteenths - 4);
          var liveFillSlot = Boolean(transport.queueFill && stepInBar >= 12);
          var isFillSlot = stepGroove !== 'click' && (liveFillSlot || transitionFill || periodicFill);
          var drumTime = stepTime + swingOffsetSec;
          if (isFillSlot) {
            var subFill = liveFillSlot || periodicFill ? (stepInBar - 12) : (offsetInChord - (chordSixteenths - 4));
            scheduleDrumFillStep(ctx, null, subFill, drumTime, stepKit);
            if (liveFillSlot && stepInBar === 15) transport.queueFill = false;
          } else {
            scheduleDrumStep(ctx, null, stepGroove, stepInBar, drumTime, stepCustomPat, stepKit);
          }
        }

        // Schedule melody notes (melody steps are 8th notes -> trigger when stepIndex % 2 === 0)
        var melStep = Math.floor(stepIndex / 2);
        if (!isDrumsOnlyPlan && !settings.muteMelody && stepIndex % 2 === 0 && plan.melodyNotes && plan.melodyNotes.length > 0) {
          for (var m = 0; m < plan.melodyNotes.length; m++) {
            var note = plan.melodyNotes[m];
            if (note && note.step === melStep) {
              var noteDur = (note.len || 1) * secPerSixteenth * 2 * 0.92;
              scheduleMelodyNote(ctx, null, note.midi, stepTime, noteDur, note.vel || 0.82, settings.leadTimbre);
            }
          }
        }

        // Optional subtle diatonic +3rd backing harmony notes (held notes only, softer tone, ~35% volume)
        if (!isDrumsOnlyPlan && !settings.muteMelody && stepIndex % 2 === 0 && plan.harmonyNotes && plan.harmonyNotes.length > 0) {
          for (var hn = 0; hn < plan.harmonyNotes.length; hn++) {
            var hNote = plan.harmonyNotes[hn];
            if (hNote && hNote.step === melStep) {
              var hDur = (hNote.len || 1) * secPerSixteenth * 2 * 0.92;
              var hVel = typeof hNote.vel === 'number' ? hNote.vel : 0.28;
              scheduleMelodyNote(ctx, null, hNote.midi, stepTime + 0.008, hDur, hVel, 'harmonyBacking');
            }
          }
        }
      } catch (schedErr) {}

      // Schedule visual callback tightly aligned to stepTime
      (function (sIdx, cIdx, sInChord, mStep, sTime) {
        var delayMs = Math.max(0, (sTime - ctx.currentTime) * 1000);
        var tid = setTimeout(function () {
          var tIdx = transport.uiTimers.indexOf(tid);
          if (tIdx !== -1) transport.uiTimers.splice(tIdx, 1);
          if (transport.isPlaying && transport.onStepCallback) {
            transport.onStepCallback(sIdx, cIdx, sInChord, mStep);
          }
        }, delayMs);
        transport.uiTimers.push(tid);
      })(stepIndex, chordIdx, offsetInChord, Math.floor(stepIndex / 2), stepTime);

      transport.nextStepTime += secPerSixteenth;
      transport.currentStep = (transport.currentStep + 1) % totalSteps;
    }
  }

  function playLoop(planGetter, onStepCallback, onStopCallback, overrideBpm) {
    var audioCtx = ensureContext();
    if (!audioCtx) return false;

    stopLoop(true);
    var lReq = ++loopStartReqId;

    if (typeof overrideBpm === 'number' && overrideBpm >= 40 && overrideBpm <= 220) {
      transport.bpm = overrideBpm;
    }
    transport.planGetter = planGetter;
    transport.onStepCallback = onStepCallback;
    transport.onStopCallback = onStopCallback;
    transport.isPlaying = true;
    transport.currentStep = 0;

    function beginSchedulerRun() {
      if (!transport.isPlaying || lReq !== loopStartReqId || !ctx) return;
      transport.nextStepTime = ctx.currentTime + 0.04;
      notifyAudioState();
      schedulerTick();
      if (transport.timerId) clearInterval(transport.timerId);
      transport.timerId = setInterval(schedulerTick, 25);
    }

    if (audioCtx.state === 'running') {
      beginSchedulerRun();
    } else {
      audioCtx.resume().then(function () {
        lastUnlockBlocked = audioCtx.state !== 'running';
        primeSilentBuffer(audioCtx);
        notifyAudioState();
        beginSchedulerRun();
      }).catch(function () {
        lastUnlockBlocked = true;
        notifyAudioState();
        if (transport.isPlaying && lReq === loopStartReqId) {
          stopLoop(false);
        }
      });
    }
    return true;
  }

  function stopLoop(silent) {
    loopStartReqId++;
    transport.isPlaying = false;
    transport.queueFill = false;
    if (transport.timerId) {
      clearInterval(transport.timerId);
      transport.timerId = null;
    }
    clearUiTimers();
    if (ctx) {
      releaseActiveSingleVoices(ctx.currentTime);
    }
    if (!silent && transport.onStopCallback) {
      transport.onStopCallback();
    }
  }

  function setBpm(bpm) {
    var val = Math.max(45, Math.min(200, Math.round(Number(bpm) || 100)));
    transport.bpm = val;
    return val;
  }

  function getBpm() {
    return transport.bpm;
  }

  function tapTempo() {
    var now = performance.now();
    if (tapTimestamps.length > 0 && now - tapTimestamps[tapTimestamps.length - 1] > 2000) {
      tapTimestamps = [];
    }
    tapTimestamps.push(now);
    if (tapTimestamps.length > 5) tapTimestamps.shift();
    if (tapTimestamps.length < 2) return null;

    var sum = 0;
    for (var i = 1; i < tapTimestamps.length; i++) {
      sum += tapTimestamps[i] - tapTimestamps[i - 1];
    }
    var avgMs = sum / (tapTimestamps.length - 1);
    var bpm = Math.max(45, Math.min(200, Math.round(60000 / avgMs)));
    transport.bpm = bpm;
    return bpm;
  }

  function setSettings(partial) {
    if (!partial) return;
    if (partial.instrument) settings.instrument = partial.instrument;
    if (partial.playStyle) settings.playStyle = partial.playStyle;
    if (partial.groove) settings.groove = partial.groove;
    if (partial.drumKit) settings.drumKit = partial.drumKit;
    if (typeof partial.swing === 'number' && Number.isFinite(partial.swing)) {
      settings.swing = Math.max(0, Math.min(65, partial.swing));
    } else if (partial.swing === null) {
      settings.swing = null;
    }
    if (partial.fillFrequency) settings.fillFrequency = partial.fillFrequency;
    if (partial.beatPattern !== undefined) settings.beatPattern = partial.beatPattern;
    if (partial.bassFeel) settings.bassFeel = partial.bassFeel;
    if (partial.leadTimbre) settings.leadTimbre = partial.leadTimbre;
    if (typeof partial.muteChords === 'boolean') settings.muteChords = partial.muteChords;
    if (typeof partial.muteBass === 'boolean') settings.muteBass = partial.muteBass;
    if (typeof partial.muteMelody === 'boolean') settings.muteMelody = partial.muteMelody;
    if (typeof partial.muteDrums === 'boolean') settings.muteDrums = partial.muteDrums;
    if (typeof partial.reverbMix === 'number' && Number.isFinite(partial.reverbMix)) {
      settings.reverbMix = Math.max(0, Math.min(1, partial.reverbMix));
      if (wetGain && dryGain && ctx) {
        wetGain.gain.setTargetAtTime(settings.reverbMix, ctx.currentTime, 0.03);
        dryGain.gain.setTargetAtTime(1 - settings.reverbMix * 0.45, ctx.currentTime, 0.03);
      }
    }
    if (typeof partial.volume === 'number' && Number.isFinite(partial.volume)) {
      settings.volume = Math.max(0, Math.min(1, partial.volume));
      if (masterGain && ctx) {
        masterGain.gain.setTargetAtTime(settings.volume, ctx.currentTime, 0.03);
      }
    }
  }

  function setVolume(vol) {
    var val = Number(vol);
    if (!Number.isFinite(val)) return settings.volume;
    settings.volume = Math.max(0, Math.min(1, val));
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(settings.volume, ctx.currentTime, 0.03);
    }
    return settings.volume;
  }

  function getVolume() {
    return settings.volume;
  }

  function getSettings() {
    return Object.assign({}, settings);
  }

  function isPlaying() {
    return transport.isPlaying;
  }

  function getAnalyserData() {
    if (!analyser || !freqData || !timeData) {
      return null;
    }
    analyser.getByteFrequencyData(freqData);
    analyser.getByteTimeDomainData(timeData);
    return {
      freqData: freqData,
      timeData: timeData
    };
  }

  function getChromaEnergy() {
    var chroma = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    if (!analyser || !freqData || !ctx) {
      return chroma;
    }
    analyser.getByteFrequencyData(freqData);
    var sr = ctx.sampleRate || 44100;
    var fftSize = analyser.fftSize || 1024;
    var binHz = sr / fftSize;
    var minBin = Math.max(1, Math.floor(40 / binHz));
    var maxBin = Math.min(freqData.length - 1, Math.ceil(2500 / binHz));

    for (var b = minBin; b <= maxBin; b++) {
      var val = freqData[b] / 255;
      if (val <= 0.02) continue;
      var freq = b * binHz;
      var midi = Math.round(69 + 12 * Math.log2(freq / 440));
      var pc = ((midi % 12) + 12) % 12;
      if (val > chroma[pc]) {
        chroma[pc] = val;
      }
    }
    return chroma;
  }

  function detectPitchAutocorr(buf, sampleRate) {
    var n = buf.length;
    var rms = 0;
    for (var i = 0; i < n; i++) rms += buf[i] * buf[i];
    rms = Math.sqrt(rms / n);
    if (rms < 0.015) return null;

    var minLag = Math.floor(sampleRate / 1050);
    var maxLag = Math.min(Math.floor(n / 2), Math.floor(sampleRate / 72));
    var nsdf = new Float32Array(maxLag + 2);
    var overallMax = 0;

    for (var lag = minLag; lag <= maxLag; lag++) {
      var num = 0;
      var dSum = 0;
      for (var j = 0; j < n - lag; j++) {
        var a = buf[j];
        var b = buf[j + lag];
        num += 2 * a * b;
        dSum += a * a + b * b;
      }
      var val = dSum > 0 ? (num / dSum) : 0;
      nsdf[lag] = val;
      if (val > overallMax) overallMax = val;
    }

    if (overallMax < 0.78) return null;

    // First-peak picking (>= 88% of global NSDF peak) avoids sub-harmonic octave errors
    var threshold = overallMax * 0.88;
    var bestLag = -1;
    var inPos = false;
    var localBestLag = -1;
    var localBestVal = 0;
    for (var k = minLag; k <= maxLag; k++) {
      if (nsdf[k] > 0) {
        if (!inPos) {
          inPos = true;
          localBestLag = k;
          localBestVal = nsdf[k];
        } else if (nsdf[k] > localBestVal) {
          localBestVal = nsdf[k];
          localBestLag = k;
        }
      } else if (inPos) {
        if (localBestVal >= threshold) {
          bestLag = localBestLag;
          break;
        }
        inPos = false;
      }
    }
    if (bestLag <= 0) return null;

    // Parabolic sub-sample refinement
    var refinedLag = bestLag;
    if (bestLag > minLag && bestLag < maxLag) {
      var yL = nsdf[bestLag - 1];
      var yC = nsdf[bestLag];
      var yR = nsdf[bestLag + 1];
      var denom = 2 * (2 * yC - yL - yR);
      if (Math.abs(denom) > 1e-6) {
        refinedLag = bestLag + (yR - yL) / denom;
      }
    }

    var freq = sampleRate / refinedLag;
    var exactMidi = 69 + 12 * Math.log2(freq / 440);
    var roundedMidi = Math.round(exactMidi);
    if (roundedMidi < 36 || roundedMidi > 96) return null;
    return {
      midi: roundedMidi,
      freq: freq,
      cents: Math.round((exactMidi - roundedMidi) * 100)
    };
  }

  function startMicPitch(onPitchCallback) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return Promise.reject(new Error('Microphone access is not available in this browser context.'));
    }
    var audioCtx = ensureContext();
    if (!audioCtx) {
      return Promise.reject(new Error('Web Audio context could not be initialized.'));
    }
    stopMicPitch();
    var reqToken = ++micReqToken;
    setIosAudioSession('play-and-record');
    micState.onPitch = onPitchCallback;

    return navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    }).then(function (stream) {
      if (reqToken !== micReqToken) {
        var cancelledTracks = stream.getTracks();
        for (var ct = 0; ct < cancelledTracks.length; ct++) cancelledTracks[ct].stop();
        return false;
      }
      micState.stream = stream;
      var tracks = stream.getTracks();
      for (var t = 0; t < tracks.length; t++) {
        tracks[t].addEventListener('ended', function () {
          if (micState.active) stopMicPitch();
        });
      }
      micState.source = audioCtx.createMediaStreamSource(stream);
      micState.analyser = audioCtx.createAnalyser();
      micState.analyser.fftSize = 2048;
      micState.buf = new Float32Array(micState.analyser.fftSize);
      // Zero-feedback: never connect mic analyser to audio destination
      micState.source.connect(micState.analyser);
      micState.active = true;
      micState.lastMidi = null;
      micState.stableCount = 0;

      micState.timerId = setInterval(function () {
        if (!micState.active || !micState.analyser) return;
        micState.analyser.getFloatTimeDomainData(micState.buf);
        var detected = detectPitchAutocorr(micState.buf, audioCtx.sampleRate);
        if (!detected) {
          micState.lastMidi = null;
          micState.stableCount = 0;
          if (micState.onPitch) micState.onPitch(null);
          return;
        }
        if (micState.lastMidi !== null && Math.abs(detected.midi - micState.lastMidi) <= 1) {
          micState.stableCount++;
        } else {
          micState.lastMidi = detected.midi;
          micState.stableCount = 1;
        }
        if (micState.stableCount >= 2 && micState.onPitch) {
          micState.onPitch(detected);
        }
      }, 80);

      return true;
    }).catch(function (err) {
      setIosAudioSession('playback');
      throw err;
    });
  }

  function stopMicPitch() {
    micReqToken++;
    micState.active = false;
    if (micState.timerId) {
      clearInterval(micState.timerId);
      micState.timerId = null;
    }
    if (micState.source) {
      try { micState.source.disconnect(); } catch (e) {}
      micState.source = null;
    }
    if (micState.stream) {
      var tracks = micState.stream.getTracks();
      for (var i = 0; i < tracks.length; i++) tracks[i].stop();
      micState.stream = null;
    }
    micState.analyser = null;
    setIosAudioSession('playback');
    var cb = micState.onPitch;
    micState.onPitch = null;
    if (cb) cb(null);
  }

  function isMicActive() {
    return micState.active;
  }

  var BEAT_GEN_STYLES = [
    { id: 'smartSection', name: 'Smart Match (Section + BPM)' },
    { id: 'popAnthem', name: 'Pop / Rock Hook' },
    { id: 'fourFloor', name: '4-On-Floor / Nu-Disco' },
    { id: 'trap808', name: 'Trap / 808 Hat Rolls' },
    { id: 'boomBap', name: 'Lo-Fi / Boom-Bap Pocket' },
    { id: 'dembowAfro', name: 'Tresillo / Reggaeton / Afro' },
    { id: 'funkGhost', name: 'Funk / Ghost Breakbeat' },
    { id: 'indieDrive', name: 'Indie / Synthwave Drive' },
    { id: 'acousticWarm', name: 'Acoustic / Singer-Songwriter' },
    { id: 'euclidean', name: 'Euclidean Polyrhythm' }
  ];

  function makeEuclideanLane(pulses, steps, rot, val, accentVal) {
    var lane = [];
    for (var s = 0; s < steps; s++) lane.push(0);
    if (pulses <= 0) return lane;
    var r = ((rot % steps) + steps) % steps;
    for (var i = 0; i < steps; i++) {
      if (((i * pulses + r) % steps) < pulses) {
        lane[i] = (i === 0 && accentVal) ? accentVal : val;
      }
    }
    return lane;
  }

  function applyMelodyLocksToGrid(grid, melodyNotes) {
    if (!Array.isArray(melodyNotes) || melodyNotes.length === 0) return false;
    var bar1Hits = [];
    for (var i = 0; i < melodyNotes.length; i++) {
      var n = melodyNotes[i];
      if (!n || typeof n.step !== 'number') continue;
      if (n.step >= 0 && n.step < 8) {
        var st16 = (Math.round(n.step) * 2) % 16;
        if (bar1Hits.indexOf(st16) === -1) bar1Hits.push(st16);
      }
    }
    if (bar1Hits.length === 0) return false;
    var added = 0;
    for (var b = 0; b < bar1Hits.length && added < 3; b++) {
      var step = bar1Hits[b];
      if (step === 4 || step === 12) {
        if (grid[3][step] === 0) {
          grid[3][step] = 1;
          added++;
        }
      } else if (grid[0][step] === 0) {
        grid[0][step] = (step === 0 || step === 8) ? 2 : 1;
        added++;
      } else if (grid[3][step] === 0 && step > 0) {
        grid[3][step] = 3;
        added++;
      }
    }
    return added > 0;
  }

  function generateBeat(styleKey, opts) {
    opts = opts || {};
    var seed = Math.abs(Math.round(Number(opts.seed) || 0));
    var secName = String(opts.sectionName || 'Verse').toLowerCase();
    var bpm = Number(opts.bpm) || 100;
    var style = styleKey || 'smartSection';

    var palettes = {
      popAnthem: {
        kit: 'studio', swing: 0, label: 'Pop / Rock Hook',
        variants: [
          ['2000001020100000', '0000200000002000', '2010201020102030', '0000000000000000'],
          ['2001000020100010', '0000200000002010', '2010201020102010', '0010001000100030'],
          ['2000002000100000', '0000200100002000', '2020202020202030', '0000000000000020']
        ]
      },
      fourFloor: {
        kit: bpm >= 118 ? 'tr808' : 'studio', swing: 8, label: '4-On-Floor / Nu-Disco',
        variants: [
          ['2000100020001000', '0000200000002000', '1030103010301030', '0010001000100010'],
          ['2000200020002000', '0000300000003000', '1130113011301130', '0101010101010102'],
          ['2000100120001000', '0000200100002001', '2010301020103010', '0000003000000030']
        ]
      },
      trap808: {
        kit: 'tr808', swing: 0, label: 'Trap / 808 Hat Rolls',
        variants: [
          ['3000001000300100', '0000000030000000', '2011211120112030', '0000000000000020'],
          ['3001000000300010', '0000000020000001', '2111201121112030', '0020000000200000'],
          ['3000003000001000', '0000000030000010', '2010211120112130', '0000002000000030']
        ]
      },
      boomBap: {
        kit: 'vintage', swing: 32, label: 'Lo-Fi / Boom-Bap Pocket',
        variants: [
          ['2000000100200000', '0000200000002001', '2010201020102030', '0000000000000000'],
          ['2000001001000010', '0000200100002000', '1020102010201030', '0100010001000100'],
          ['2001000000201000', '0000200000102000', '2010102020102011', '0000000000000020']
        ]
      },
      dembowAfro: {
        kit: (seed % 2 === 1) ? 'studio' : 'tr808', swing: (seed % 2 === 1) ? 16 : 0, label: 'Tresillo / Reggaeton / Afro',
        variants: [
          ['2000200020002000', '0002001000020010', '1010101010101030', '0000003000000030'],
          ['2000001000200000', '0000000000000000', '1010201010102010', '2003002000302000'],
          ['2001001020010010', '0000200000020000', '2010201020102030', '0000003000003000']
        ]
      },
      funkGhost: {
        kit: 'studio', swing: 12, label: 'Funk / Ghost Breakbeat',
        variants: [
          ['2010001000200010', '0000200101002001', '2010201020102030', '0000000000000020'],
          ['2000001010010010', '0000201001002001', '2110211021102030', '0000003000000000'],
          ['2010000100200100', '0000200100002010', '1020103010201030', '0100010001000102']
        ]
      },
      indieDrive: {
        kit: bpm >= 122 ? 'tr808' : 'studio', swing: 0, label: 'Indie / Synthwave Drive',
        variants: [
          ['2000000020000010', '0000200000002000', '2020202020202030', '0000000000000000'],
          ['2000000020000000', '0000300000003000', '2121212121212130', '0000000000000020'],
          ['2010100020100010', '0000200000002010', '2010201020102030', '0020000000200020']
        ]
      },
      acousticWarm: {
        kit: 'brush', swing: 6, label: 'Acoustic / Singer-Songwriter',
        variants: [
          ['1000000010100000', '0000000000000000', '1010101010101010', '0000200000002000'],
          ['2001000010010000', '0000000000000000', '1010101010101010', '2002002000200200'],
          ['1000000000100000', '0000100000001000', '1000100010001000', '0000200000002010']
        ]
      }
    };

    if (style === 'smartSection') {
      if (secName.indexOf('intro') !== -1 || secName.indexOf('outro') !== -1) {
        style = bpm <= 92 ? 'acousticWarm' : 'indieDrive';
      } else if (secName.indexOf('bridge') !== -1) {
        style = bpm <= 102 ? 'boomBap' : 'trap808';
      } else if (secName.indexOf('pre') !== -1) {
        style = bpm >= 115 ? 'fourFloor' : 'indieDrive';
      } else if (secName.indexOf('chorus') !== -1) {
        style = bpm >= 118 ? 'fourFloor' : 'popAnthem';
      } else {
        if (bpm <= 84) style = 'boomBap';
        else if (bpm >= 126) style = 'fourFloor';
        else style = (seed % 3 === 1) ? 'funkGhost' : ((seed % 3 === 2) ? 'dembowAfro' : 'popAnthem');
      }
    }

    if (style === 'euclidean') {
      var kPulses = 3 + (seed % 3); // 3, 4, or 5 kicks
      var hPulses = 7 + ((seed * 2) % 5); // 7..11 hats
      var pPulses = 3 + ((seed + 1) % 4); // 3..6 perc hits
      var eGrid = [
        makeEuclideanLane(kPulses, 16, seed % 4, 1, 2),
        [0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, (seed % 2 === 1 ? 1 : 0), 0],
        makeEuclideanLane(hPulses, 16, 1, 1, 2),
        makeEuclideanLane(pPulses, 16, 2 + (seed % 3), (seed % 2 === 0 ? 3 : 1), 2)
      ];
      eGrid[0][0] = 2;
      eGrid[2][14] = 3;
      if (opts.melodyNotes) applyMelodyLocksToGrid(eGrid, opts.melodyNotes);
      return { grid: eGrid, kit: (seed % 2 === 0 ? 'studio' : 'tr808'), swing: (seed % 3) * 10, label: 'Euclidean (' + kPulses + '/' + hPulses + ')' };
    }

    var spec = palettes[style] || palettes.popAnthem;
    var patArr = spec.variants[seed % spec.variants.length];
    var outGrid = decodeBeatPattern(patArr);

    // Subtle secondary rotation on repeated clicks beyond the 3 core templates
    if (seed >= spec.variants.length) {
      var extraStep = [6, 10, 14, 3][seed % 4];
      if (outGrid[0][extraStep] === 0 && extraStep !== 4 && extraStep !== 12) outGrid[0][extraStep] = 1;
      if (outGrid[3][(extraStep + 4) % 16] === 0) outGrid[3][(extraStep + 4) % 16] = (seed % 2 === 0 ? 1 : 3);
    }
    if (opts.melodyNotes && opts.melodyNotes.length > 0 && styleKey === 'smartSection') {
      applyMelodyLocksToGrid(outGrid, opts.melodyNotes);
    }

    return {
      grid: outGrid,
      kit: spec.kit,
      swing: spec.swing,
      label: styleKey === 'smartSection' ? ('Smart • ' + spec.label) : spec.label
    };
  }

  function lockBeatToMelody(gridInput, melodyNotes) {
    var grid = decodeBeatPattern(gridInput);
    // Keep snare & hi-hat foundation; ensure minimum pulse if grid was empty
    var hasSnare = grid[1].some(function (v) { return v > 0; });
    var hasHat = grid[2].some(function (v) { return v > 0; });
    if (!hasSnare) {
      grid[1][4] = 2;
      grid[1][12] = 2;
    }
    if (!hasHat) {
      for (var hs = 0; hs < 16; hs += 2) grid[2][hs] = (hs % 4 === 0 ? 2 : 1);
    }
    // Reset kick & sparse perc to rebuild around melody contour
    grid[0] = [2,0,0,0,0,0,0,0, 0,0,0,0,0,0,0,0];
    grid[3] = [0,0,0,0,0,0,0,0, 0,0,0,0,0,0,0,0];

    var didMelodyLock = applyMelodyLocksToGrid(grid, melodyNotes);
    if (!didMelodyLock) {
      // Fallback tresillo-pop pocket if melody is empty
      grid[0][6] = 1;
      grid[0][8] = 2;
      grid[0][10] = 1;
      grid[3][14] = 1;
    } else if (grid[0][8] === 0 && grid[0][6] === 0 && grid[0][10] === 0) {
      grid[0][8] = 2;
    }
    return grid;
  }

  function syncopateBeat(gridInput, seed) {
    var grid = decodeBeatPattern(gridInput);
    var shifted = false;
    var squareSteps = [8, 12, 4];
    for (var i = 0; i < squareSteps.length; i++) {
      var st = squareSteps[i];
      if (grid[0][st] > 0 && st > 1 && grid[0][st - 1] === 0) {
        grid[0][st - 1] = 1;
        if (st !== 8 || (seed || 0) % 2 === 1) grid[0][st] = 0;
        shifted = true;
      }
    }
    var offbeats = [3, 6, 10, 14];
    for (var j = 0; j < offbeats.length; j++) {
      var ob = offbeats[(j + (seed || 0)) % offbeats.length];
      if (grid[0][ob] === 0) {
        grid[0][ob] = 1;
        shifted = true;
        break;
      }
    }
    if (!shifted) grid[0][6] = 1;
    grid[2][14] = 3; // upbeat open-hat release
    if (grid[3][2] === 0) grid[3][2] = 1;
    return grid;
  }

  function toggleHalfDoubleBeat(gridInput) {
    var grid = decodeBeatPattern(gridInput);
    var isHalfTime = grid[1][8] > 0 && grid[1][4] === 0 && grid[1][12] === 0;
    if (isHalfTime) {
      // Switch to driving 2-and-4 double/standard backbeat
      grid[1] = [0,0,0,0,2,0,0,0, 0,0,0,0,2,0,0,0];
      grid[0][0] = 2;
      grid[0][8] = Math.max(1, grid[0][8]);
      grid[0][10] = 1;
      for (var s = 0; s < 16; s += 2) {
        grid[2][s] = (s === 14) ? 3 : (s % 4 === 0 ? 2 : 1);
      }
    } else {
      // Switch to wide Half-Time snare on Beat 3 (step 8)
      grid[1] = [0,0,0,0,0,0,0,0, 2,0,0,0,0,0,0,1];
      grid[0] = [2,0,0,0,0,0,0,0, 0,0,1,0,0,0,0,0];
      for (var h = 0; h < 16; h += 2) {
        grid[2][h] = (h === 14) ? 3 : (h % 4 === 0 ? 2 : 1);
      }
    }
    return grid;
  }

  function mutateBeat(gridInput, seed) {
    var grid = decodeBeatPattern(gridInput);
    var mode = Math.abs(Math.round(Number(seed) || 0)) % 4;
    if (mode === 0) {
      grid[2][14] = 3;
      grid[0][6] = grid[0][6] > 0 ? 0 : 1;
      grid[3][2] = grid[3][2] > 0 ? grid[3][2] : 1;
      grid[3][10] = 1;
    } else if (mode === 1) {
      grid[1][15] = grid[1][15] > 0 ? 0 : 1; // ghost snare pickup
      grid[2][11] = grid[2][11] > 0 ? 0 : 1;
      grid[2][13] = 1;
      grid[3][6] = 3; // clave accent
    } else if (mode === 2) {
      grid[0][3] = grid[0][3] > 0 ? 0 : 1;
      grid[0][10] = 1;
      grid[2][6] = 3; // mid-bar open hat
      grid[3][14] = 2; // rim turnaround
    } else {
      grid[1][7] = grid[1][7] > 0 ? 0 : 1;
      grid[2][15] = 1;
      grid[3][4] = grid[3][4] > 0 ? 0 : 1;
      grid[3][12] = 1;
    }
    return grid;
  }

  NS.Audio = {
    GROOVE_PRESETS: GROOVE_PRESETS,
    BEAT_GEN_STYLES: BEAT_GEN_STYLES,
    encodeBeatPattern: encodeBeatPattern,
    decodeBeatPattern: decodeBeatPattern,
    hasBeatHits: hasBeatHits,
    generateBeat: generateBeat,
    lockBeatToMelody: lockBeatToMelody,
    syncopateBeat: syncopateBeat,
    toggleHalfDoubleBeat: toggleHalfDoubleBeat,
    mutateBeat: mutateBeat,
    getGroovePreset: getGroovePreset,
    getDefaultSwingForGroove: getDefaultSwingForGroove,
    resolveStepDrumEvents: resolveStepDrumEvents,
    createSoftClipCurve: createSoftClipCurve,
    ensureContext: ensureContext,
    unlockAudio: unlockAudio,
    getAudioState: getAudioState,
    onAudioStateChange: onAudioStateChange,
    setVolume: setVolume,
    getVolume: getVolume,
    midiToFreq: midiToFreq,
    createReverbIR: createReverbIR,
    scheduleChordVoices: scheduleChordVoices,
    scheduleMelodyNote: scheduleMelodyNote,
    scheduleDrumStep: scheduleDrumStep,
    scheduleDrumFillStep: scheduleDrumFillStep,
    playChord: playChord,
    playGuitarPluck: playGuitarPluck,
    playDrumHit: playDrumHit,
    triggerLiveFill: triggerLiveFill,
    playMelodyNote: playMelodyNote,
    playLoop: playLoop,
    stopLoop: stopLoop,
    setBpm: setBpm,
    getBpm: getBpm,
    tapTempo: tapTempo,
    setSettings: setSettings,
    getSettings: getSettings,
    isPlaying: isPlaying,
    getAnalyserData: getAnalyserData,
    getChromaEnergy: getChromaEnergy,
    startMicPitch: startMicPitch,
    stopMicPitch: stopMicPitch,
    isMicActive: isMicActive
  };
})(window);
