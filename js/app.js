(function (global) {
  'use strict';

  var NS = (global.OrbitalFifths = global.OrbitalFifths || {});
  var Theory = NS.Theory;
  var Songs = NS.Songs;
  var Audio = NS.Audio;
  var Wheel = NS.Wheel;
  var Melody = NS.Melody;
  var Export = NS.Export;
  var Visuals = NS.Visuals;
  var Cloud = NS.Cloud;

  var STORAGE_KEY = 'orbital_fifths_studio_v1';
  var PROJECTS_STORAGE_KEY = 'orbital_fifths_saved_projects_v1';
  var RECENT_SEQS_KEY = 'orbital_fifths_recent_seqs_v1';
  var SECTION_NAMES = ['Intro', 'Verse', 'Pre-Chorus', 'Chorus', 'Bridge', 'Outro'];
  var ZEN_SEC_SHORT = {
    Intro: 'Intro',
    Verse: 'Verse',
    'Pre-Chorus': 'Pre',
    Chorus: 'Chorus',
    Bridge: 'Bridge',
    Outro: 'Outro'
  };

  var RHYME_PALETTE = [
    { bg: 'rgba(245, 184, 65, 0.2)', fg: '#f5b841' },
    { bg: 'rgba(56, 189, 248, 0.2)', fg: '#38bdf8' },
    { bg: 'rgba(52, 211, 153, 0.2)', fg: '#34d399' },
    { bg: 'rgba(251, 113, 133, 0.2)', fg: '#fb7185' },
    { bg: 'rgba(167, 139, 250, 0.2)', fg: '#a78bfa' }
  ];

  var VALID_INSTRUMENTS = [
    'feltPiano', 'grandPiano', 'uprightPiano', 'rhodes', 'wurlitzer', 'clavinet',
    'vibraphone', 'celesta', 'guitar', 'guitar12String', 'nylonGuitar', 'cleanElectric',
    'chorusGuitar', 'concertHarp', 'strings', 'chamberChoir', 'organ', 'synthPad',
    'synthPluck', 'brassSynth'
  ];
  var VALID_PLAYSTYLES = ['strum', 'block', 'pad', 'arpUp', 'arpDown', 'arp', 'pulse8', 'tresillo', 'offbeat'];
  var VALID_BASSFEELS = ['root', 'octave', 'fifth', 'walking', 'syncopated', 'pedal', 'subDrop'];
  var VALID_LEADS = [
    'vocalLead', 'soloViolin', 'soloCello', 'altoSax', 'mutedTrumpet', 'fluteLead',
    'whistle', 'electricLead', 'bellPluck', 'kalimba', 'marimba', 'sawLead',
    'subPluck', 'chiptuneLead'
  ];
  var VALID_DRUM_KITS = ['studio', 'neoSoul', 'tr808', 'vintage', 'linn80s', 'brush'];
  var VALID_FILL_FREQS = ['transitions', 'every4', 'every2', 'off'];
  var VALID_NECK_LENSES = ['voicing', 'arpeggio', 'hookBox', 'full'];

  function createEmptySectionObj() {
    return {
      chords: [],
      chordBeats: [],
      melodyNotes: [],
      melodyGrid: 8,
      lyrics: '',
      instrument: '',
      groove: '',
      playStyle: '',
      bassFeel: '',
      drumKit: '',
      swing: null,
      useCustomBeat: false,
      beatPattern: '',
      barsRepeat: 1,
      harmonyBoost: 'auto'
    };
  }

  function createEmptySections() {
    var out = {};
    for (var i = 0; i < SECTION_NAMES.length; i++) {
      out[SECTION_NAMES[i]] = createEmptySectionObj();
    }
    return out;
  }

  function createDefaultState() {
    return {
      title: 'Untitled Song Sketch',
      tonicPc: 0,
      modeKey: 'major',
      autoKey: true,
      buildMode: 'build',
      smartVoiceLeading: true,
      extMode: 'triad',
      leftHandedGuitar: false,
      guitarShapeIdx: 0,
      activeCapo: 0,
      harmonyVoice: false,
      melodyRec: false,
      lyricBarsPerLine: 1,
      instrument: 'feltPiano',
      playStyle: 'strum',
      bassFeel: 'root',
      groove: 'pop',
      drumKit: 'studio',
      swing: 0,
      fillFrequency: 'transitions',
      beatGenStyle: 'smartSection',
      beatPattern: Audio && Audio.encodeBeatPattern && Audio.getGroovePreset ? Audio.encodeBeatPattern(Audio.getGroovePreset('pop').grid) : '',
      beatBank: (global.innerWidth && global.innerWidth <= 680) ? '1-8' : 'all',
      leadTimbre: 'vocalLead',
      muteChords: false,
      muteBass: false,
      muteMelody: false,
      muteDrums: false,
      bpm: 100,
      volume: 0.85,
      reverbMix: 0.28,
      activeSection: 'Verse',
      sections: createEmptySections(),
      arrangement: ['Verse', 'Pre-Chorus', 'Chorus', 'Verse', 'Chorus', 'Bridge', 'Chorus'],
      songBlueprintId: 'pop-anthem',
      tooltipsEnabled: true,
      activeIntelTab: 'songs',
      filters: {
        exactKeyOnly: false,
        prefixOnly: false,
        genre: 'ALL',
        era: 'ALL',
        sortBy: 'popular',
        search: '',
        searchAllSongs: false,
        starredOnly: false
      },
      fontScale: 'md',
      vizMode: 'spectrum',
      showArcViz: true,
      fretboardFullScale: true,
      fretboardLens: 'full',
      fretboardLabels: 'notes',
      octaveShift: 0,
      pianoCompact: Boolean(global.innerWidth && global.innerWidth <= 680),
      melodyBarView: (global.innerWidth && global.innerWidth <= 680) ? '0' : 'all',
      melodyCollapsed: false,
      zenWheelZoomed: true
    };
  }

  function decodeShareHash() {
    try {
      var hash = global.location && global.location.hash ? global.location.hash : '';
      if (hash.indexOf('#s=') !== 0) return null;
      var b64 = hash.slice(3).replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      var binStr = global.atob(b64);
      var bytes = new Uint8Array(binStr.length);
      for (var i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
      var jsonStr = new TextDecoder().decode(bytes);
      return JSON.parse(jsonStr);
    } catch (e) {
      return null;
    }
  }

  function encodeShareHash() {
    var payload = {
      title: state.title,
      tonicPc: state.tonicPc,
      modeKey: state.modeKey,
      autoKey: state.autoKey,
      instrument: state.instrument,
      playStyle: state.playStyle,
      bassFeel: state.bassFeel,
      groove: state.groove,
      drumKit: state.drumKit,
      swing: state.swing,
      fillFrequency: state.fillFrequency,
      beatPattern: state.beatPattern,
      leadTimbre: state.leadTimbre,
      muteChords: state.muteChords,
      muteBass: state.muteBass,
      muteMelody: state.muteMelody,
      muteDrums: state.muteDrums,
      bpm: state.bpm,
      reverbMix: state.reverbMix,
      smartVoiceLeading: state.smartVoiceLeading,
      extMode: state.extMode,
      activeSection: state.activeSection,
      leftHandedGuitar: state.leftHandedGuitar,
      guitarShapeIdx: state.guitarShapeIdx,
      activeCapo: state.activeCapo,
      harmonyVoice: state.harmonyVoice,
      lyricBarsPerLine: state.lyricBarsPerLine,
      songBlueprintId: state.songBlueprintId,
      sections: state.sections,
      arrangement: state.arrangement
    };
    var bytes = new TextEncoder().encode(JSON.stringify(payload));
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return '#s=' + global.btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function loadState() {
    var def = createDefaultState();
    var shared = decodeShareHash();
    if (shared && shared.sections) {
      return normalizeLoadedState(shared);
    }
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return def;
      var parsed = JSON.parse(raw);
      return normalizeLoadedState(parsed);
    } catch (e) {
      return createDefaultState();
    }
  }

  var state = loadState();
  var selectedChordObj = null;
  var selectedProgIndex = -1;
  var playingChordIdx = -1;
  var activeArrIdx = -1;
  var activeMelodyStep = -1;
  var activePlaybackMode = null; // 'loop' | 'arrangement' | 'preview'
  var activeLoopSectionName = null;
  var previewSongId = null;
  var lastVoicingUpper = null;
  var wheelController = null;
  var zenWheelController = null;
  var lastZenPianoMidi = null;
  var lastZenPianoPointerAt = 0;
  var lastZenIsWideViewport = Boolean(global.innerWidth && global.innerWidth > 860);
  var toastTimer = null;
  var visibleSongLimit = 50;
  var lastMatchSignature = '';
  var mobileView = 'zen';
  var historyStack = [];
  var redoStack = [];
  var sectionVariationCount = 0;
  var beatGenSeed = 0;
  var melodySparkSeed = 0;
  var recStepCursor = 0;
  var lyricPushTimer = null;
  var liveMicMidi = null;
  var lastMicRecMidi = null;
  var lastMicRecTime = 0;
  var activeVaultTab = 'songs';
  var latestAiSuggestion = null;
  var currentExportPreviewFormat = 'chordpro';
  var neckDemoState = { timerIds: [], mode: null };
  var coachPreviewKey = null;
  var beatFocusLane = 0;
  var beatFocusStep = 0;
  var lastMobileToolsTab = 'voicings';
  var openReharmIndex = -1;
  var reharmReturnIndex = -1;
  var stateRevision = 0;
  var cachedArrPlanRev = -1;
  var cachedArrPlanObj = null;
  var cachedLoopPlanRev = -1;
  var cachedLoopPlanSec = '';
  var cachedLoopPlanObj = null;
  var studioPanelsDirty = false;
  var zenStageDirty = false;
  var saveStateTimer = null;
  var isPointerActiveInVoicings = false;
  var toastRafId = null;

  function escapeAttr(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function preserveFocusBeforeDisable(el, fallbackGetter) {
    if (!el || document.activeElement !== el) return;
    var target = typeof fallbackGetter === 'function' ? fallbackGetter() : fallbackGetter;
    if (target && !target.disabled && typeof target.focus === 'function') {
      target.focus({ preventScroll: true });
    } else if (dom.mainWorkbench && typeof dom.mainWorkbench.focus === 'function') {
      dom.mainWorkbench.focus({ preventScroll: true });
    }
  }

  function safeScrollIntoView(el, block) {
    if (!el || !el.scrollIntoView) return;
    var reduced = Boolean(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: block || 'nearest' });
  }

  function bindTablistArrowNav(containerEl) {
    if (!containerEl || containerEl._boundArrowNav) return;
    containerEl._boundArrowNav = true;
    containerEl.addEventListener('keydown', function (ev) {
      var k = ev.key;
      if (k !== 'ArrowLeft' && k !== 'ArrowRight' && k !== 'Home' && k !== 'End') return;
      var targetTab = ev.target && ev.target.closest ? ev.target.closest('[role="tab"]') : null;
      if (!targetTab) return;
      var tabs = Array.prototype.slice.call(containerEl.querySelectorAll('[role="tab"]')).filter(function (t) {
        if (t.disabled) return false;
        return global.getComputedStyle ? global.getComputedStyle(t).display !== 'none' : true;
      });
      if (tabs.length < 2) return;
      var curIdx = tabs.indexOf(targetTab);
      if (curIdx === -1) return;
      var nxtIdx = curIdx;
      if (k === 'ArrowRight') nxtIdx = (curIdx + 1) % tabs.length;
      else if (k === 'ArrowLeft') nxtIdx = (curIdx - 1 + tabs.length) % tabs.length;
      else if (k === 'Home') nxtIdx = 0;
      else if (k === 'End') nxtIdx = tabs.length - 1;
      ev.preventDefault();
      var nxtTab = tabs[nxtIdx];
      if (nxtTab) {
        nxtTab.focus();
        nxtTab.click();
      }
    });
  }

  var RHYME_FAMILIES = [
    ['night', 'light', 'fight', 'sight', 'bright', 'tonight', 'flight', 'tight', 'right', 'midnight', 'starlight'],
    ['stay', 'way', 'day', 'say', 'play', 'away', 'fade', 'pray', 'today', 'yesterday', 'grey'],
    ['fire', 'desire', 'higher', 'wire', 'liar', 'tired', 'choir', 'inspire'],
    ['heart', 'apart', 'start', 'dark', 'spark', 'part', 'art', 'scars'],
    ['love', 'above', 'enough', 'touch', 'rush', 'crush', 'dove'],
    ['down', 'town', 'crown', 'drown', 'around', 'sound', 'ground', 'found', 'bound'],
    ['time', 'mine', 'line', 'shine', 'fine', 'sign', 'wine', 'divine', 'design', 'rhyme'],
    ['free', 'see', 'be', 'me', 'breathe', 'believe', 'dream', 'deep', 'key', 'sea', 'memory'],
    ['know', 'go', 'slow', 'glow', 'show', 'shadow', 'alone', 'home', 'stone', 'bone', 'throne'],
    ['rain', 'pain', 'vein', 'again', 'flame', 'name', 'same', 'change', 'blame', 'train', 'stain'],
    ['cold', 'hold', 'gold', 'told', 'old', 'soul', 'control', 'whole', 'bold'],
    ['true', 'you', 'blue', 'through', 'new', 'view', 'do', 'knew', 'who'],
    ['eyes', 'skies', 'lies', 'rise', 'high', 'fly', 'try', 'cry', 'sky', 'goodbye', 'alive'],
    ['fall', 'all', 'call', 'wall', 'small', 'tall', 'recall'],
    ['mind', 'find', 'blind', 'behind', 'kind', 'rewind', 'shine'],
    ['back', 'track', 'black', 'crack', 'stack', 'fade to black'],
    ['break', 'ache', 'wake', 'take', 'make', 'mistake', 'awake', 'shake'],
    ['feel', 'real', 'steal', 'heal', 'wheel', 'kneel', 'reveal'],
    ['hand', 'stand', 'land', 'sand', 'plan', 'understand', 'began'],
    ['tear', 'fear', 'near', 'clear', 'here', 'disappear', 'year', 'atmosphere'],
    ['sleep', 'deep', 'keep', 'weep', 'sweep', 'leap', 'secret'],
    ['star', 'far', 'car', 'scar', 'guitar', 'are']
  ];

  function getRhymeSuggestionsForLyrics(lyricsText) {
    var cursorPos = dom.lyricEditor ? dom.lyricEditor.selectionStart : (lyricsText || '').length;
    var slice = (lyricsText || '').slice(0, typeof cursorPos === 'number' ? cursorPos : (lyricsText || '').length);
    var lines = slice.split(/\r?\n/);
    var activeLine = lines[lines.length - 1] || '';
    if (!activeLine.trim() && lines.length >= 2) {
      activeLine = lines[lines.length - 2] || '';
    }
    var m = /([a-zA-Z']+)[.,!?;:\s]*$/.exec(activeLine);
    if (!m) return null;
    var word = m[1].toLowerCase().replace(/[^a-z]/g, '');
    if (word.length < 2) return null;

    var perfect = [];
    var slant = [];
    var seen = {};
    seen[word] = true;

    for (var f = 0; f < RHYME_FAMILIES.length; f++) {
      var fam = RHYME_FAMILIES[f];
      if (fam.indexOf(word) !== -1) {
        var rKey = Export.getEndWordRhymeKey(word);
        for (var w = 0; w < fam.length; w++) {
          var cand = fam[w];
          if (seen[cand]) continue;
          seen[cand] = true;
          if (rKey && Export.getEndWordRhymeKey(cand) === rKey) {
            perfect.push(cand);
          } else {
            slant.push(cand);
          }
        }
      }
    }

    var targetKey = Export.getEndWordRhymeKey(word);
    if (targetKey) {
      for (var f2 = 0; f2 < RHYME_FAMILIES.length; f2++) {
        var fam2 = RHYME_FAMILIES[f2];
        for (var w2 = 0; w2 < fam2.length; w2++) {
          var c2 = fam2[w2];
          if (seen[c2]) continue;
          if (Export.getEndWordRhymeKey(c2) === targetKey) {
            seen[c2] = true;
            perfect.push(c2);
          }
        }
      }
    }

    return {
      targetWord: m[1],
      perfect: perfect.slice(0, 7),
      slant: slant.slice(0, 5)
    };
  }

  function appendRhymeWordToEditor(word) {
    if (!dom.lyricEditor) return;
    var val = dom.lyricEditor.value || '';
    var prefix = (val.length > 0 && !/[\s\n]$/.test(val)) ? ' ' : '';
    dom.lyricEditor.value = val + prefix + word;
    var sec = getActiveSectionData();
    sec.lyrics = dom.lyricEditor.value;
    saveState();
    renderLyricsAndArrangementPanel();
    dom.lyricEditor.focus();
  }

  var dom = {};

  function snapshotHistoryState() {
    return {
      title: state.title,
      tonicPc: state.tonicPc,
      modeKey: state.modeKey,
      autoKey: state.autoKey,
      bpm: state.bpm,
      extMode: state.extMode,
      smartVoiceLeading: Boolean(state.smartVoiceLeading),
      instrument: state.instrument,
      playStyle: state.playStyle,
      bassFeel: state.bassFeel,
      leadTimbre: state.leadTimbre,
      groove: state.groove,
      drumKit: state.drumKit,
      swing: state.swing,
      volume: typeof state.volume === 'number' ? state.volume : 0.85,
      reverbMix: state.reverbMix,
      activeCapo: state.activeCapo,
      beatPattern: state.beatPattern,
      beatGenStyle: state.beatGenStyle,
      fillFrequency: state.fillFrequency,
      octaveShift: state.octaveShift,
      melodyBarView: state.melodyBarView,
      songBlueprintId: state.songBlueprintId,
      lyricBarsPerLine: state.lyricBarsPerLine,
      selectedProgIndex: selectedProgIndex,
      harmonyVoice: Boolean(state.harmonyVoice),
      muteChords: Boolean(state.muteChords),
      muteBass: Boolean(state.muteBass),
      muteMelody: Boolean(state.muteMelody),
      muteDrums: Boolean(state.muteDrums),
      activeSection: state.activeSection,
      arrangement: Array.isArray(state.arrangement) ? state.arrangement.slice() : [],
      sections: JSON.parse(JSON.stringify(state.sections))
    };
  }

  function restoreHistorySnapshot(snap) {
    if (typeof snap.title === 'string') state.title = snap.title;
    state.tonicPc = snap.tonicPc;
    state.modeKey = snap.modeKey;
    state.autoKey = snap.autoKey;
    if (typeof snap.bpm === 'number') {
      state.bpm = snap.bpm;
      if (Audio && Audio.setBpm) Audio.setBpm(state.bpm);
    }
    if (snap.extMode) state.extMode = snap.extMode;
    if (typeof snap.smartVoiceLeading === 'boolean') state.smartVoiceLeading = snap.smartVoiceLeading;
    if (snap.instrument) state.instrument = snap.instrument;
    if (snap.playStyle) state.playStyle = snap.playStyle;
    if (snap.bassFeel) state.bassFeel = snap.bassFeel;
    if (snap.leadTimbre) state.leadTimbre = snap.leadTimbre;
    if (snap.groove) state.groove = snap.groove;
    if (snap.drumKit) state.drumKit = snap.drumKit;
    if (typeof snap.swing === 'number') state.swing = snap.swing;
    if (typeof snap.volume === 'number') state.volume = snap.volume;
    if (typeof snap.reverbMix === 'number') state.reverbMix = snap.reverbMix;
    if (typeof snap.activeCapo === 'number') state.activeCapo = snap.activeCapo;
    if (typeof snap.beatPattern === 'string') state.beatPattern = snap.beatPattern;
    if (snap.beatGenStyle) state.beatGenStyle = snap.beatGenStyle;
    if (snap.fillFrequency) state.fillFrequency = snap.fillFrequency;
    if (typeof snap.octaveShift === 'number') state.octaveShift = snap.octaveShift;
    if (snap.melodyBarView) state.melodyBarView = snap.melodyBarView;
    if (snap.songBlueprintId) state.songBlueprintId = snap.songBlueprintId;
    if (typeof snap.lyricBarsPerLine === 'number') state.lyricBarsPerLine = snap.lyricBarsPerLine;
    if (typeof snap.harmonyVoice === 'boolean') state.harmonyVoice = snap.harmonyVoice;
    if (typeof snap.muteChords === 'boolean') state.muteChords = snap.muteChords;
    if (typeof snap.muteBass === 'boolean') state.muteBass = snap.muteBass;
    if (typeof snap.muteMelody === 'boolean') state.muteMelody = snap.muteMelody;
    if (typeof snap.muteDrums === 'boolean') state.muteDrums = snap.muteDrums;
    state.activeSection = snap.activeSection;
    if (Array.isArray(snap.arrangement)) state.arrangement = snap.arrangement.slice();
    state.sections = snap.sections;
  }

  function pushHistory() {
    historyStack.push(snapshotHistoryState());
    if (historyStack.length > 40) historyStack.shift();
    redoStack = [];
  }

  function undoAction() {
    if (historyStack.length > 0) {
      redoStack.push(snapshotHistoryState());
      var prev = historyStack.pop();
      restoreHistorySnapshot(prev);
      var sec = getActiveSectionData();
      if (typeof prev.selectedProgIndex === 'number' && prev.selectedProgIndex >= 0 && prev.selectedProgIndex < sec.chords.length) {
        selectedProgIndex = prev.selectedProgIndex;
      } else {
        selectedProgIndex = sec.chords.length - 1;
      }
      selectedChordObj = selectedProgIndex >= 0 ? Theory.parseChord(sec.chords[selectedProgIndex]) : null;
      syncHeaderControls();
      saveState();
      renderAll();
      return;
    }
    var curSec = getActiveSectionData();
    if (curSec.chords.length === 0) return;
    redoStack.push(snapshotHistoryState());
    ensureSectionBeats(curSec);
    var prevTonicPc = state.tonicPc;
    curSec.chords.pop();
    curSec.chordBeats.pop();
    selectedProgIndex = curSec.chords.length - 1;
    selectedChordObj = selectedProgIndex >= 0 ? Theory.parseChord(curSec.chords[selectedProgIndex]) : null;
    if (state.autoKey && curSec.chords.length > 0) {
      var det = Theory.detectKeyFromChords(getActiveChordObjects());
      state.tonicPc = det.tonicPc;
      state.modeKey = det.modeKey;
    }
    syncMelodyToSectionHarmony(curSec, prevTonicPc, state.tonicPc);
    saveState();
    renderAll();
  }

  function redoAction() {
    if (redoStack.length === 0) return;
    historyStack.push(snapshotHistoryState());
    var nxt = redoStack.pop();
    restoreHistorySnapshot(nxt);
    var sec = getActiveSectionData();
    if (typeof nxt.selectedProgIndex === 'number' && nxt.selectedProgIndex >= 0 && nxt.selectedProgIndex < sec.chords.length) {
      selectedProgIndex = nxt.selectedProgIndex;
    } else {
      selectedProgIndex = sec.chords.length - 1;
    }
    selectedChordObj = selectedProgIndex >= 0 ? Theory.parseChord(sec.chords[selectedProgIndex]) : null;
    syncHeaderControls();
    saveState();
    renderAll();
  }

  function flushSaveState(forceWrite) {
    var hadPending = Boolean(saveStateTimer);
    if (saveStateTimer) {
      clearTimeout(saveStateTimer);
      saveStateTimer = null;
    }
    if (!hadPending && !forceWrite) return;
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  function saveState() {
    stateRevision++;
    if (saveStateTimer) clearTimeout(saveStateTimer);
    saveStateTimer = setTimeout(flushSaveState, 90);
  }

  function showToast(msg) {
    if (!dom.toastBanner) return;
    if (toastRafId && global.cancelAnimationFrame) {
      global.cancelAnimationFrame(toastRafId);
      toastRafId = null;
    }
    dom.toastBanner.textContent = '';
    var applyText = function () {
      toastRafId = null;
      if (!dom.toastBanner) return;
      dom.toastBanner.textContent = msg;
      dom.toastBanner.classList.add('is-visible');
    };
    if (global.requestAnimationFrame) {
      toastRafId = global.requestAnimationFrame(applyText);
    } else {
      applyText();
    }
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      if (dom.toastBanner) {
        dom.toastBanner.classList.remove('is-visible');
        dom.toastBanner.textContent = '';
      }
    }, 2400);
  }

  function ensureSectionBeats(sec) {
    if (!sec) return [];
    if (!Array.isArray(sec.chords)) sec.chords = [];
    if (!Array.isArray(sec.chordBeats)) sec.chordBeats = [];
    while (sec.chordBeats.length < sec.chords.length) sec.chordBeats.push(4);
    if (sec.chordBeats.length > sec.chords.length) sec.chordBeats.length = sec.chords.length;
    for (var i = 0; i < sec.chordBeats.length; i++) {
      var b = Number(sec.chordBeats[i]);
      if (b !== 2 && b !== 4 && b !== 8) sec.chordBeats[i] = 4;
    }
    if (typeof sec.groove !== 'string') sec.groove = '';
    if (typeof sec.playStyle !== 'string') sec.playStyle = '';
    if (typeof sec.bassFeel !== 'string') sec.bassFeel = '';
    if (typeof sec.barsRepeat !== 'number' || sec.barsRepeat < 1) sec.barsRepeat = 1;
    if (!sec.harmonyBoost) sec.harmonyBoost = 'auto';
    return sec.chordBeats;
  }

  function getChordBeatsForSection(sec) {
    return ensureSectionBeats(sec).slice();
  }

  function getActiveSectionData() {
    if (!state.sections[state.activeSection]) {
      state.sections[state.activeSection] = createEmptySectionObj();
    }
    ensureSectionBeats(state.sections[state.activeSection]);
    return state.sections[state.activeSection];
  }

  function getActiveChordObjects() {
    var sec = getActiveSectionData();
    return sec.chords.map(function (sym) {
      return Theory.parseChord(sym);
    }).filter(Boolean);
  }

  function computeSectionVoicings(chordObjs) {
    var prev = null;
    return chordObjs.map(function (c) {
      var v = Theory.getVoicingMidi(c, prev, state.smartVoiceLeading);
      prev = v.upper;
      return v;
    });
  }

  function enforceMonophonicSpans(notes, maxSteps) {
    if (!Array.isArray(notes) || notes.length === 0) return [];
    var filtered = [];
    var seenStep = {};
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (!n || typeof n.step !== 'number' || !Number.isFinite(n.step) || n.step < 0) continue;
      if (typeof maxSteps === 'number' && maxSteps > 0 && n.step >= maxSteps) continue;
      seenStep[n.step] = {
        step: n.step,
        midi: n.midi,
        len: Math.max(1, Number(n.len) || 1),
        vel: typeof n.vel === 'number' ? n.vel : 0.84
      };
    }
    Object.keys(seenStep).forEach(function (k) { filtered.push(seenStep[k]); });
    filtered.sort(function (a, b) { return a.step - b.step; });
    for (var j = 0; j < filtered.length; j++) {
      var cur = filtered[j];
      var nextStep = (j + 1 < filtered.length) ? filtered[j + 1].step : (typeof maxSteps === 'number' && maxSteps > 0 ? maxSteps : cur.step + cur.len);
      var capEnd = (typeof maxSteps === 'number' && maxSteps > 0) ? Math.min(nextStep, maxSteps) : nextStep;
      cur.len = Math.max(1, Math.min(cur.len, capEnd - cur.step));
    }
    return filtered;
  }

  function syncMelodyToSectionHarmony(sec, prevTonicPc, nextTonicPc, prevLayoutChords, prevLayoutBeats) {
    if (!sec || !Array.isArray(sec.melodyNotes) || sec.melodyNotes.length === 0 || !Melody || !Melody.snapMelodyToKey) {
      return;
    }
    var curTonic = typeof nextTonicPc === 'number' ? nextTonicPc : state.tonicPc;
    var oldTonic = typeof prevTonicPc === 'number' ? prevTonicPc : curTonic;
    var rawDiff = Theory.mod12(curTonic - oldTonic);
    var signedDiff = rawDiff > 6 ? rawDiff - 12 : rawDiff;
    var octShift = (state.octaveShift || 0) * 12;
    var secChords = (sec.chords || []).map(function (c) { return Theory.parseChord(c); }).filter(Boolean);
    var curBeats = getChordBeatsForSection(sec);

    function shiftMelody(diff) {
      var lowBound = diff !== 0 ? (60 + octShift) : 48;
      var highBound = diff !== 0 ? (76 + octShift) : 88;
      return sec.melodyNotes.map(function (nt) {
        var m = nt.midi + diff;
        while (m < lowBound && m + 12 <= highBound) m += 12;
        while (m > highBound && m - 12 >= lowBound) m -= 12;
        m = Math.max(lowBound, Math.min(highBound, m));
        return { step: nt.step, midi: m, len: nt.len || 1, vel: nt.vel || 0.84 };
      });
    }

    // A key change only moves the melody when the chords moved with it. Relabelling the key
    // (dropdown, bezel, auto-detect flip) leaves the chords in place, so transposing the melody
    // would pull it away from the harmony. Keep whichever version fits the current chords best.
    function melodyFitScore(notes) {
      if (secChords.length === 0 || !Theory.getChordStepLayout) return 0;
      var lay = Theory.getChordStepLayout(secChords.length, curBeats);
      var hk = Melody.resolveHarmonicKey ? Melody.resolveHarmonicKey(secChords, { tonicPc: curTonic, modeKey: state.modeKey }) : { tonicPc: curTonic, modeKey: state.modeKey };
      var sc = Theory.getScalePcs(hk.tonicPc, hk.modeKey);
      var total = lay.totalEighthSteps || (secChords.length * 8);
      var score = 0;
      for (var i = 0; i < notes.length; i++) {
        var ch = secChords[Theory.findChordIndexAtEighth(lay, notes[i].step % total)];
        if (!ch) continue;
        var pc = Theory.mod12(notes[i].midi);
        if (ch.chordTonePcs.indexOf(pc) !== -1) score += 2;
        else if (sc.indexOf(pc) !== -1 && (!Melody.isSafeTensionForChord || Melody.isSafeTensionForChord(pc, ch, hk.modeKey))) score += 1;
        else score -= 2;
      }
      return score;
    }

    var working = shiftMelody(0);
    if (signedDiff !== 0) {
      var shifted = shiftMelody(signedDiff);
      if (melodyFitScore(shifted) > melodyFitScore(working)) working = shifted;
    }
    if (prevLayoutChords && prevLayoutChords.length > 0 && secChords.length > 0 && Theory.getChordStepLayout) {
      var oldLayout = Theory.getChordStepLayout(prevLayoutChords.length, prevLayoutBeats);
      var canonNotes = [];
      for (var wi = 0; wi < working.length; wi++) {
        var wn = working[wi];
        var oldIdx = Theory.findChordIndexAtEighth ? Theory.findChordIndexAtEighth(oldLayout, wn.step) : Math.floor(wn.step / 8);
        var oItem = oldLayout.items[oldIdx];
        if (!oItem) continue;
        var rel = wn.step - oItem.startEighth;
        var cOff = oItem.eighthSteps === 8 ? rel : Math.round((rel * 8) / Math.max(1, oItem.eighthSteps));
        if (cOff < 8) {
          var cLen = oItem.eighthSteps === 8 ? wn.len : Math.max(1, Math.round((wn.len * 8) / Math.max(1, oItem.eighthSteps)));
          canonNotes.push({ step: oldIdx * 8 + cOff, midi: wn.midi, len: Math.min(8 - cOff, cLen), vel: wn.vel });
        }
      }
      if (Melody.remapNotesToChordLayout && curBeats.some(function (b) { return b && b !== 4; })) {
        working = Melody.remapNotesToChordLayout(canonNotes, secChords, Theory.getScalePcs(state.tonicPc, state.modeKey), 48, 88, state.tonicPc, state.modeKey, curBeats);
      } else {
        working = canonNotes;
      }
    }

    var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
    var snapped = Melody.snapMelodyToKey(working, secChords, analysis, state.octaveShift, curBeats);
    if (Melody.polishMelodyConsonance && secChords.length > 0) {
      snapped = Melody.polishMelodyConsonance(snapped, secChords, curBeats, analysis, state.octaveShift);
    }
    var maxSteps = (secChords.length > 0 && Theory.getChordStepLayout)
      ? Theory.getChordStepLayout(secChords.length, curBeats).totalEighthSteps
      : 0;
    sec.melodyNotes = enforceMonophonicSpans(snapped, maxSteps);
    sec.melodyGrid = 8;
  }

  function syncAllSectionsMelodies(prevTonicPc, nextTonicPc) {
    for (var i = 0; i < SECTION_NAMES.length; i++) {
      syncMelodyToSectionHarmony(state.sections[SECTION_NAMES[i]], prevTonicPc, nextTonicPc);
    }
  }

  function playChordObject(chordObj) {
    if (!chordObj) return;
    var voicing = Theory.getVoicingMidi(chordObj, lastVoicingUpper, state.smartVoiceLeading);
    lastVoicingUpper = voicing.upper;
    Audio.playChord(voicing.all);
  }

  function appendChordSymbol(symbol, skipAutoKey) {
    var parsed = Theory.parseChord(symbol);
    if (!parsed) return;
    pushHistory();
    var prevTonicPc = state.tonicPc;
    var sec = getActiveSectionData();
    ensureSectionBeats(sec);
    sec.chords.push(parsed.normalizedSymbol);
    sec.chordBeats.push(4);
    selectedChordObj = parsed;
    selectedProgIndex = sec.chords.length - 1;

    if (state.autoKey && !skipAutoKey) {
      var detected = Theory.detectKeyFromChords(getActiveChordObjects());
      state.tonicPc = detected.tonicPc;
      state.modeKey = detected.modeKey;
    }

    syncMelodyToSectionHarmony(sec, prevTonicPc, state.tonicPc);
    playChordObject(parsed);
    saveState();
    renderAll();
  }

  function handleBezelSelect(slotIdx) {
    var slot = Theory.WHEEL_SLOTS[slotIdx];
    if (!slot) return;
    pushHistory();
    var modeObj = Theory.MODES && Theory.MODES[state.modeKey] ? Theory.MODES[state.modeKey] : { fifthsShift: 0 };
    var tonicIdx = Theory.mod12(slotIdx - (modeObj.fifthsShift || 0));
    var tonicSlot = Theory.WHEEL_SLOTS[tonicIdx] || slot;
    var prevTonicPc = state.tonicPc;
    state.tonicPc = tonicSlot.majorPc;
    state.autoKey = false;
    syncAllSectionsMelodies(prevTonicPc, state.tonicPc);
    var keySummary = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
    var tonicSym = (keySummary && keySummary.diatonic && keySummary.diatonic[0]) ? keySummary.diatonic[0].symbol : tonicSlot.major;
    var tonicChord = Theory.parseChord(tonicSym);
    if (tonicChord) {
      selectedChordObj = tonicChord;
      playChordObject(tonicChord);
    }
    var aff = Theory.getKeyAffectProfile ? Theory.getKeyAffectProfile(state.tonicPc, state.modeKey) : null;
    showToast('Key set to ' + (aff ? (aff.keyLabel + ' — ' + aff.archetype) : (tonicSlot.major + ' (' + tonicSlot.keySig + ')')));
    saveState();
    renderAll();
  }

  function handleWedgeActivate(ring, index, opts) {
    opts = opts || {};
    var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
    var wedge = null;
    for (var i = 0; i < analysis.wedges.length; i++) {
      if (analysis.wedges[i].ring === ring && analysis.wedges[i].index === index) {
        wedge = analysis.wedges[i];
        break;
      }
    }
    if (!wedge) return;

    var chordObj = Theory.applyExtension(wedge.rootPc, wedge.baseQuality, state.extMode, analysis);
    if (!chordObj) return;

    selectedChordObj = chordObj;
    playChordObject(chordObj);

    if (!opts.auditionOnly && state.buildMode === 'build') {
      pushHistory();
      var prevTonicPc = state.tonicPc;
      var sec = getActiveSectionData();
      ensureSectionBeats(sec);
      sec.chords.push(chordObj.normalizedSymbol);
      sec.chordBeats.push(4);
      selectedProgIndex = sec.chords.length - 1;
      if (state.autoKey) {
        var detected = Theory.detectKeyFromChords(getActiveChordObjects());
        state.tonicPc = detected.tonicPc;
        state.modeKey = detected.modeKey;
      }
      syncMelodyToSectionHarmony(sec, prevTonicPc, state.tonicPc);
      saveState();
    } else if (opts.isLongPress || state.buildMode === 'audition') {
      showToast('Auditioned ' + chordObj.symbol + (state.buildMode === 'audition' ? ' (switch to + Build Combo to add)' : ' (not added)'));
    }

    renderAll();
  }

  function syncTempoPresetHighlights() {
    if (!dom.tempoPresetsGrid) return;
    var chips = dom.tempoPresetsGrid.querySelectorAll('.tempo-preset-chip');
    for (var i = 0; i < chips.length; i++) {
      var targetBpm = Number(chips[i].getAttribute('data-bpm'));
      chips[i].classList.toggle('is-active', Math.abs((state.bpm || 100) - targetBpm) <= 2);
    }
  }

  function applyBpmValue(nextBpm, toastLabel) {
    var val = Audio.setBpm(Math.max(45, Math.min(200, Math.round(Number(nextBpm) || 100))));
    state.bpm = val;
    if (dom.bpmSlider) dom.bpmSlider.value = String(val);
    if (dom.bpmReadout) dom.bpmReadout.textContent = val + ' BPM';
    if (dom.mobBpmPillBtn) dom.mobBpmPillBtn.textContent = '⏱ ' + val + ' BPM ▾';
    if (dom.zenBpmBtn) dom.zenBpmBtn.textContent = val + ' BPM';
    if (dom.tempoModalSlider) dom.tempoModalSlider.value = String(val);
    if (dom.tempoNumberInput && document.activeElement !== dom.tempoNumberInput) {
      dom.tempoNumberInput.value = String(val);
    }
    syncTempoPresetHighlights();
    saveState();
    if (toastLabel) showToast(toastLabel);
    return val;
  }

  function applyGrooveChoice(nextGroove) {
    state.groove = nextGroove;
    var activeSec = getActiveSectionData();
    if (activeSec && (activeSec.groove || activeSec.useCustomBeat)) {
      activeSec.groove = '';
      activeSec.useCustomBeat = false;
    }
    if (state.groove !== 'custom' && Audio.getGroovePreset) {
      var preset = Audio.getGroovePreset(state.groove);
      if (preset) {
        state.beatPattern = Audio.encodeBeatPattern(preset.grid);
        if (preset.kit) state.drumKit = preset.kit;
        if (typeof preset.swing === 'number') state.swing = preset.swing;
      }
    }
    Audio.setSettings({
      groove: state.groove,
      drumKit: state.drumKit,
      swing: state.swing,
      beatPattern: state.beatPattern
    });
    saveState();
    syncHeaderControls();
    renderSectionFlowBar();
    renderBeatStudioPanel();
  }

  function openTempoDialog() {
    if (!dom.tempoDialog) return;
    syncHeaderControls();
    openDialogEl(dom.tempoDialog);
  }

  function syncHeaderControls() {
    dom.songTitleInput.value = state.title || 'Untitled Song Sketch';
    dom.keyRootSelect.value = String(state.tonicPc);
    dom.keyModeSelect.value = state.modeKey;
    if (dom.zenKeySelect && dom.zenKeySelect.options.length > 0) {
      dom.zenKeySelect.value = String(state.tonicPc);
    }
    if (dom.zenModeSelect) {
      dom.zenModeSelect.value = state.modeKey;
    }
    dom.autoKeyBtn.classList.toggle('is-active', state.autoKey);
    dom.autoKeyBtn.textContent = state.autoKey ? 'Auto-Key: On' : 'Key Locked';

    dom.instrumentSelect.value = state.instrument;
    dom.playStyleSelect.value = state.playStyle;
    dom.bassFeelSelect.value = state.bassFeel || 'root';
    dom.grooveSelect.value = state.groove;
    if (dom.mobInstrumentSelect && dom.mobInstrumentSelect.options.length > 0) {
      dom.mobInstrumentSelect.value = state.instrument;
    }
    if (dom.mobGrooveSelect && dom.mobGrooveSelect.options.length > 0) {
      dom.mobGrooveSelect.value = state.groove;
    }
    if (dom.tempoPlayStyleSelect && dom.tempoPlayStyleSelect.options.length > 0) {
      dom.tempoPlayStyleSelect.value = state.playStyle;
    }
    if (dom.tempoBassFeelSelect && dom.tempoBassFeelSelect.options.length > 0) {
      dom.tempoBassFeelSelect.value = state.bassFeel || 'root';
    }
    if (dom.tempoDrumKitSelect && dom.tempoDrumKitSelect.options.length > 0) {
      dom.tempoDrumKitSelect.value = state.drumKit || 'studio';
    }
    if (dom.tempoLeadTimbreSelect && dom.tempoLeadTimbreSelect.options.length > 0) {
      dom.tempoLeadTimbreSelect.value = state.leadTimbre || 'vocalLead';
    }
    if (dom.leadTimbreSelect) {
      dom.leadTimbreSelect.value = state.leadTimbre || 'vocalLead';
    }
    if (dom.drumKitSelect) {
      dom.drumKitSelect.value = state.drumKit || 'studio';
    }
    var curSwingVal = typeof state.swing === 'number' ? state.swing : 0;
    if (dom.swingSlider) {
      dom.swingSlider.value = String(curSwingVal);
      if (dom.swingReadout) dom.swingReadout.textContent = curSwingVal + '%';
    }
    if (dom.tempoSwingSlider) dom.tempoSwingSlider.value = String(curSwingVal);
    if (dom.tempoSwingVal) dom.tempoSwingVal.textContent = curSwingVal + '%';
    if (dom.fillFreqSelect) {
      dom.fillFreqSelect.value = state.fillFrequency || 'transitions';
    }
    if (dom.beatGenStyleSelect) {
      dom.beatGenStyleSelect.value = state.beatGenStyle || 'smartSection';
    }
    if (dom.beatStudioBtn) {
      dom.beatStudioBtn.classList.toggle('is-active', state.activeIntelTab === 'beats');
    }
    if (dom.mobBeatJumpBtn) {
      dom.mobBeatJumpBtn.classList.toggle('is-active', state.activeIntelTab === 'beats');
    }
    dom.bpmSlider.value = String(state.bpm);
    dom.bpmReadout.textContent = state.bpm + ' BPM';
    if (dom.mobBpmPillBtn) dom.mobBpmPillBtn.textContent = '⏱ ' + state.bpm + ' BPM ▾';
    if (dom.zenBpmBtn) dom.zenBpmBtn.textContent = state.bpm + ' BPM';
    if (dom.tempoModalSlider) dom.tempoModalSlider.value = String(state.bpm);
    if (dom.tempoNumberInput && document.activeElement !== dom.tempoNumberInput) {
      dom.tempoNumberInput.value = String(state.bpm);
    }
    syncTempoPresetHighlights();
    var revPct = Math.round(state.reverbMix * 100);
    dom.reverbSlider.value = String(revPct);
    if (dom.tempoReverbSlider) dom.tempoReverbSlider.value = String(revPct);
    if (dom.tempoReverbVal) dom.tempoReverbVal.textContent = revPct + '%';

    var volVal = (typeof state.volume === 'number' && Number.isFinite(state.volume)) ? Math.max(0, Math.min(1, state.volume)) : 0.85;
    var volPct = Math.round(volVal * 100);
    if (dom.volumeSlider) dom.volumeSlider.value = String(volPct);
    if (dom.tempoVolumeSlider) dom.tempoVolumeSlider.value = String(volPct);
    if (dom.tempoVolumeVal) dom.tempoVolumeVal.textContent = volPct + '%';

    if (Theory.getKeyTheoryTooltip) {
      setTipAttrs(dom.keyRootSelect, Theory.getKeyTheoryTooltip(state.tonicPc, state.modeKey));
    }
    if (Theory.getModeTheoryTooltip) {
      setTipAttrs(dom.keyModeSelect, Theory.getModeTheoryTooltip(state.modeKey, state.tonicPc));
    }

    [
      { el: dom.muteChordsBtn, modalEl: dom.tempoMuteChordsBtn, prop: 'muteChords', name: 'Chords' },
      { el: dom.muteBassBtn, modalEl: dom.tempoMuteBassBtn, prop: 'muteBass', name: 'Bass' },
      { el: dom.muteMelodyBtn, modalEl: dom.tempoMuteMelodyBtn, prop: 'muteMelody', name: 'Lead' },
      { el: dom.muteDrumsBtn, modalEl: dom.tempoMuteDrumsBtn, prop: 'muteDrums', name: 'Drums' }
    ].forEach(function (stem) {
      var active = !state[stem.prop];
      var tipMsg = stem.name + ' track: ' + (active ? 'ON (click to mute)' : 'MUTED (click to unmute)');
      if (stem.el) {
        stem.el.classList.toggle('is-active', active);
        stem.el.setAttribute('aria-pressed', active ? 'true' : 'false');
        stem.el.title = tipMsg;
      }
      if (stem.modalEl) {
        stem.modalEl.classList.toggle('is-active', active);
        stem.modalEl.setAttribute('aria-pressed', active ? 'true' : 'false');
        stem.modalEl.title = tipMsg;
      }
    });
    if (dom.mobSoundSheetBtn) {
      dom.mobSoundSheetBtn.textContent = state.muteChords ? '🎛 Mix (🔇Chords)' : '🎛 Mix';
    }
    syncAudioUnlockPill();

    Audio.setBpm(state.bpm);
    Audio.setSettings({
      instrument: state.instrument,
      playStyle: state.playStyle,
      bassFeel: state.bassFeel || 'root',
      groove: state.groove,
      drumKit: state.drumKit || 'studio',
      swing: typeof state.swing === 'number' ? state.swing : 0,
      fillFrequency: state.fillFrequency || 'transitions',
      beatPattern: state.beatPattern || '',
      leadTimbre: state.leadTimbre || 'vocalLead',
      muteChords: Boolean(state.muteChords),
      muteBass: Boolean(state.muteBass),
      muteMelody: Boolean(state.muteMelody),
      muteDrums: Boolean(state.muteDrums),
      volume: volVal,
      reverbMix: state.reverbMix
    });

    dom.autoKeyBtn.setAttribute('aria-pressed', state.autoKey ? 'true' : 'false');
    dom.modeBuildBtn.classList.toggle('is-active', state.buildMode === 'build');
    dom.modeBuildBtn.setAttribute('aria-pressed', state.buildMode === 'build' ? 'true' : 'false');
    dom.modeAuditionBtn.classList.toggle('is-active', state.buildMode === 'audition');
    dom.modeAuditionBtn.setAttribute('aria-pressed', state.buildMode === 'audition' ? 'true' : 'false');
    dom.voiceLeadingBtn.classList.toggle('is-active', Boolean(state.smartVoiceLeading));
    dom.voiceLeadingBtn.setAttribute('aria-pressed', state.smartVoiceLeading ? 'true' : 'false');
    dom.extModeSelect.value = state.extMode;
    preserveFocusBeforeDisable(dom.redoBtn, function () { return dom.undoChordBtn; });
    dom.redoBtn.disabled = redoStack.length === 0;
    if (dom.nlDirectorUndoBtn) {
      preserveFocusBeforeDisable(dom.nlDirectorUndoBtn, function () { return dom.nlDirectorInput || dom.undoChordBtn; });
      dom.nlDirectorUndoBtn.disabled = historyStack.length === 0;
    }
    dom.pianoSizeBtn.textContent = state.pianoCompact ? '1 Oct' : '2 Oct';
    dom.pianoSizeBtn.setAttribute('aria-pressed', state.pianoCompact ? 'true' : 'false');
    if (dom.leftyGuitarBtn) {
      dom.leftyGuitarBtn.classList.toggle('is-active', Boolean(state.leftHandedGuitar));
      dom.leftyGuitarBtn.setAttribute('aria-pressed', state.leftHandedGuitar ? 'true' : 'false');
      dom.leftyGuitarBtn.textContent = state.leftHandedGuitar ? 'Left-Handed: ON' : 'Left-Handed';
    }
    if (dom.harmonyVoiceBtn) {
      dom.harmonyVoiceBtn.classList.toggle('is-active', Boolean(state.harmonyVoice));
      dom.harmonyVoiceBtn.setAttribute('aria-pressed', state.harmonyVoice ? 'true' : 'false');
    }
    syncSectionHarmonyChip();
    if (dom.melodyRecBtn) {
      dom.melodyRecBtn.classList.toggle('is-playing', Boolean(state.melodyRec));
      dom.melodyRecBtn.setAttribute('aria-pressed', state.melodyRec ? 'true' : 'false');
      dom.melodyRecBtn.textContent = state.melodyRec ? '■ Rec ON' : '● Rec';
    }
    if (dom.micPitchBtn) {
      dom.micPitchBtn.setAttribute('aria-pressed', Audio && Audio.isMicActive && Audio.isMicActive() ? 'true' : 'false');
    }
    if (dom.lyricBarsSelect) {
      dom.lyricBarsSelect.value = String(state.lyricBarsPerLine || 1);
    }

    var fScale = state.fontScale || 'md';
    document.documentElement.setAttribute('data-font-scale', fScale);
    if (dom.fontScaleBtn) {
      var fLbl = fScale === 'xl' ? 'Extra Large' : fScale === 'lg' ? 'Large' : 'Standard';
      dom.fontScaleBtn.textContent = fScale === 'xl' ? 'Aa++' : fScale === 'lg' ? 'Aa+' : 'Aa';
      dom.fontScaleBtn.classList.toggle('is-active', fScale !== 'md');
      dom.fontScaleBtn.removeAttribute('aria-pressed');
      dom.fontScaleBtn.setAttribute('aria-label', 'UI text size: ' + fLbl + ' (activate to cycle)');
    }
    if (dom.vizModeLabel) {
      var vMode = state.vizMode || 'spectrum';
      var vName = vMode === 'chroma' ? 'Chroma' : vMode === 'scope' ? 'Scope' : 'Spectrum';
      dom.vizModeLabel.textContent = vName;
      if (dom.audioVisualizer) dom.audioVisualizer.setAttribute('aria-label', 'Live audio visualizer: ' + vName + ' mode. Click or press Enter to cycle.');
    }
    if (dom.starredOnlyBtn) {
      var starredActive = Boolean(state.filters && state.filters.starredOnly);
      dom.starredOnlyBtn.classList.toggle('is-active', starredActive);
      dom.starredOnlyBtn.setAttribute('aria-pressed', starredActive ? 'true' : 'false');
    }
    if (dom.toggleArcVizBtn) {
      var arcOn = state.showArcViz !== false;
      dom.toggleArcVizBtn.classList.toggle('is-active', arcOn);
      dom.toggleArcVizBtn.setAttribute('aria-pressed', arcOn ? 'true' : 'false');
    }
    if (dom.harmonicArcBox) {
      dom.harmonicArcBox.classList.toggle('is-hidden', state.showArcViz === false);
    }
    if (dom.fretboardModeBtn) {
      var curLens = state.fretboardLens || (state.fretboardFullScale === false ? 'hookBox' : 'full');
      var lensLabelMap = {
        full: 'Scale: Full Key',
        voicing: 'Scale: Chord Shape',
        arpeggio: 'Scale: Arpeggio Box',
        hookBox: 'Scale: Hook Box'
      };
      dom.fretboardModeBtn.textContent = lensLabelMap[curLens] || 'Scale: Full Key';
      dom.fretboardModeBtn.classList.toggle('is-active', curLens !== 'full');
    }
    if (dom.fretboardLabelBtn) {
      var lblIsInt = state.fretboardLabels === 'intervals';
      dom.fretboardLabelBtn.textContent = lblIsInt ? 'Labels: Intervals' : 'Labels: Notes';
      dom.fretboardLabelBtn.classList.toggle('is-active', lblIsInt);
      dom.fretboardLabelBtn.setAttribute('aria-pressed', lblIsInt ? 'true' : 'false');
    }
    var activeNeckLens = state.fretboardLens || (state.fretboardFullScale === false ? 'hookBox' : 'full');
    if (dom.lensVoicingBtn) { dom.lensVoicingBtn.classList.toggle('is-active', activeNeckLens === 'voicing'); dom.lensVoicingBtn.setAttribute('aria-pressed', activeNeckLens === 'voicing' ? 'true' : 'false'); }
    if (dom.lensArpBtn) { dom.lensArpBtn.classList.toggle('is-active', activeNeckLens === 'arpeggio'); dom.lensArpBtn.setAttribute('aria-pressed', activeNeckLens === 'arpeggio' ? 'true' : 'false'); }
    if (dom.lensHookBtn) { dom.lensHookBtn.classList.toggle('is-active', activeNeckLens === 'hookBox'); dom.lensHookBtn.setAttribute('aria-pressed', activeNeckLens === 'hookBox' ? 'true' : 'false'); }
    if (dom.lensFullBtn) { dom.lensFullBtn.classList.toggle('is-active', activeNeckLens === 'full'); dom.lensFullBtn.setAttribute('aria-pressed', activeNeckLens === 'full' ? 'true' : 'false'); }
    if (dom.beatBankAllBtn) { dom.beatBankAllBtn.classList.toggle('is-active', (state.beatBank || 'all') === 'all'); dom.beatBankAllBtn.setAttribute('aria-pressed', (state.beatBank || 'all') === 'all' ? 'true' : 'false'); }
    if (dom.beatBank1Btn) { dom.beatBank1Btn.classList.toggle('is-active', state.beatBank === '1-8'); dom.beatBank1Btn.setAttribute('aria-pressed', state.beatBank === '1-8' ? 'true' : 'false'); }
    if (dom.beatBank2Btn) { dom.beatBank2Btn.classList.toggle('is-active', state.beatBank === '9-16'); dom.beatBank2Btn.setAttribute('aria-pressed', state.beatBank === '9-16' ? 'true' : 'false'); }
    if (dom.tooltipsToggleBtn) {
      var tipsOn = state.tooltipsEnabled !== false;
      dom.tooltipsToggleBtn.classList.toggle('is-active', tipsOn);
      dom.tooltipsToggleBtn.textContent = tipsOn ? '💡 Tips: ON' : '💡 Tips: OFF';
      dom.tooltipsToggleBtn.setAttribute('aria-pressed', tipsOn ? 'true' : 'false');
    }
    if (dom.songBlueprintSelect && state.songBlueprintId) {
      dom.songBlueprintSelect.value = state.songBlueprintId;
    }
    syncClearButtonStates();
  }

  function hasActiveSongFilter() {
    var f = state.filters || {};
    return Boolean(
      f.exactKeyOnly ||
      f.prefixOnly ||
      (f.genre && f.genre !== 'ALL') ||
      (f.era && f.era !== 'ALL') ||
      (f.sortBy && f.sortBy !== 'popular') ||
      (f.search && f.search.trim()) ||
      f.searchAllSongs ||
      f.starredOnly
    );
  }

  function syncAudioUnlockPill() {
    if (!dom.audioUnlockBtn) return;
    var aState = (Audio && Audio.getAudioState) ? Audio.getAudioState() : 'running';
    var blocked = (aState === 'blocked' || aState === 'interrupted');
    var zeroVol = (typeof state.volume === 'number' && state.volume <= 0.01);
    var chordsMuted = Boolean(state.muteChords);
    var shouldShow = blocked || zeroVol || chordsMuted;
    dom.audioUnlockBtn.classList.toggle('is-hidden', !shouldShow);
    if (blocked) {
      dom.audioUnlockBtn.textContent = '🔇 Enable Audio';
      dom.audioUnlockBtn.title = 'Browser audio paused — tap to enable Web Audio playback';
    } else if (zeroVol) {
      dom.audioUnlockBtn.textContent = '🔇 Vol 0% — Unmute';
      dom.audioUnlockBtn.title = 'Master volume is at 0% — click to restore 85% volume';
    } else if (chordsMuted) {
      dom.audioUnlockBtn.textContent = '🔇 Chords Muted';
      dom.audioUnlockBtn.title = 'Chords stem is muted — click to unmute Chords';
    }
  }

  function syncClearButtonStates() {
    var sec = getActiveSectionData();
    var hasChords = Boolean(sec && sec.chords && sec.chords.length > 0);
    var hasMelody = Boolean(sec && sec.melodyNotes && sec.melodyNotes.length > 0);
    var hasLyrics = Boolean(sec && sec.lyrics && sec.lyrics.trim().length > 0);
    var hasAnySec = hasChords || hasMelody || hasLyrics || Boolean(sec && sec.useCustomBeat);
    var hasAnySketch = SECTION_NAMES.some(function (sn) {
      var sObj = state.sections && state.sections[sn];
      return sObj && ((sObj.chords && sObj.chords.length > 0) || (sObj.melodyNotes && sObj.melodyNotes.length > 0) || (sObj.lyrics && sObj.lyrics.trim().length > 0) || sObj.useCustomBeat);
    });

    if (dom.undoChordBtn) {
      preserveFocusBeforeDisable(dom.undoChordBtn, function () { return dom.quickChordInput || dom.mainWorkbench; });
      dom.undoChordBtn.disabled = (historyStack.length === 0 && !hasChords);
    }
    if (dom.zenSaveSeqBtn) {
      preserveFocusBeforeDisable(dom.zenSaveSeqBtn, function () { return dom.zenLoadSeqBtn || dom.zenSparkBtn; });
      dom.zenSaveSeqBtn.disabled = !hasChords;
    }
    if (dom.zenUndoBtn) {
      preserveFocusBeforeDisable(dom.zenUndoBtn, function () { return dom.zenSparkBtn || dom.zenPlayBtn; });
      dom.zenUndoBtn.disabled = (historyStack.length === 0);
    }
    if (dom.zenClearBtn) {
      preserveFocusBeforeDisable(dom.zenClearBtn, function () { return (dom.zenUndoBtn && !dom.zenUndoBtn.disabled) ? dom.zenUndoBtn : dom.zenSparkBtn; });
      dom.zenClearBtn.disabled = (!hasChords && !hasMelody);
    }
    if (dom.zenMelodyClearBtn) {
      preserveFocusBeforeDisable(dom.zenMelodyClearBtn, function () { return dom.zenMelodySparkBtn || dom.zenSparkBtn; });
      dom.zenMelodyClearBtn.disabled = !hasMelody;
    }
    if (dom.clearComboBtn) {
      preserveFocusBeforeDisable(dom.clearComboBtn, function () { return (dom.undoChordBtn && !dom.undoChordBtn.disabled) ? dom.undoChordBtn : dom.quickChordInput; });
      dom.clearComboBtn.disabled = !hasChords;
    }
    if (dom.clearSectionBtn) {
      preserveFocusBeforeDisable(dom.clearSectionBtn, function () { return (dom.undoChordBtn && !dom.undoChordBtn.disabled) ? dom.undoChordBtn : dom.quickChordInput; });
      dom.clearSectionBtn.disabled = !hasAnySec;
    }
    if (dom.clearAllBtn) {
      preserveFocusBeforeDisable(dom.clearAllBtn, function () { return (dom.undoChordBtn && !dom.undoChordBtn.disabled) ? dom.undoChordBtn : dom.quickChordInput; });
      dom.clearAllBtn.disabled = !hasAnySketch;
    }
    if (dom.builderClearAllBtn) {
      preserveFocusBeforeDisable(dom.builderClearAllBtn, function () { return dom.applyBlueprintBtn || dom.songBlueprintSelect; });
      dom.builderClearAllBtn.disabled = !hasAnySketch;
    }
    if (dom.clearMelodyBtn) {
      preserveFocusBeforeDisable(dom.clearMelodyBtn, function () { return dom.sparkMelodyBtn || dom.melodyStyleSelect; });
      dom.clearMelodyBtn.disabled = !hasMelody;
    }
    if (dom.clearLyricsBtn) {
      preserveFocusBeforeDisable(dom.clearLyricsBtn, function () { return dom.lyricEditor || dom.stampChordsBtn; });
      dom.clearLyricsBtn.disabled = !hasLyrics;
    }
    if (dom.clearArrBtn) {
      var isSingleActive = state.arrangement && state.arrangement.length === 1 && state.arrangement[0] === state.activeSection;
      preserveFocusBeforeDisable(dom.clearArrBtn, function () { return dom.addArrBtn || dom.addArrSectionSelect; });
      dom.clearArrBtn.disabled = Boolean(isSingleActive);
    }
    if (dom.quickChordClearBtn) {
      var hideQ = !(dom.quickChordInput && dom.quickChordInput.value.length > 0);
      if (hideQ) preserveFocusBeforeDisable(dom.quickChordClearBtn, function () { return dom.quickChordInput; });
      dom.quickChordClearBtn.classList.toggle('is-hidden', hideQ);
    }
    if (dom.nlDirectorClearBtn) {
      var hideNl = !(dom.nlDirectorInput && dom.nlDirectorInput.value.length > 0);
      if (hideNl) preserveFocusBeforeDisable(dom.nlDirectorClearBtn, function () { return dom.nlDirectorInput; });
      dom.nlDirectorClearBtn.classList.toggle('is-hidden', hideNl);
    }
    if (dom.resetSongFiltersBtn) {
      var hideReset = !hasActiveSongFilter();
      if (hideReset) preserveFocusBeforeDisable(dom.resetSongFiltersBtn, function () { return dom.songSearchInput || dom.genreFilterSelect; });
      dom.resetSongFiltersBtn.classList.toggle('is-hidden', hideReset);
    }
  }

  function clearActiveChords() {
    Audio.stopLoop();
    var sec = getActiveSectionData();
    archiveSequenceToRecent(sec, state.activeSection);
    pushHistory();
    sec.chords = [];
    sec.chordBeats = [];
    selectedChordObj = null;
    selectedProgIndex = -1;
    saveState();
    renderAll();
    showToast('Cleared chords in ' + state.activeSection + ' (Undo restores)');
  }

  function clearSectionByName(targetSecName) {
    var secName = SECTION_NAMES.indexOf(targetSecName) !== -1 ? targetSecName : state.activeSection;
    if (Audio.isPlaying() && (activeLoopSectionName === secName || (!activeLoopSectionName && secName === state.activeSection))) {
      Audio.stopLoop();
    }
    archiveSequenceToRecent(state.sections && state.sections[secName], secName);
    pushHistory();
    state.sections[secName] = createEmptySectionObj();
    if (secName === state.activeSection) {
      selectedChordObj = null;
      selectedProgIndex = -1;
    }
    saveState();
    renderAll();
    showToast('Cleared ' + secName + ' chords, melody & lyrics (Undo restores)');
  }

  function clearAllSections() {
    Audio.stopLoop();
    stopMicPitchSession();
    SECTION_NAMES.forEach(function (sn) {
      archiveSequenceToRecent(state.sections && state.sections[sn], sn);
    });
    pushHistory();
    state.sections = createEmptySections();
    state.arrangement = ['Verse', 'Pre-Chorus', 'Chorus', 'Verse', 'Chorus', 'Bridge', 'Chorus'];
    state.beatPattern = (Audio && Audio.encodeBeatPattern && Audio.getGroovePreset)
      ? Audio.encodeBeatPattern(Audio.getGroovePreset('pop').grid)
      : state.beatPattern;
    if (state.groove === 'custom') state.groove = 'pop';
    state.muteChords = false;
    state.muteBass = false;
    state.muteMelody = false;
    state.muteDrums = false;
    state.buildMode = 'build';
    selectedChordObj = null;
    selectedProgIndex = -1;
    saveState();
    renderAll();
    showToast('Cleared all song sections — press Undo (Ctrl+Z) anytime to restore');
  }

  function resetAllSongFilters() {
    state.filters = {
      exactKeyOnly: false,
      prefixOnly: false,
      genre: 'ALL',
      era: 'ALL',
      sortBy: 'popular',
      search: '',
      searchAllSongs: false,
      starredOnly: false
    };
    if (dom.songSearchInput) dom.songSearchInput.value = '';
    if (dom.genreFilterSelect) dom.genreFilterSelect.value = 'ALL';
    if (dom.eraFilterSelect) dom.eraFilterSelect.value = 'ALL';
    if (dom.sortOrderSelect) dom.sortOrderSelect.value = 'popular';
    visibleSongLimit = 50;
    saveState();
    renderAll();
    showToast('Reset all Hit Song Matcher filters');
  }

  function setTipAttrs(el, tip) {
    if (!el || !tip) return;
    if (tip.title) el.setAttribute('data-tip-title', tip.title);
    if (tip.badge) el.setAttribute('data-tip-badge', tip.badge);
    if (tip.tone) el.setAttribute('data-tip-tone', tip.tone);
    if (tip.body) el.setAttribute('data-tip-body', tip.body);
    if (tip.meta) el.setAttribute('data-tip-meta', tip.meta);
    if (tip.hint) el.setAttribute('data-tip-hint', tip.hint);
  }

  var STATIC_CONTROL_TIPS = {
    'auto-key-btn': {
      title: 'Auto-Key Window Detector',
      badge: 'Harmonic Lens',
      tone: 'cyan',
      body: 'Analyzes chords you press to align the golden 7-chord window around the true tonic center.',
      hint: 'Turn OFF (Key Locked) to experiment with borrowed chords or modal mixture without rotating the key.'
    },
    'voice-leading-btn': {
      title: 'Smooth Voice-Leading Inversions',
      badge: 'Pro Keyboard Voicings',
      tone: 'cyan',
      body: 'Automatically flips chord tones into the closest inversion so chords glide smoothly without big jumpy leaps—the secret behind warm studio piano & synth tracks.',
      hint: 'Keep ON for legato ballads and pop; turn OFF to hear root-position block triads.'
    },
    'ext-mode-select': {
      title: 'Chord Color & Extensions',
      badge: 'Harmonic Spice',
      tone: 'violet',
      body: 'Transforms plain triads on the wheel into lush maj7, m7, Dom 7, sus2, sus4, add9, or 9th radio voicings.',
      hint: 'Try Auto 7ths or add9 on Verses and Bridges for instant sophistication.'
    },
    'recipes-btn': {
      title: 'Classic Progression Recipes',
      badge: '14 Songwriting Formulas',
      tone: 'gold',
      body: 'Loads proven templates (Pop Axis, Royal Road, 50s Doo-Wop, Borrowed iv Heartbreak, Andalusian, Neo-Soul ii–V) transposed to your current key.',
      hint: 'Great when starting a brand new section from scratch.'
    },
    'song-builder-btn': {
      title: 'Multi-Loop Full Song Builder',
      badge: 'Intro → Outro Architect',
      tone: 'cyan',
      body: 'Opens the 6-part Song Builder where every section gets its own chord loop, groove, bass feel, 1×/2× repeat count, transition seam coach, and paired section suggestions.',
      hint: 'Click to build Verses, Pre-Choruses, Choruses & Bridges side by side.'
    },
    'suggest-section-btn': {
      title: 'Context-Aware Section Suggester',
      badge: 'Contrasting Harmony',
      tone: 'emerald',
      body: 'Examines the active section (e.g. Chorus vs Verse) and loads a contrasting chord progression in key so every new part elevates the song.',
      hint: 'Click repeatedly to cycle 6 hit variations for the active section!'
    },
    'modulate-btn': {
      title: 'Key Modulation & Pivot Portal',
      badge: 'Bridge & Chorus Key Shifts',
      tone: 'violet',
      body: 'Guides classic key changes: +1 half-step final chorus adrenalize lift, relative Major↔Minor flips sharing all 7 chords, or Circle of Fifths ±1 turns.',
      hint: 'Use "Add Prep V7 + Modulate" for an unforgettable Bridge → Final Chorus lift.'
    },
    'copy-section-btn': {
      title: 'Clone Section (+1 Octave Lift)',
      badge: 'Arrangement Multiplier',
      tone: 'cyan',
      body: 'Duplicates active chords, melody, and lyrics into another part with an optional +1 octave topline lift.',
      hint: 'Copy Chorus → Pre-Chorus or Finale cleanly in two clicks.'
    },
    'play-loop-btn': {
      title: 'Active Section Loop Transport',
      badge: 'Spacebar Shortcut',
      tone: 'gold',
      body: 'Plays the currently active section loop honoring its custom beat lengths (2b/4b/8b), groove, bass feel, and stems.',
      hint: 'Tweak chords or melody live while looping!'
    },
    'play-arrangement-btn': {
      title: 'Full Multi-Loop Arrangement Player',
      badge: 'Plays Intro → Outro',
      tone: 'emerald',
      body: 'Chains all populated song sections in order (with per-section groove & bass switches and repeat counts) so you hear your entire song flow together.',
      hint: 'Customize section grooves and order in the Song Builder tab!'
    },
    'quick-chord-input': {
      title: 'Freeform Chords & Roman Numerals',
      badge: 'Speed Input',
      tone: 'cyan',
      body: 'Type chords (C G/B Am F) or key-relative Roman numerals (I V/7 vi IV iv or V7/vi) separated by spaces or dashes.',
      hint: 'Roman numerals transpose automatically into whatever key is selected!'
    },
    'toggle-arc-viz-btn': {
      title: 'Harmonic Tension & 4-Voice Arc',
      badge: 'Voice-Leading X-Ray',
      tone: 'cyan',
      body: 'Plots harmonic tension (gold curve) above 4 smooth voice lines. Gold dashes show held common tones; green lines highlight magnetic ½-step resolutions.',
      hint: 'Great Verses dip & rise smoothly while Choruses peak near Dominant tension before resolving.'
    },
    'lefty-guitar-btn': {
      title: 'Left-Handed Guitar Orientation',
      badge: 'Mirror Fretboard',
      tone: 'cyan',
      body: 'Flips both the chord box diagram and the 12-fret interactive guitar neck horizontally for left-handed players.',
      hint: 'Click any dot on the neck map below to audition real guitar fret pitches.'
    },
    'fretboard-mode-btn': {
      title: 'Guitar Scale Filter',
      badge: 'Lead vs Rhythm Focus',
      tone: 'emerald',
      body: 'Switch between showing all 7 in-key scale notes across 12 frets vs highlighting only safe Pentatonic Hook & Chord Tones.',
      hint: 'Gold = chord root, Coral = chord tones, Cyan = zero-clash pentatonic melody notes.'
    },
    'harmony-voice-btn': {
      title: '+3rd Diatonic Vocal Harmony',
      badge: 'Chorus Lift Layer',
      tone: 'violet',
      body: 'Generates a scale-aware 3rd interval harmony above your melody notes during playback and 5-Track MIDI/WAV export.',
      hint: 'Enable on Choruses (or per-section in Song Builder) for instant double-tracked radio energy.'
    },
    'syncopate-melody-btn': {
      title: 'Pop 8th-Note Syncopation',
      badge: 'Rhythmic Pocket',
      tone: 'coral',
      body: 'Anticipates square downbeat melody notes onto upbeat 8th-note subdivisions—classic modern pop/R&B vocal phrasing.',
      hint: 'Hover any Piano Roll cell to see Beat & Chord-Tone color.'
    },
    'echo-motif-btn': {
      title: 'Echo Bar 1 → Bar 3 (AA\'BA)',
      badge: 'Hit Song Symmetry',
      tone: 'gold',
      body: 'Clones your Bar 1 rhythmic motif into Bar 3 and snaps pitches onto Bar 3 harmony—the #1 melodic structure in Top 40 hits.',
      hint: 'Creates instant catchiness so listeners predict and sing along.'
    },
    'snap-key-btn': {
      title: 'Snap Melody to Chord & Key',
      badge: 'Harmonic Glue',
      tone: 'emerald',
      body: 'Quantizes strong beats onto active chord tones and passing notes onto in-key scale notes without erasing your rhythm.',
      hint: 'Useful right after Hum-to-Roll mic recording or random mutation.'
    },
    'sync-lyrics-to-melody-btn': {
      title: 'Syllables → Musical Melody',
      badge: 'Prosody Engine',
      tone: 'gold',
      body: 'Counts syllables in each lyric line and sculpts an expressive 8th-note vocal melody matched bar-for-bar to your chord changes.',
      hint: 'Match your syllable count badge (♪) on the right for effortless singability.'
    },
    'ai-cowrite-btn': {
      title: 'Cloud Vertex AI Songwriter Co-Producer',
      badge: 'Gemini + Theory',
      tone: 'cyan',
      body: 'Generates complete chords, harmonic rhythm beats, melody style, and rhyming lyrics tailored to your active key & BPM.',
      hint: 'Use custom moods or preset buttons to brainstorm a contrasting Bridge or Chorus fast.'
    },
    'export-hub-btn': {
      title: '9-Format Studio Export Suite',
      badge: 'DAW & Sheet Music Ready',
      tone: 'emerald',
      body: 'Export 6-Track MIDI, Stereo WAV, 4 Isolated WAV Stems, ChordPro, ABC Notation, MusicXML 4.0, 6-String Guitar Tab, Printable Lead Sheet/PDF, and Markdown/JSON.',
      hint: 'Switch between Section Only or Full Arrangement scope inside the modal.'
    },
    'beat-studio-btn': {
      title: '16-Step Beat Studio & Swing Pocket',
      badge: 'Drum Machine',
      tone: 'cyan',
      body: 'Program Kick, Snare/Clap, Closed/Open Hat, and Shaker/Toms per 16th step, dial Swing 0–65%, pick 4 Drum Kits, trigger Fills, and pin custom grooves per section.',
      hint: 'Works standalone with ▶ Drums Only even before adding any chords!'
    },
    'fretboard-play-arp-btn': {
      title: 'Play & Learn Chord Arpeggio',
      badge: 'Interactive Guitar Coach',
      tone: 'gold',
      body: 'Walks across strings in order, lighting up each note along the active CAGED voicing or Arpeggio Box while plucking real acoustic guitar synthesis.',
      hint: 'Switch Labels to Intervals (R, 3, 5, ♭7) to memorize movable shapes fast.'
    },
    'fretboard-play-hook-btn': {
      title: 'Play & Learn Pentatonic Hook Riff',
      badge: 'Melodic Riff Coach',
      tone: 'cyan',
      body: 'Performs a singable ascending/resolving pentatonic riff right inside the active Hook Box pocket so you can copy the shape under your fingers.',
      hint: 'Automatically spotlights the 4-fret Hook Box when Chord Shape focus is active.'
    },
    'fretboard-label-btn': {
      title: 'Notes vs Scale/Chord Intervals',
      badge: 'Theory Reading Mode',
      tone: 'violet',
      body: 'Toggle fretboard dots between absolute note pitches (C, E, G) and movable chord intervals (R, ♭3, 3, 5, ♭7) relative to the selected chord.',
      hint: 'Intervals teach you how a single arpeggio box moves into every key.'
    }
  };

  var currentTooltipEl = null;
  var lastPointerType = (global.matchMedia && global.matchMedia('(pointer: coarse)').matches) ? 'touch' : 'mouse';

  function renderTooltipContent(tip) {
    if (!dom.theoryTooltip || !tip) return;
    dom.theoryTooltip.textContent = '';

    var head = document.createElement('div');
    head.className = 'tip-head';
    var titleEl = document.createElement('span');
    titleEl.className = 'tip-title';
    titleEl.textContent = tip.title || '';
    head.appendChild(titleEl);

    if (tip.badge) {
      var safeTone = String(tip.tone || '').replace(/[^a-z0-9_-]/gi, '');
      var badgeEl = document.createElement('span');
      badgeEl.className = 'tip-badge' + (safeTone ? (' tone-' + safeTone) : '');
      badgeEl.textContent = tip.badge || '';
      head.appendChild(badgeEl);
    }
    dom.theoryTooltip.appendChild(head);

    var bodyEl = document.createElement('div');
    bodyEl.className = 'tip-body';
    bodyEl.textContent = tip.body || '';
    dom.theoryTooltip.appendChild(bodyEl);

    if (tip.meta) {
      var metaEl = document.createElement('div');
      metaEl.className = 'tip-meta';
      metaEl.textContent = tip.meta || '';
      dom.theoryTooltip.appendChild(metaEl);
    }
    if (tip.hint) {
      var hintEl = document.createElement('div');
      hintEl.className = 'tip-hint';
      hintEl.textContent = tip.hint || '';
      dom.theoryTooltip.appendChild(hintEl);
    }
  }

  function positionTooltip(anchorEl, pointerX, pointerY) {
    if (!dom.theoryTooltip) return;
    var vw = global.innerWidth || 1280;
    var vh = global.innerHeight || 800;
    var rect = dom.theoryTooltip.getBoundingClientRect();
    var w = rect.width || 300;
    var h = rect.height || 130;
    var targetRect = anchorEl && anchorEl.getBoundingClientRect ? anchorEl.getBoundingClientRect() : null;
    var left;
    var top;
    if (typeof pointerX === 'number' && typeof pointerY === 'number' && (pointerX > 0 || pointerY > 0)) {
      left = pointerX + 16;
      top = pointerY + 18;
      if (left + w > vw - 12) left = pointerX - w - 16;
      if (top + h > vh - 12) top = pointerY - h - 14;
    } else if (targetRect) {
      left = targetRect.left + (targetRect.width / 2) - (w / 2);
      top = targetRect.bottom + 10;
      if (top + h > vh - 12) top = targetRect.top - h - 10;
    } else {
      left = 16;
      top = 16;
    }
    left = Math.max(10, Math.min(vw - w - 10, left));
    top = Math.max(10, Math.min(vh - h - 10, top));
    dom.theoryTooltip.style.left = Math.round(left) + 'px';
    dom.theoryTooltip.style.top = Math.round(top) + 'px';
  }

  function extractTipFromElement(el) {
    if (!el) return null;
    if (el.hasAttribute('data-tip-title')) {
      return {
        title: el.getAttribute('data-tip-title') || '',
        badge: el.getAttribute('data-tip-badge') || '',
        tone: el.getAttribute('data-tip-tone') || 'cyan',
        body: el.getAttribute('data-tip-body') || '',
        meta: el.getAttribute('data-tip-meta') || '',
        hint: el.getAttribute('data-tip-hint') || ''
      };
    }
    if (el.id && STATIC_CONTROL_TIPS[el.id]) {
      return STATIC_CONTROL_TIPS[el.id];
    }
    return null;
  }

  function showTooltipForElement(el, clientX, clientY) {
    if (!dom.theoryTooltip || state.tooltipsEnabled === false || !el) return false;
    var tip = extractTipFromElement(el);
    if (!tip) return false;
    if (currentTooltipEl && currentTooltipEl !== el) {
      var oldStashed = currentTooltipEl.getAttribute('data-stashed-title');
      if (oldStashed) {
        currentTooltipEl.setAttribute('title', oldStashed);
        currentTooltipEl.removeAttribute('data-stashed-title');
      }
      if (currentTooltipEl.getAttribute('data-temp-aria-label') === '1') {
        currentTooltipEl.removeAttribute('aria-label');
        currentTooltipEl.removeAttribute('data-temp-aria-label');
      }
      if (currentTooltipEl.getAttribute('aria-describedby') === 'theory-tooltip') {
        currentTooltipEl.removeAttribute('aria-describedby');
      }
    }
    currentTooltipEl = el;
    if (el.hasAttribute('title') && !el.hasAttribute('data-stashed-title')) {
      var origTitle = el.getAttribute('title') || '';
      if (origTitle && !el.hasAttribute('aria-label') && !(el.textContent || '').trim()) {
        el.setAttribute('aria-label', origTitle);
        el.setAttribute('data-temp-aria-label', '1');
      }
      el.setAttribute('data-stashed-title', origTitle);
      el.removeAttribute('title');
    }
    el.setAttribute('aria-describedby', 'theory-tooltip');
    renderTooltipContent(tip);
    dom.theoryTooltip.classList.add('is-visible');
    dom.theoryTooltip.setAttribute('aria-hidden', 'false');
    positionTooltip(el, clientX, clientY);
    return true;
  }

  function hideTheoryTooltip() {
    if (currentTooltipEl) {
      var stashed = currentTooltipEl.getAttribute('data-stashed-title');
      if (stashed) {
        currentTooltipEl.setAttribute('title', stashed);
        currentTooltipEl.removeAttribute('data-stashed-title');
      }
      if (currentTooltipEl.getAttribute('data-temp-aria-label') === '1') {
        currentTooltipEl.removeAttribute('aria-label');
        currentTooltipEl.removeAttribute('data-temp-aria-label');
      }
      if (currentTooltipEl.getAttribute('aria-describedby') === 'theory-tooltip') {
        currentTooltipEl.removeAttribute('aria-describedby');
      }
      currentTooltipEl = null;
    }
    if (dom.theoryTooltip) {
      dom.theoryTooltip.classList.remove('is-visible');
      dom.theoryTooltip.setAttribute('aria-hidden', 'true');
    }
  }

  function findTooltipHost(target) {
    var cur = target;
    while (cur && cur !== document.body && cur !== document) {
      if (cur.nodeType === 1) {
        if (cur.hasAttribute('data-tip-title') || (cur.id && STATIC_CONTROL_TIPS[cur.id])) {
          return cur;
        }
      }
      cur = cur.parentNode;
    }
    return null;
  }

  function initTheoryTooltips() {
    if (!dom.theoryTooltip) return;
    document.addEventListener('pointerover', function (ev) {
      lastPointerType = ev.pointerType || 'mouse';
      if (ev.pointerType === 'touch' || state.tooltipsEnabled === false) return;
      var host = findTooltipHost(ev.target);
      if (host) {
        showTooltipForElement(host, ev.clientX, ev.clientY);
      } else {
        hideTheoryTooltip();
      }
    });
    document.addEventListener('pointermove', function (ev) {
      if (!currentTooltipEl || ev.pointerType === 'touch' || state.tooltipsEnabled === false) return;
      if (dom.theoryTooltip.classList.contains('is-visible')) {
        positionTooltip(currentTooltipEl, ev.clientX, ev.clientY);
      }
    });
    document.addEventListener('pointerout', function (ev) {
      if (!currentTooltipEl) return;
      if (!ev.relatedTarget || !findTooltipHost(ev.relatedTarget)) {
        hideTheoryTooltip();
      }
    });
    document.addEventListener('focusin', function (ev) {
      if (state.tooltipsEnabled === false || lastPointerType === 'touch') return;
      var host = findTooltipHost(ev.target);
      if (host) showTooltipForElement(host);
    });
    document.addEventListener('focusout', function () {
      hideTheoryTooltip();
    });
    document.addEventListener('pointerdown', function (ev) {
      lastPointerType = ev.pointerType || 'mouse';
      hideTheoryTooltip();
    });
    document.addEventListener('touchstart', function () {
      lastPointerType = 'touch';
      hideTheoryTooltip();
    }, { passive: true });
    document.addEventListener('scroll', hideTheoryTooltip, { capture: true, passive: true });
    global.addEventListener('resize', hideTheoryTooltip);
  }

  function syncTransportButtons() {
    var isLoopPlaying = Audio.isPlaying() && activePlaybackMode === 'loop' && (!activeLoopSectionName || activeLoopSectionName === state.activeSection);
    var isDrumsPlaying = Audio.isPlaying() && activePlaybackMode === 'drums';
    if (dom.playLoopBtn) {
      dom.playLoopBtn.classList.toggle('is-playing', isLoopPlaying || isDrumsPlaying);
      dom.playLoopBtn.classList.toggle('is-primary', !isLoopPlaying && !isDrumsPlaying);
      dom.playLoopBtn.textContent = isLoopPlaying ? '■ Stop Loop' : (isDrumsPlaying ? '■ Stop Drums' : '▶ Play Loop');
    }
    var isArrPlaying = Audio.isPlaying() && activePlaybackMode === 'arrangement';
    if (dom.playArrangementBtn) {
      dom.playArrangementBtn.classList.toggle('is-playing', isArrPlaying);
      dom.playArrangementBtn.textContent = isArrPlaying ? '■ Stop All' : 'Play All';
    }
    if (dom.builderPlaySongBtn) {
      dom.builderPlaySongBtn.classList.toggle('is-playing', isArrPlaying);
      dom.builderPlaySongBtn.textContent = isArrPlaying ? '■ Stop Full Song' : '▶ Play Full Song';
    }
    if (dom.mobPlayBtn) {
      var anyPlaying = Audio.isPlaying();
      dom.mobPlayBtn.classList.toggle('is-playing', anyPlaying);
      var iconEl = dom.mobPlayBtn.querySelector('.mob-nav-icon');
      var lblEl = dom.mobPlayBtn.querySelector('.mob-nav-label');
      if (iconEl) iconEl.textContent = anyPlaying ? '■' : '▶';
      if (lblEl) lblEl.textContent = anyPlaying ? 'Stop' : 'Play';
    }
    if (dom.zenPlayBtn) {
      var zenAnyPlaying = Audio.isPlaying();
      dom.zenPlayBtn.classList.toggle('is-playing', zenAnyPlaying);
      dom.zenPlayBtn.textContent = zenAnyPlaying ? '■ Stop' : '▶ Loop';
    }
    if (dom.zenSectionTabs) {
      var zTabs = dom.zenSectionTabs.querySelectorAll('.zen-sec-tab');
      var zLoopPlaying = Audio.isPlaying() && activePlaybackMode === 'loop';
      for (var zt = 0; zt < zTabs.length; zt++) {
        var zSec = zTabs[zt].getAttribute('data-zen-sec');
        zTabs[zt].classList.toggle('is-playing', Boolean(zLoopPlaying && activeLoopSectionName === zSec));
      }
    }
  }

  function renderSectionTabs() {
    var hadTabFocus = dom.sectionTabs.contains(document.activeElement);
    dom.sectionTabs.innerHTML = '';
    for (var i = 0; i < SECTION_NAMES.length; i++) {
      var name = SECTION_NAMES[i];
      var sec = state.sections[name] || { chords: [] };
      var isSecActive = state.activeSection === name;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'sec-tab-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      btn.className = 'section-tab' + (isSecActive ? ' is-active' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', isSecActive ? 'true' : 'false');
      btn.setAttribute('aria-controls', 'progression-strip');
      btn.setAttribute('aria-label', name + ' (' + sec.chords.length + (sec.chords.length === 1 ? ' chord)' : ' chords)'));
      btn.tabIndex = isSecActive ? 0 : -1;
      if (isSecActive && dom.progressionStrip) {
        dom.progressionStrip.setAttribute('aria-labelledby', btn.id);
      }

      var labelSpan = document.createElement('span');
      labelSpan.textContent = name;
      btn.appendChild(labelSpan);

      var countSpan = document.createElement('span');
      countSpan.className = 'sec-count';
      countSpan.setAttribute('aria-hidden', 'true');
      countSpan.textContent = String(sec.chords.length);
      btn.appendChild(countSpan);

      var roleInfo = Theory.getSectionRoleInfo ? Theory.getSectionRoleInfo(name) : null;
      if (roleInfo) {
        setTipAttrs(btn, {
          title: name + ' Section  •  ' + roleInfo.roleBadge,
          badge: sec.chords.length + ' Chords • ' + (sec.groove || 'Global Groove'),
          tone: roleInfo.roleTone,
          body: roleInfo.summary,
          meta: 'Tips: ' + roleInfo.theoryTip,
          hint: 'Click to edit "' + name + '" on the Wheel, or open Song Builder to loop & pair all 6 parts.'
        });
      }

      (function (secName) {
        btn.addEventListener('click', function () {
          state.activeSection = secName;
          selectedProgIndex = -1;
          saveState();
          renderAll();
        });
      })(name);

      dom.sectionTabs.appendChild(btn);
    }

    if (hadTabFocus) {
      var activeSecTab = dom.sectionTabs.querySelector('.section-tab.is-active');
      if (activeSecTab) activeSecTab.focus({ preventScroll: true });
    }
    syncTransportButtons();
  }

  function openReharmPopover(anchorBtn, chordIndex) {
    if (openReharmIndex === chordIndex && dom.reharmPopover && dom.reharmPopover.classList.contains('is-open')) {
      closeReharmPopover(true);
      return;
    }
    var sec = getActiveSectionData();
    var sym = sec.chords[chordIndex];
    var chordObj = Theory.parseChord(sym);
    if (!chordObj) return;
    openReharmIndex = chordIndex;
    reharmReturnIndex = chordIndex;

    var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
    var options = Theory.getReharmonizeOptions(chordObj, analysis);

    dom.reharmPopover.textContent = '';
    var header = document.createElement('div');
    header.className = 'voicing-box-title';
    var hSpan = document.createElement('span');
    hSpan.textContent = 'Spice Up ';
    var hStrong = document.createElement('strong');
    hStrong.textContent = chordObj.symbol;
    hSpan.appendChild(hStrong);
    header.appendChild(hSpan);
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'prog-mini-btn';
    closeBtn.textContent = '✕';
    closeBtn.setAttribute('aria-label', 'Close chord spice popover');
    closeBtn.title = 'Close chord spice popover (Esc)';
    closeBtn.addEventListener('click', function () { closeReharmPopover(true); });
    header.appendChild(closeBtn);
    dom.reharmPopover.appendChild(header);

    // Move Left / Right / Duplicate + Duration controls
    var actionBar = document.createElement('div');
    actionBar.className = 'reharm-actions-bar';
    ensureSectionBeats(sec);

    var leftBtn = document.createElement('button');
    leftBtn.type = 'button';
    leftBtn.className = 'studio-btn is-sm';
    leftBtn.textContent = '◀ Move Left';
    leftBtn.disabled = chordIndex === 0;
    leftBtn.addEventListener('click', function () {
      if (chordIndex <= 0) return;
      pushHistory();
      ensureSectionBeats(sec);
      var tmp = sec.chords[chordIndex - 1];
      sec.chords[chordIndex - 1] = sec.chords[chordIndex];
      sec.chords[chordIndex] = tmp;
      var tmpBeat = sec.chordBeats[chordIndex - 1];
      sec.chordBeats[chordIndex - 1] = sec.chordBeats[chordIndex];
      sec.chordBeats[chordIndex] = tmpBeat;
      selectedProgIndex = chordIndex - 1;
      reharmReturnIndex = chordIndex - 1;
      syncMelodyToSectionHarmony(sec, state.tonicPc, state.tonicPc);
      saveState();
      renderAll();
      closeReharmPopover(true);
    });

    var rightBtn = document.createElement('button');
    rightBtn.type = 'button';
    rightBtn.className = 'studio-btn is-sm';
    rightBtn.textContent = 'Move Right ▶';
    rightBtn.disabled = chordIndex >= sec.chords.length - 1;
    rightBtn.addEventListener('click', function () {
      if (chordIndex >= sec.chords.length - 1) return;
      pushHistory();
      ensureSectionBeats(sec);
      var tmp = sec.chords[chordIndex + 1];
      sec.chords[chordIndex + 1] = sec.chords[chordIndex];
      sec.chords[chordIndex] = tmp;
      var tmpBeat = sec.chordBeats[chordIndex + 1];
      sec.chordBeats[chordIndex + 1] = sec.chordBeats[chordIndex];
      sec.chordBeats[chordIndex] = tmpBeat;
      selectedProgIndex = chordIndex + 1;
      reharmReturnIndex = chordIndex + 1;
      syncMelodyToSectionHarmony(sec, state.tonicPc, state.tonicPc);
      saveState();
      renderAll();
      closeReharmPopover(true);
    });

    var dupBtn = document.createElement('button');
    dupBtn.type = 'button';
    dupBtn.className = 'studio-btn is-sm';
    dupBtn.textContent = '⧉ Duplicate';
    dupBtn.addEventListener('click', function () {
      pushHistory();
      ensureSectionBeats(sec);
      sec.chords.splice(chordIndex + 1, 0, sym);
      sec.chordBeats.splice(chordIndex + 1, 0, sec.chordBeats[chordIndex] || 4);
      selectedProgIndex = chordIndex + 1;
      reharmReturnIndex = chordIndex + 1;
      syncMelodyToSectionHarmony(sec, state.tonicPc, state.tonicPc);
      saveState();
      renderAll();
      closeReharmPopover(true);
    });

    actionBar.appendChild(leftBtn);
    actionBar.appendChild(rightBtn);
    actionBar.appendChild(dupBtn);
    dom.reharmPopover.appendChild(actionBar);

    var beatsBar = document.createElement('div');
    beatsBar.className = 'reharm-actions-bar';
    var curBeat = sec.chordBeats[chordIndex] || 4;
    [2, 4, 8].forEach(function (bLen) {
      var bBtn = document.createElement('button');
      bBtn.type = 'button';
      bBtn.className = 'studio-btn is-sm' + (curBeat === bLen ? ' is-active' : '');
      bBtn.setAttribute('aria-pressed', curBeat === bLen ? 'true' : 'false');
      bBtn.textContent = bLen + ' Beats' + (bLen === 2 ? ' (½ bar)' : (bLen === 8 ? ' (2 bars)' : ' (1 bar)'));
      bBtn.addEventListener('click', function () {
        pushHistory();
        ensureSectionBeats(sec);
        var oldBeatsPop = sec.chordBeats.slice();
        sec.chordBeats[chordIndex] = bLen;
        syncMelodyToSectionHarmony(sec, state.tonicPc, state.tonicPc, sec.chords, oldBeatsPop);
        saveState();
        renderAll();
        closeReharmPopover(true);
      });
      beatsBar.appendChild(bBtn);
    });
    dom.reharmPopover.appendChild(beatsBar);

    var groups = {};
    for (var i = 0; i < options.length; i++) {
      var g = options[i].group;
      if (!groups[g]) groups[g] = [];
      groups[g].push(options[i]);
    }

    Object.keys(groups).forEach(function (gName) {
      var gDiv = document.createElement('div');
      var gTitle = document.createElement('div');
      gTitle.className = 'reharm-group-title';
      gTitle.textContent = gName;
      gDiv.appendChild(gTitle);

      var wrap = document.createElement('div');
      wrap.className = 'reharm-options-wrap';
      var list = groups[gName];
      for (var j = 0; j < list.length; j++) {
        (function (opt) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'reharm-opt-btn';
          b.textContent = opt.label;
          b.title = opt.reason;
          b.addEventListener('click', function () {
            pushHistory();
            ensureSectionBeats(sec);
            var parsed = Theory.parseChord(opt.symbol);
            if (opt.insertBefore) {
              sec.chords.splice(chordIndex, 0, opt.symbol);
              sec.chordBeats.splice(chordIndex, 0, 2);
              selectedProgIndex = chordIndex;
            } else {
              sec.chords[chordIndex] = opt.symbol;
              selectedProgIndex = chordIndex;
            }
            if (parsed) {
              selectedChordObj = parsed;
              playChordObject(parsed);
            }
            syncMelodyToSectionHarmony(sec, state.tonicPc, state.tonicPc);
            saveState();
            renderAll();
            closeReharmPopover(true);
          });
          wrap.appendChild(b);
        })(list[j]);
      }
      gDiv.appendChild(wrap);
      dom.reharmPopover.appendChild(gDiv);
    });

    if (!dom.reharmPopover._boundTrap) {
      dom.reharmPopover._boundTrap = true;
      dom.reharmPopover.addEventListener('keydown', function (ev) {
        if (ev.key === 'Tab' && dom.reharmPopover.classList.contains('is-open')) {
          var focusables = Array.prototype.slice.call(dom.reharmPopover.querySelectorAll('button:not(:disabled)'));
          if (focusables.length === 0) return;
          var first = focusables[0];
          var last = focusables[focusables.length - 1];
          if (ev.shiftKey && document.activeElement === first) {
            ev.preventDefault();
            last.focus();
          } else if (!ev.shiftKey && document.activeElement === last) {
            ev.preventDefault();
            first.focus();
          }
        }
      });
    }

    var rect = anchorBtn.getBoundingClientRect();
    var left = Math.min(global.innerWidth - 315, Math.max(12, rect.left));
    var top = Math.min(global.innerHeight - 370, rect.bottom + 6);
    dom.reharmPopover.style.left = left + 'px';
    dom.reharmPopover.style.top = top + 'px';
    dom.reharmPopover.classList.add('is-open');

    var firstFocus = dom.reharmPopover.querySelector('button:not(:disabled)');
    if (firstFocus) firstFocus.focus({ preventScroll: true });
  }

  function closeReharmPopover(restoreFocus) {
    var retIdx = reharmReturnIndex;
    openReharmIndex = -1;
    if (dom.reharmPopover) {
      dom.reharmPopover.classList.remove('is-open');
    }
    if (restoreFocus && dom.progressionStrip && retIdx >= 0) {
      var targetCard = dom.progressionStrip.querySelector('.prog-card[data-prog-idx="' + retIdx + '"]');
      var spiceBtn = targetCard ? targetCard.querySelector('.prog-spice-btn') : null;
      if (spiceBtn) spiceBtn.focus({ preventScroll: true });
    }
  }

  function renderHarmonicArcPanel() {
    if (!dom.harmonicArcViz || !Visuals || !Visuals.renderHarmonicArcSvg || state.showArcViz === false) return;
    var sec = getActiveSectionData();
    var chordObjs = getActiveChordObjects();
    var visualItems = Theory.analyzeProgressionVisuals(chordObjs, state.tonicPc, state.modeKey, state.smartVoiceLeading, getChordBeatsForSection(sec));
    Visuals.renderHarmonicArcSvg(dom.harmonicArcViz, visualItems, playingChordIdx, selectedProgIndex, function (idx) {
      var objs = getActiveChordObjects();
      if (objs[idx]) {
        selectedProgIndex = idx;
        selectedChordObj = objs[idx];
        playChordObject(objs[idx]);
        renderAll();
      }
    });
  }

  function updateProgressionPlayhead(playIdx, songPreviewStep) {
    if (dom.progressionStrip) {
      var cards = dom.progressionStrip.querySelectorAll('.prog-card');
      for (var i = 0; i < cards.length; i++) {
        var cIdx = Number(cards[i].getAttribute('data-prog-idx'));
        cards[i].classList.toggle('is-playing', playIdx >= 0 && cIdx === playIdx);
        cards[i].classList.toggle('is-selected', selectedProgIndex >= 0 && cIdx === selectedProgIndex);
      }
    }
    if (dom.mobileProgBar) {
      var mBtns = dom.mobileProgBar.querySelectorAll('.mob-prog-pills [data-mprog-idx]');
      for (var m = 0; m < mBtns.length; m++) {
        var mIdx = Number(mBtns[m].getAttribute('data-mprog-idx'));
        mBtns[m].classList.toggle('is-playing', playIdx >= 0 && mIdx === playIdx);
        mBtns[m].classList.toggle('is-active', playIdx !== mIdx && selectedProgIndex >= 0 && mIdx === selectedProgIndex);
      }
    }
    if (dom.harmonicArcViz) {
      var arcNodes = dom.harmonicArcViz.querySelectorAll('[data-arc-idx]');
      for (var a = 0; a < arcNodes.length; a++) {
        var aIdx = Number(arcNodes[a].getAttribute('data-arc-idx'));
        arcNodes[a].classList.toggle('is-playing', playIdx >= 0 && aIdx === playIdx);
        arcNodes[a].classList.toggle('is-selected', selectedProgIndex >= 0 && aIdx === selectedProgIndex);
      }
    }
    if (dom.zenProgStrip) {
      var zPills = dom.zenProgStrip.querySelectorAll('[data-zprog-idx]');
      for (var zp = 0; zp < zPills.length; zp++) {
        var zpIdx = Number(zPills[zp].getAttribute('data-zprog-idx'));
        zPills[zp].classList.toggle('is-playing', playIdx >= 0 && zpIdx === playIdx);
        zPills[zp].classList.toggle('is-selected', playIdx !== zpIdx && selectedProgIndex >= 0 && zpIdx === selectedProgIndex);
      }
    }
    if (dom.zenWheelStage && mobileView === 'zen') {
      renderZenMelodyBar();
    }
    if (typeof songPreviewStep === 'number' && dom.songList) {
      var prevCards = dom.songList.querySelectorAll('.song-card[data-song-id]');
      for (var s = 0; s < prevCards.length; s++) {
        var isTargetSong = previewSongId && prevCards[s].getAttribute('data-song-id') === String(previewSongId);
        var pills = prevCards[s].querySelectorAll('.song-chord-pill');
        for (var p = 0; p < pills.length; p++) {
          pills[p].classList.toggle('is-playing', Boolean(isTargetSong && Number(pills[p].getAttribute('data-pill-idx')) === songPreviewStep));
        }
      }
    }
  }

  function renderProgressionStrip() {
    var chordObjs = getActiveChordObjects();
    var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);

    var focusedCardIdx = -1;
    var focusedRole = null;
    if (dom.progressionStrip && dom.progressionStrip.contains(document.activeElement)) {
      var focusedCard = document.activeElement.closest ? document.activeElement.closest('.prog-card') : null;
      if (focusedCard) {
        focusedCardIdx = Number(focusedCard.getAttribute('data-prog-idx'));
        if (document.activeElement.classList.contains('prog-beats-btn')) focusedRole = '.prog-beats-btn';
        else if (document.activeElement.classList.contains('prog-spice-btn')) focusedRole = '.prog-spice-btn';
        else if (document.activeElement.classList.contains('is-del')) focusedRole = '.is-del';
        else focusedRole = '.prog-chord-name';
      }
    }
    var hadMobClearFocus = Boolean(dom.mobileProgBar && document.activeElement && document.activeElement.id === 'mob-clear-chords-btn');

    dom.progressionStrip.innerHTML = '';

    if (dom.mobileProgBar) {
      dom.mobileProgBar.innerHTML = '';
      var secSelectMob = document.createElement('select');
      secSelectMob.className = 'studio-select mob-sec-select';
      secSelectMob.setAttribute('aria-label', 'Active song section');
      SECTION_NAMES.forEach(function (sn) {
        var sOpt = document.createElement('option');
        sOpt.value = sn;
        var cnt = (state.sections[sn] && state.sections[sn].chords) ? state.sections[sn].chords.length : 0;
        sOpt.textContent = sn + (cnt ? (' (' + cnt + ')') : '');
        secSelectMob.appendChild(sOpt);
      });
      secSelectMob.value = state.activeSection;
      secSelectMob.addEventListener('change', function () {
        state.activeSection = secSelectMob.value;
        selectedProgIndex = -1;
        saveState();
        renderAll();
      });
      dom.mobileProgBar.appendChild(secSelectMob);

      var pillsWrap = document.createElement('div');
      pillsWrap.className = 'mob-prog-pills';
      if (chordObjs.length === 0) {
        var mEmpty = document.createElement('span');
        mEmpty.className = 'song-meta-text';
        mEmpty.textContent = 'Tap wheel to build';
        pillsWrap.appendChild(mEmpty);
      } else {
        for (var mp = 0; mp < chordObjs.length; mp++) {
          (function (mIdx, mCh) {
            var mpBtn = document.createElement('button');
            mpBtn.type = 'button';
            mpBtn.setAttribute('data-mprog-idx', String(mIdx));
            mpBtn.className = 'studio-btn is-sm' + (playingChordIdx === mIdx ? ' is-playing' : (selectedProgIndex === mIdx ? ' is-active' : ''));
            mpBtn.textContent = mCh.symbol;
            mpBtn.addEventListener('click', function () {
              selectedProgIndex = mIdx;
              selectedChordObj = mCh;
              playChordObject(mCh);
              renderAll();
            });
            pillsWrap.appendChild(mpBtn);
          })(mp, chordObjs[mp]);
        }
      }
      dom.mobileProgBar.appendChild(pillsWrap);

      var undoRedoWrap = document.createElement('div');
      undoRedoWrap.className = 'mob-prog-hist';
      var mobUndo = document.createElement('button');
      mobUndo.type = 'button';
      mobUndo.className = 'studio-btn is-sm';
      mobUndo.textContent = '↶';
      mobUndo.setAttribute('aria-label', 'Undo');
      mobUndo.addEventListener('click', undoAction);
      var mobRedo = document.createElement('button');
      mobRedo.type = 'button';
      mobRedo.className = 'studio-btn is-sm';
      mobRedo.textContent = '↷';
      mobRedo.setAttribute('aria-label', 'Redo');
      mobRedo.disabled = redoStack.length === 0;
      mobRedo.addEventListener('click', redoAction);
      var mobClearBtn = document.createElement('button');
      mobClearBtn.id = 'mob-clear-chords-btn';
      mobClearBtn.type = 'button';
      mobClearBtn.className = 'studio-btn is-sm is-danger';
      mobClearBtn.textContent = '✕';
      mobClearBtn.title = 'Clear chords in active section (Undo restores)';
      mobClearBtn.setAttribute('aria-label', 'Clear active section chords');
      mobClearBtn.disabled = chordObjs.length === 0;
      mobClearBtn.addEventListener('click', clearActiveChords);
      var mobAiBtn = document.createElement('button');
      mobAiBtn.id = 'mob-ai-jump-btn';
      mobAiBtn.type = 'button';
      mobAiBtn.className = 'studio-btn is-sm is-cyan';
      mobAiBtn.textContent = '✨ AI';
      mobAiBtn.title = 'Jump to Plain-Language Cloud AI Music Director';
      mobAiBtn.setAttribute('aria-label', 'Ask Cloud AI to modify music');
      mobAiBtn.addEventListener('click', function () {
        setMobileView('wheel');
        if (dom.nlDirectorBar) safeScrollIntoView(dom.nlDirectorBar, 'center');
        if (dom.nlDirectorInput) {
          setTimeout(function () { dom.nlDirectorInput.focus(); }, 60);
        }
      });
      undoRedoWrap.appendChild(mobUndo);
      undoRedoWrap.appendChild(mobRedo);
      undoRedoWrap.appendChild(mobClearBtn);
      undoRedoWrap.appendChild(mobAiBtn);
      dom.mobileProgBar.appendChild(undoRedoWrap);
      if (hadMobClearFocus && chordObjs.length === 0) {
        mobUndo.focus({ preventScroll: true });
      }
    }

    if (chordObjs.length === 0) {
      var emptyWrap = document.createElement('div');
      emptyWrap.className = 'prog-empty-state';

      var msg = document.createElement('div');
      msg.className = 'prog-empty-msg';
      msg.textContent = 'Press any chord on the Circle of Fifths to hear its tone and start narrowing hit songs — or try a starter combo:';
      emptyWrap.appendChild(msg);

      var starters = [
        { label: 'I–V–vi–IV Classic (C–G–Am–F)', chords: ['C', 'G', 'Am', 'F'] },
        { label: 'Creep Borrowed iv (G–B–C–Cm)', chords: ['G', 'B', 'C', 'Cm'] },
        { label: 'ii–V–I Neo-Soul (Dm7–G7–Cmaj7)', chords: ['Dm7', 'G7', 'Cmaj7'] },
        { label: 'Andalusian Minor (Am–G–F–E7)', chords: ['Am', 'G', 'F', 'E7'] }
      ];

      var chipRow = document.createElement('div');
      chipRow.className = 'starter-chips';
      for (var s = 0; s < starters.length; s++) {
        (function (preset) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'starter-chip';
          btn.textContent = preset.label;
          btn.addEventListener('click', function () {
            pushHistory();
            var prevTonicPc = state.tonicPc;
            var sec = getActiveSectionData();
            sec.chords = preset.chords.slice();
            sec.chordBeats = sec.chords.map(function () { return 4; });
            selectedChordObj = Theory.parseChord(sec.chords[0]);
            selectedProgIndex = 0;
            if (state.autoKey) {
              var det = Theory.detectKeyFromChords(getActiveChordObjects());
              state.tonicPc = det.tonicPc;
              state.modeKey = det.modeKey;
            }
            syncMelodyToSectionHarmony(sec, prevTonicPc, state.tonicPc);
            if (selectedChordObj) playChordObject(selectedChordObj);
            saveState();
            renderAll();
          });
          chipRow.appendChild(btn);
        })(starters[s]);
      }

      emptyWrap.appendChild(chipRow);
      dom.progressionStrip.appendChild(emptyWrap);
      dom.progSummaryText.textContent = 'Tap outer bezel to set key • Long-press or Shift+Click to audition';
      renderHarmonicArcPanel();
      return;
    }

    var sec = getActiveSectionData();
    var secBeats = ensureSectionBeats(sec);
    var visualItems = Theory.analyzeProgressionVisuals
      ? Theory.analyzeProgressionVisuals(chordObjs, state.tonicPc, state.modeKey, state.smartVoiceLeading, secBeats)
      : [];
    var romans = [];
    for (var i = 0; i < chordObjs.length; i++) {
      var ch = chordObjs[i];
      var wedge = Theory.findWedgeForChord(ch);
      var func = 'chromatic';
      var roman = Theory.getRomanForChord(ch.rootPc, ch.baseQuality, state.tonicPc, state.modeKey);
      if (wedge) {
        for (var w = 0; w < analysis.wedges.length; w++) {
          if (analysis.wedges[w].id === wedge.ring + '-' + wedge.index) {
            func = analysis.wedges[w].harmonicFunction;
            roman = analysis.wedges[w].roman;
            break;
          }
        }
      }
      romans.push(roman);

      var card = document.createElement('div');
      card.className = 'prog-card func-' + func +
        (selectedProgIndex === i ? ' is-selected' : '') +
        (playingChordIdx === i ? ' is-playing' : '');
      card.setAttribute('data-prog-idx', String(i));
      if (Theory.getChordCardTooltip) {
        setTipAttrs(card, Theory.getChordCardTooltip(ch, i, chordObjs.length, secBeats[i] || 4, visualItems[i] || null, analysis));
      }

      var top = document.createElement('div');
      top.className = 'prog-card-top';

      var stepNum = document.createElement('span');
      stepNum.className = 'prog-step-num';
      stepNum.textContent = String(i + 1);
      top.appendChild(stepNum);

      var tools = document.createElement('div');
      tools.className = 'prog-card-tools';

      var curBeats = (secBeats[i] === 2 || secBeats[i] === 8) ? secBeats[i] : 4;
      var beatsBtn = document.createElement('button');
      beatsBtn.type = 'button';
      beatsBtn.className = 'prog-beats-btn' + (curBeats !== 4 ? ' is-custom' : '');
      beatsBtn.textContent = curBeats + 'b';
      beatsBtn.setAttribute('aria-label', 'Bar ' + (i + 1) + ' ' + ch.symbol + ' duration: ' + curBeats + ' beats. Click to cycle 4, 2, or 8 beats.');
      beatsBtn.title = 'Chord duration: ' + curBeats + ' beats (click to cycle 4b → 2b → 8b)';
      (function (idx) {
        beatsBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          pushHistory();
          var curSec = getActiveSectionData();
          ensureSectionBeats(curSec);
          var oldBeatsCard = curSec.chordBeats.slice();
          var cur = curSec.chordBeats[idx] || 4;
          var nxt = cur === 4 ? 2 : (cur === 2 ? 8 : 4);
          curSec.chordBeats[idx] = nxt;
          syncMelodyToSectionHarmony(curSec, state.tonicPc, state.tonicPc, curSec.chords, oldBeatsCard);
          saveState();
          renderAll();
          showToast('Chord #' + (idx + 1) + ' duration set to ' + nxt + ' beats');
        });
      })(i);

      var spiceBtn = document.createElement('button');
      spiceBtn.type = 'button';
      spiceBtn.className = 'prog-mini-btn prog-spice-btn';
      spiceBtn.textContent = '✦';
      spiceBtn.setAttribute('aria-label', 'Spice up, extend, or move ' + ch.symbol + ' at bar ' + (i + 1));
      spiceBtn.title = 'Reharmonize / Add extensions / Slash bass';
      (function (idx, btnRef, chordSym) {
        setTipAttrs(btnRef, {
          title: 'Spice Up ' + chordSym,
          badge: 'Reharmonize & Move',
          tone: 'violet',
          body: 'Add maj7 / m7 / add9 / sus4 color, insert a slash-bass walkdown, try tritone or secondary dominant swaps, or reorder/duplicate this bar.',
          hint: 'Click to open the Chord Spice & Inversion Lab for this chord.'
        });
        btnRef.addEventListener('click', function (ev) {
          ev.stopPropagation();
          openReharmPopover(btnRef, idx);
        });
      })(i, spiceBtn, ch.symbol);

      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'prog-mini-btn is-del';
      delBtn.textContent = '×';
      delBtn.setAttribute('aria-label', 'Remove ' + ch.symbol + ' at bar ' + (i + 1));
      delBtn.title = 'Remove chord';
      (function (idx) {
        delBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          pushHistory();
          var prevTonicPc = state.tonicPc;
          var secData = getActiveSectionData();
          ensureSectionBeats(secData);
          secData.chords.splice(idx, 1);
          secData.chordBeats.splice(idx, 1);
          if (selectedProgIndex >= secData.chords.length) selectedProgIndex = secData.chords.length - 1;
          if (state.autoKey && secData.chords.length > 0) {
            var det = Theory.detectKeyFromChords(getActiveChordObjects());
            state.tonicPc = det.tonicPc;
            state.modeKey = det.modeKey;
          }
          syncMelodyToSectionHarmony(secData, prevTonicPc, state.tonicPc);
          saveState();
          renderAll();
        });
      })(i);

      tools.appendChild(beatsBtn);
      tools.appendChild(spiceBtn);
      tools.appendChild(delBtn);
      top.appendChild(tools);
      card.appendChild(top);

      var cName = document.createElement('button');
      cName.type = 'button';
      cName.className = 'prog-chord-name';
      cName.style.cssText = 'background:none;border:none;padding:0;text-align:left;cursor:pointer;display:block;width:100%;';
      cName.textContent = ch.symbol;
      cName.setAttribute('aria-label', 'Select and hear Bar ' + (i + 1) + ': ' + ch.symbol + ' (' + roman + ')');
      card.appendChild(cName);

      var rName = document.createElement('div');
      rName.className = 'prog-roman';
      rName.textContent = roman;
      card.appendChild(rName);

      var nName = document.createElement('div');
      nName.className = 'prog-notes';
      nName.textContent = ch.noteNames.join(' · ');
      card.appendChild(nName);

      (function (idx, cObj) {
        var didCardPointerPlay = false;
        card.addEventListener('pointerdown', function (ev) {
          if (ev.pointerType !== 'mouse' || ev.button !== 0) return;
          if (ev.target && ev.target.closest && ev.target.closest('.prog-card-tools')) return;
          didCardPointerPlay = true;
          selectedProgIndex = idx;
          selectedChordObj = cObj;
          playChordObject(cObj);
          updateProgressionPlayhead(playingChordIdx);
          renderVoicingsPanel();
        });
        card.addEventListener('click', function (ev) {
          if (ev.target && ev.target.closest && ev.target.closest('.prog-card-tools')) return;
          if (didCardPointerPlay) {
            didCardPointerPlay = false;
            renderAll();
            return;
          }
          selectedProgIndex = idx;
          selectedChordObj = cObj;
          playChordObject(cObj);
          renderAll();
        });
      })(i, ch);

      dom.progressionStrip.appendChild(card);
    }

    if (focusedCardIdx >= 0 && chordObjs.length > 0) {
      var tgtIdx = Math.min(focusedCardIdx, chordObjs.length - 1);
      var tgtCard = dom.progressionStrip.querySelector('.prog-card[data-prog-idx="' + tgtIdx + '"]');
      var tgtBtn = tgtCard ? (tgtCard.querySelector(focusedRole) || tgtCard.querySelector('.prog-chord-name')) : null;
      if (tgtBtn) tgtBtn.focus({ preventScroll: true });
    } else if (focusedCardIdx >= 0 && chordObjs.length === 0 && dom.quickChordInput) {
      dom.quickChordInput.focus({ preventScroll: true });
    }

    dom.progSummaryText.textContent = state.activeSection + ' Formula: ' + romans.join(' – ');
    renderHarmonicArcPanel();
  }

  function applyCoachHookAction(hookAction, sec, chordObjs) {
    if (!hookAction || !Melody) return;
    var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
    var beats = getChordBeatsForSection(sec);
    if (hookAction === 'snap') {
      sec.melodyNotes = Melody.snapMelodyToKey(sec.melodyNotes || [], chordObjs, analysis, state.octaveShift, beats);
    } else if (hookAction === 'echo') {
      sec.melodyNotes = Melody.echoMotifBar1To3(sec.melodyNotes || [], chordObjs, analysis, state.octaveShift, beats);
    } else {
      sec.melodyNotes = Melody.generateMelody(hookAction, chordObjs, analysis, state.octaveShift, beats);
      state.melodyCollapsed = false;
    }
    sec.melodyGrid = 8;
  }

  function startCoachActionPreview(upg, actionKey) {
    if (Audio.isPlaying() && activePlaybackMode === 'preview' && coachPreviewKey === actionKey) {
      coachPreviewKey = null;
      Audio.stopLoop();
      return;
    }
    var curSec = getActiveSectionData();
    var pChords = (upg.updatedChords || []).map(function (c) { return Theory.parseChord(c); }).filter(Boolean);
    if (pChords.length === 0) return;
    var pBeats = Array.isArray(upg.updatedBeats) && upg.updatedBeats.length === pChords.length
      ? upg.updatedBeats.slice()
      : pChords.map(function () { return 4; });
    var previewSec = Object.assign({}, curSec, upg.sectionPatch || {}, {
      chords: upg.updatedChords.slice(),
      chordBeats: pBeats.slice(),
      melodyNotes: Array.isArray(curSec.melodyNotes) ? curSec.melodyNotes.slice() : []
    });
    if (upg.hookAction) {
      applyCoachHookAction(upg.hookAction, previewSec, pChords);
    }
    var pVoicings = computeSectionVoicings(pChords).map(function (v) { return v.all; });
    var slotStyles = pChords.map(function () {
      return {
        instrument: previewSec.instrument || state.instrument,
        playStyle: previewSec.playStyle || state.playStyle,
        bassFeel: previewSec.bassFeel || state.bassFeel,
        groove: previewSec.groove || state.groove,
        drumKit: previewSec.drumKit || state.drumKit,
        swing: typeof previewSec.swing === 'number' ? previewSec.swing : state.swing,
        beatPattern: (previewSec.useCustomBeat && previewSec.beatPattern) ? previewSec.beatPattern : ((state.groove === 'custom' || previewSec.groove === 'custom') ? state.beatPattern : ''),
        pedalMidi: 36 + Theory.mod12(state.tonicPc),
        fillAtEnd: false
      };
    });
    activePlaybackMode = 'preview';
    activeLoopSectionName = null;
    coachPreviewKey = actionKey;
    Audio.playLoop(
      function () {
        return {
          chords: pVoicings,
          chordBeats: pBeats,
          melodyNotes: previewSec.melodyNotes || [],
          harmonyNotes: [],
          slotStyles: slotStyles
        };
      },
      null,
      function () {
        activePlaybackMode = null;
        coachPreviewKey = null;
        syncTransportButtons();
        renderHitCoachBar();
      },
      state.bpm
    );
    syncTransportButtons();
    renderHitCoachBar();
    showToast('Previewing "' + upg.label + '" (non-destructive) — click Commit chip to apply');
  }

  function renderHitCoachBar() {
    if (!dom.hitCoachBar) return;
    var sec = getActiveSectionData();
    var chordObjs = getActiveChordObjects();
    var secBeats = getChordBeatsForSection(sec);
    var coach = Theory.getHitmakerCoach
      ? Theory.getHitmakerCoach({
          sectionName: state.activeSection,
          chordObjs: chordObjs,
          chordBeats: secBeats,
          allSections: state.sections,
          tonicPc: state.tonicPc,
          modeKey: state.modeKey,
          melodyNotes: sec.melodyNotes || []
        })
      : null;

    var actions = coach && Array.isArray(coach.actions)
      ? coach.actions
      : Theory.getProgressionUpgrades(chordObjs, state.tonicPc, state.modeKey, secBeats);

    dom.hitCoachBar.innerHTML = '';
    if (!coach && (!actions || actions.length === 0)) {
      dom.hitCoachBar.classList.remove('is-visible');
      return;
    }
    dom.hitCoachBar.classList.add('is-visible');

    var statusRow = document.createElement('div');
    statusRow.className = 'hit-coach-status-row';

    var lbl = document.createElement('span');
    lbl.className = 'hit-coach-label';
    lbl.textContent = '✦ Hitmaker Coach';
    statusRow.appendChild(lbl);

    if (coach && coach.readinessBadge) {
      var badge = document.createElement('span');
      badge.className = 'hit-coach-badge tone-' + (coach.readinessTone || 'gold');
      badge.textContent = coach.readinessBadge;
      statusRow.appendChild(badge);
    }
    if (coach && coach.diagnosis) {
      var diag = document.createElement('span');
      diag.className = 'hit-coach-diagnosis';
      diag.textContent = coach.diagnosis;
      statusRow.appendChild(diag);
    }
    dom.hitCoachBar.appendChild(statusRow);

    if (!actions || actions.length === 0) return;

    var chipsRow = document.createElement('div');
    chipsRow.className = 'hit-coach-chips-row';
    for (var i = 0; i < actions.length; i++) {
      (function (upg, idx) {
        var actionKey = state.activeSection + ':' + idx + ':' + (upg.label || '');
        var wrap = document.createElement('span');
        wrap.className = 'hit-coach-item';

        var prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        var isPrevActive = activePlaybackMode === 'preview' && coachPreviewKey === actionKey && Audio.isPlaying();
        prevBtn.className = 'hit-coach-preview-btn' + (isPrevActive ? ' is-playing' : '');
        prevBtn.textContent = isPrevActive ? '■' : '▶';
        prevBtn.setAttribute('aria-label', (isPrevActive ? 'Stop preview of ' : 'Preview ') + upg.label);
        setTipAttrs(prevBtn, {
          title: 'Non-Destructive Audition',
          badge: upg.category || 'Preview',
          tone: 'cyan',
          body: 'Hear how "' + upg.label + '" sounds before changing your chords or rhythm.',
          hint: 'Click the chip next to ▶ to commit changes.'
        });
        prevBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          startCoachActionPreview(upg, actionKey);
        });

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'hit-coach-chip' + (upg.category ? (' is-cat-' + String(upg.category).toLowerCase()) : '');
        btn.textContent = upg.label;
        btn.title = upg.description;
        setTipAttrs(btn, {
          title: (upg.category ? (upg.category + ' Upgrade: ') : 'Hitmaker Upgrade: ') + upg.label,
          badge: upg.category || '1-Click Polish',
          tone: upg.category === 'Rhythm' ? 'cyan' : (upg.category === 'Hook' ? 'emerald' : 'gold'),
          body: upg.description,
          meta: upg.updatedChords && upg.updatedChords.length ? ('Path: ' + upg.updatedChords.join(' → ')) : '',
          hint: 'Click ▶ to preview first, or click this chip to commit (Ctrl+Z Undo works anytime).'
        });
        btn.addEventListener('click', function () {
          if (activePlaybackMode === 'preview') Audio.stopLoop();
          coachPreviewKey = null;
          pushHistory();
          var targetSec = getActiveSectionData();
          if (Array.isArray(upg.updatedChords) && upg.updatedChords.length > 0) {
            targetSec.chords = upg.updatedChords.slice();
          }
          if (Array.isArray(upg.updatedBeats) && upg.updatedBeats.length === targetSec.chords.length) {
            targetSec.chordBeats = upg.updatedBeats.slice();
          }
          if (upg.sectionPatch && typeof upg.sectionPatch === 'object') {
            Object.keys(upg.sectionPatch).forEach(function (k) {
              targetSec[k] = upg.sectionPatch[k];
            });
          }
          ensureSectionBeats(targetSec);
          var newObjs = getActiveChordObjects();
          if (upg.hookAction) {
            applyCoachHookAction(upg.hookAction, targetSec, newObjs);
          } else {
            syncMelodyToSectionHarmony(targetSec, state.tonicPc, state.tonicPc);
          }
          var focusIdx = typeof upg.focusChordIdx === 'number'
            ? Math.max(0, Math.min(Math.max(0, targetSec.chords.length - 1), upg.focusChordIdx))
            : 0;
          selectedProgIndex = targetSec.chords.length > 0 ? focusIdx : -1;
          selectedChordObj = selectedProgIndex >= 0 ? Theory.parseChord(targetSec.chords[selectedProgIndex]) : null;
          if (selectedChordObj) playChordObject(selectedChordObj);
          showToast(upg.description || upg.label);
          saveState();
          renderAll();
        });

        wrap.appendChild(prevBtn);
        wrap.appendChild(btn);
        chipsRow.appendChild(wrap);
      })(actions[i], i);
    }
    dom.hitCoachBar.appendChild(chipsRow);
  }

  function buildSongCardElement(matchItem) {
    var song = matchItem.song;
    var card = document.createElement('article');
    card.className = 'song-card';

    var head = document.createElement('div');
    head.className = 'song-card-head';

    var titleWrap = document.createElement('div');
    var titleRow = document.createElement('div');
    titleRow.className = 'song-title-row';
    var tLine = document.createElement('div');
    tLine.className = 'song-title-line';
    tLine.textContent = song.title;

    var isStarred = Cloud && Cloud.isFavoriteSong ? Cloud.isFavoriteSong(song.id) : false;
    var starBtn = document.createElement('button');
    starBtn.type = 'button';
    starBtn.className = 'song-star-btn' + (isStarred ? ' is-starred' : '');
    starBtn.textContent = isStarred ? '★' : '☆';
    starBtn.setAttribute('aria-pressed', isStarred ? 'true' : 'false');
    starBtn.setAttribute('aria-label', (isStarred ? 'Unstar ' : 'Star ') + song.title + ' in Vault');
    starBtn.title = isStarred ? 'Remove from Starred Hits Vault' : 'Star song for quick recall';
    starBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (!Cloud) return;
      Cloud.toggleFavoriteSong(song).then(function (r) {
        starBtn.classList.toggle('is-starred', r.starred);
        starBtn.setAttribute('aria-pressed', r.starred ? 'true' : 'false');
        starBtn.setAttribute('aria-label', (r.starred ? 'Unstar ' : 'Star ') + song.title + ' in Vault');
        starBtn.textContent = r.starred ? '★' : '☆';
        if (state.filters.starredOnly) renderSongsPanel();
        if (dom.projectsDialog && dom.projectsDialog.open) renderVaultModal();
        showToast(r.starred ? ('Starred "' + song.title + '" to Vault!') : ('Removed "' + song.title + '" from Starred Hits'));
      });
    });

    titleRow.appendChild(tLine);
    titleRow.appendChild(starBtn);
    var aLine = document.createElement('div');
    aLine.className = 'song-artist-line';
    aLine.textContent = song.artist + ' (' + song.year + ')';
    titleWrap.appendChild(titleRow);
    titleWrap.appendChild(aLine);

    var badges = document.createElement('div');
    badges.className = 'song-badges';

    var tierBadge = document.createElement('span');
    tierBadge.className = 'song-badge ' + (matchItem.delta === 0 ? 'is-exact' : 'is-pattern');
    tierBadge.textContent = matchItem.tierLabel;
    badges.appendChild(tierBadge);

    var secBadge = document.createElement('span');
    secBadge.className = 'song-badge';
    secBadge.textContent = song.section;
    badges.appendChild(secBadge);

    head.appendChild(titleWrap);
    head.appendChild(badges);
    card.appendChild(head);

    // Chord pills
    var chordsRow = document.createElement('div');
    chordsRow.className = 'song-chords-row';
    card.setAttribute('data-song-id', String(song.id));
    for (var c = 0; c < matchItem.transposedChords.length; c++) {
      (function (pillIdx, symText) {
        var pill = document.createElement('button');
        pill.type = 'button';
        var isMatched = matchItem.matchedIndices.indexOf(pillIdx) !== -1;
        pill.className = 'song-chord-pill' + (isMatched ? ' is-matched' : '');
        pill.setAttribute('data-pill-idx', String(pillIdx));
        pill.setAttribute('aria-label', 'Hear chord ' + symText + ' from ' + song.title);
        pill.title = 'Click to hear ' + symText;
        pill.textContent = symText;
        pill.addEventListener('click', function () {
          var parsedPill = Theory.parseChord(symText);
          if (parsedPill) {
            selectedChordObj = parsedPill;
            playChordObject(parsedPill);
            pill.classList.add('is-playing');
            setTimeout(function () { pill.classList.remove('is-playing'); }, 320);
            renderVoicingsPanel();
          }
        });
        chordsRow.appendChild(pill);
      })(c, matchItem.transposedChords[c]);
    }

    if (matchItem.delta !== 0) {
      var origNote = document.createElement('span');
      origNote.className = 'song-orig-key-note';
      origNote.textContent = 'Orig (' + song.originalKey + '): ' + song.chords.join('–');
      chordsRow.appendChild(origNote);
    }
    card.appendChild(chordsRow);

    var insight = document.createElement('div');
    insight.className = 'song-insight';
    insight.textContent = song.insight;
    card.appendChild(insight);

    var foot = document.createElement('div');
    foot.className = 'song-card-foot';

    var meta = document.createElement('span');
    meta.className = 'song-meta-text';
    meta.textContent = song.genre + ' • ' + song.bpm + ' BPM';
    foot.appendChild(meta);

    var btns = document.createElement('div');
    btns.className = 'song-card-btns';

    var isPreviewing = Audio.isPlaying() && activePlaybackMode === 'preview' && previewSongId === song.id;
    var prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'studio-btn is-sm' + (isPreviewing ? ' is-playing' : '');
    prevBtn.textContent = isPreviewing ? '■ Stop' : '▶ Preview';
    prevBtn.addEventListener('click', function () {
      if (Audio.isPlaying() && activePlaybackMode === 'preview' && previewSongId === song.id) {
        Audio.stopLoop();
        return;
      }
      var chordsToPlay = matchItem.transposedChords.map(function (s) { return Theory.parseChord(s); }).filter(Boolean);
      var voicings = computeSectionVoicings(chordsToPlay).map(function (v) { return v.all; });
      var previewGroove = (state.groove === 'off' || state.groove === 'chordsOnly') ? 'pop' : state.groove;
      var previewStyles = voicings.map(function () {
        return {
          instrument: state.instrument,
          playStyle: state.playStyle,
          bassFeel: state.bassFeel || 'root',
          groove: previewGroove,
          drumKit: state.drumKit || 'studio',
          muteChords: false,
          muteBass: false
        };
      });
      activePlaybackMode = 'preview';
      previewSongId = song.id;
      Audio.playLoop(
        function () { return { chords: voicings, melodyNotes: [], slotStyles: previewStyles }; },
        function (globalStep, cIdx, offsetInChord) {
          if (offsetInChord === 0) {
            updateProgressionPlayhead(-1, cIdx);
          }
        },
        function () {
          activePlaybackMode = null;
          previewSongId = null;
          updateProgressionPlayhead(-1, -1);
          syncTransportButtons();
          renderSongsPanel();
        },
        song.bpm
      );
      syncTransportButtons();
      renderSongsPanel();
    });

    var loadBtn = document.createElement('button');
    loadBtn.type = 'button';
    loadBtn.className = 'studio-btn is-sm';
    loadBtn.textContent = 'Load Chords';
    loadBtn.addEventListener('click', function () {
      Audio.stopLoop();
      pushHistory();
      var prevTonicPc = state.tonicPc;
      var sec = getActiveSectionData();
      sec.chords = matchItem.transposedChords.slice();
      sec.chordBeats = sec.chords.map(function () { return 4; });
      state.bpm = song.bpm;
      Audio.setBpm(song.bpm);
      selectedProgIndex = 0;
      selectedChordObj = Theory.parseChord(sec.chords[0]);
      if (state.autoKey) {
        var det = Theory.detectKeyFromChords(getActiveChordObjects());
        state.tonicPc = det.tonicPc;
        state.modeKey = det.modeKey;
      }
      syncMelodyToSectionHarmony(sec, prevTonicPc, state.tonicPc);
      if (selectedChordObj) playChordObject(selectedChordObj);
      showToast('Loaded "' + song.title + '" (' + song.bpm + ' BPM)');
      saveState();
      renderAll();
    });

    btns.appendChild(prevBtn);
    btns.appendChild(loadBtn);
    foot.appendChild(btns);
    card.appendChild(foot);

    return card;
  }

  function renderSongsPanel(precomputedMatchResult, precomputedSmartNext) {
    var chordObjs = getActiveChordObjects();
    var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
    var res = precomputedMatchResult || Songs.matchSongs(chordObjs, state.filters, analysis);
    var smartNext = precomputedSmartNext || Theory.getSmartNextChords(chordObjs, res.nextChordSuggestions, analysis.tonicPc, analysis.modeKey);

    var displayedMatches = res.matches || [];
    if (state.filters && state.filters.starredOnly && Cloud && Cloud.isFavoriteSong) {
      displayedMatches = displayedMatches.filter(function (m) {
        return Cloud.isFavoriteSong(m.song.id);
      });
    }

    dom.matchPatternBtn.classList.toggle('is-active', !state.filters.exactKeyOnly);
    dom.matchPatternBtn.setAttribute('aria-pressed', !state.filters.exactKeyOnly ? 'true' : 'false');
    dom.matchExactBtn.classList.toggle('is-active', state.filters.exactKeyOnly);
    dom.matchExactBtn.setAttribute('aria-pressed', state.filters.exactKeyOnly ? 'true' : 'false');
    dom.posAnyBtn.classList.toggle('is-active', !state.filters.prefixOnly);
    dom.posAnyBtn.setAttribute('aria-pressed', !state.filters.prefixOnly ? 'true' : 'false');
    dom.posStartBtn.classList.toggle('is-active', state.filters.prefixOnly);
    dom.posStartBtn.setAttribute('aria-pressed', state.filters.prefixOnly ? 'true' : 'false');
    if (dom.songSearchClearBtn) {
      dom.songSearchClearBtn.classList.toggle('is-hidden', !(state.filters.search && state.filters.search.trim()));
    }
    if (dom.resetSongFiltersBtn) {
      dom.resetSongFiltersBtn.classList.toggle('is-hidden', !hasActiveSongFilter());
    }
    if (dom.searchScopeBtn) {
      dom.searchScopeBtn.classList.toggle('is-active', Boolean(state.filters.searchAllSongs));
      dom.searchScopeBtn.setAttribute('aria-pressed', state.filters.searchAllSongs ? 'true' : 'false');
      dom.searchScopeBtn.textContent = state.filters.searchAllSongs ? 'All 9,505 Songs' : 'Match + Chords';
    }

    var count = displayedMatches.length;
    var pool = Math.max(1, res.poolCount);
    var pct = Math.round((count / pool) * 100);

    if (state.filters && state.filters.starredOnly) {
      dom.narrowingTitle.textContent = '★ Starred Hits (' + count + ' saved)';
    } else if (state.filters.search && state.filters.search.trim() && state.filters.searchAllSongs) {
      dom.narrowingTitle.textContent = 'Library Search "' + state.filters.search.trim() + '" (ignoring wheel chords)';
    } else if (chordObjs.length === 0) {
      dom.narrowingTitle.textContent = 'Full Song Library Ready — Press a chord or search any song';
    } else {
      dom.narrowingTitle.textContent = 'Matching "' + chordObjs.map(function (c) { return c.symbol; }).join(' → ') + '"';
    }

    dom.narrowingCountBadge.textContent = count + ' / ' + res.poolCount + ' songs';
    dom.narrowingCountBadge.classList.toggle('is-zero', count === 0);
    dom.narrowingBarFill.style.width = (count === 0 ? 0 : Math.max(3, pct)) + '%';

    // Originality / Rarity Badge
    if (dom.originalityBadge) {
      var hasOrig = Boolean(res.originalityInfo && res.originalityInfo.label);
      dom.originalityBadge.style.display = hasOrig ? '' : 'none';
      if (hasOrig) {
        var tone = res.originalityInfo.tone || 'gold';
        dom.originalityBadge.textContent = res.originalityInfo.label;
        dom.originalityBadge.setAttribute('data-tone', tone);
        dom.originalityBadge.classList.toggle('is-exact', tone === 'violet' || tone === 'emerald');
        setTipAttrs(dom.originalityBadge, {
          title: 'Progression Originality: ' + res.originalityInfo.label,
          badge: count + ' Hits Matched',
          tone: tone,
          body: count > 200
            ? 'Iconic crowd-pleasing formula shared by hundreds of chart hits across decades.'
            : (count > 20 ? 'Balanced sweet spot: familiar emotional pull while leaving melody & groove space to stand out.' : 'Distinctive or rare chord path! Few mainstream songs share this exact harmonic turn.'),
          hint: 'Check the decade bars below to see which eras favor this progression.'
        });
      } else {
        dom.originalityBadge.textContent = '';
        dom.originalityBadge.removeAttribute('data-tone');
        dom.originalityBadge.classList.remove('is-exact');
      }
    }

    // Decade Era Sparkline
    if (dom.eraSparkline) {
      dom.eraSparkline.innerHTML = '';
      var decs = res.decadeBreakdown || [];
      if (decs.length > 0 && count > 0) {
        dom.eraSparkline.style.display = 'flex';
        var maxDec = 1;
        for (var md = 0; md < decs.length; md++) {
          if (decs[md].count > maxDec) maxDec = decs[md].count;
        }

        for (var dIdx = 0; dIdx < decs.length; dIdx++) {
          (function (dObj) {
            var decStr = String(dObj.decade) + 's';
            var isPeak = Boolean(res.peakDecade && decStr === res.peakDecade && dObj.count > 0);
            var mappedEra = Number(dObj.decade) < 1950 ? '1900-1949' : decStr;
            var isActEra = state.filters.era === mappedEra;
            var barCol = document.createElement('div');
            barCol.className = 'era-bar-col' + (isPeak ? ' is-peak' : '') + (isActEra ? ' is-active' : '');
            barCol.setAttribute('role', 'button');
            barCol.setAttribute('aria-pressed', isActEra ? 'true' : 'false');
            barCol.setAttribute('data-era', mappedEra);
            barCol.setAttribute('aria-label', decStr + ': ' + dObj.count + ' songs' + (isActEra ? ' (active filter)' : ''));
            barCol.tabIndex = 0;
            barCol.title = decStr + ': ' + dObj.count + ' matching songs (click to filter era)';
            setTipAttrs(barCol, {
              title: decStr + ' Era Hits: ' + dObj.count + ' Songs',
              badge: isPeak ? 'Peak Decade' : 'Era Filter',
              tone: isPeak ? 'gold' : 'cyan',
              body: dObj.count + ' songs from ' + decStr + ' use your active chord progression.',
              hint: isActEra ? 'Click again to clear the era filter.' : ('Click to filter the song matcher specifically to ' + decStr + '.')
            });

            var fill = document.createElement('span');
            fill.className = 'era-bar-fill';
            var hPx = dObj.count === 0 ? 3 : Math.max(5, Math.round((dObj.count / maxDec) * 20));
            fill.style.height = hPx + 'px';

            var lbl = document.createElement('span');
            lbl.className = 'era-bar-lbl';
            lbl.textContent = String(dObj.decade).slice(2) + 's';

            barCol.appendChild(fill);
            barCol.appendChild(lbl);

            var toggleEraFilter = function (fromKbd) {
              var nextEra = state.filters.era === mappedEra ? 'ALL' : mappedEra;
              state.filters.era = nextEra;
              if (dom.eraFilterSelect) dom.eraFilterSelect.value = state.filters.era;
              visibleSongLimit = 50;
              saveState();
              renderAll();
              if (fromKbd && dom.eraSparkline) {
                var ref = dom.eraSparkline.querySelector('[data-era="' + mappedEra + '"]');
                if (ref) ref.focus({ preventScroll: true });
              }
            };
            barCol.addEventListener('click', function () { toggleEraFilter(false); });
            barCol.addEventListener('keydown', function (ev) {
              if (ev.key === 'Enter' || ev.key === ' ') {
                ev.preventDefault();
                toggleEraFilter(true);
              }
            });
            dom.eraSparkline.appendChild(barCol);
          })(decs[dIdx]);
        }
      } else {
        dom.eraSparkline.style.display = 'none';
      }
    }

    // Smart Theory + Hit Corpus Next-Chord Predictor Chips
    dom.nextChordsBar.innerHTML = '';
    if (smartNext && smartNext.length > 0) {
      var lbl = document.createElement('span');
      lbl.className = 'next-chords-label';
      lbl.textContent = chordObjs.length === 0 ? 'Smart Hit Openers:' : 'Smart Next Chords (Hits + Theory):';
      dom.nextChordsBar.appendChild(lbl);

      for (var n = 0; n < smartNext.length; n++) {
        (function (sug) {
          var chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'next-chord-chip' + (sug.isSpice ? ' is-spice' : '');
          var symSpan = document.createElement('span');
          symSpan.textContent = sug.symbol;
          var pctSpan = document.createElement('span');
          pctSpan.className = 'next-chord-pct';
          pctSpan.textContent = sug.pct !== null ? (sug.pct + '%') : (sug.roman || '');
          var rsnSpan = document.createElement('span');
          rsnSpan.className = 'next-chord-reason';
          rsnSpan.textContent = '• ' + sug.reason;
          chip.appendChild(symSpan);
          chip.appendChild(pctSpan);
          chip.appendChild(rsnSpan);
          chip.title = sug.symbol + ' (' + sug.roman + ') — ' + sug.reason + ' • Click to hear & append';
          setTipAttrs(chip, {
            title: sug.symbol + '  •  Roman: ' + sug.roman,
            badge: typeof sug.pct === 'number' ? (sug.pct + '% of Hits Go Next') : (sug.isSpice ? 'Harmonic Spice' : 'Theory Pull'),
            tone: sug.isSpice ? 'violet' : 'emerald',
            body: sug.reason + '. Appending ' + sug.symbol + ' advances your harmonic momentum naturally in this key.',
            hint: 'Click to audition ' + sug.symbol + ' and append it to the active loop.'
          });
          chip.addEventListener('click', function () {
            appendChordSymbol(sug.symbol);
          });
          dom.nextChordsBar.appendChild(chip);
        })(smartNext[n]);
      }
    }

    // Song list with dynamic pagination
    var curSig = chordObjs.map(function (c) { return c.symbol; }).join('|') + '::' + JSON.stringify(state.filters);
    if (curSig !== lastMatchSignature) {
      lastMatchSignature = curSig;
      visibleSongLimit = 50;
    }

    dom.songList.innerHTML = '';
    var shownCount = Math.min(visibleSongLimit, displayedMatches.length);
    for (var i = 0; i < shownCount; i++) {
      dom.songList.appendChild(buildSongCardElement(displayedMatches[i]));
    }

    if (displayedMatches.length > shownCount) {
      var moreWrap = document.createElement('div');
      moreWrap.style.display = 'flex';
      moreWrap.style.justifyContent = 'center';
      moreWrap.style.padding = '8px 0 4px';
      var moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'studio-btn is-sm';
      moreBtn.textContent = 'Show 50 More Songs (showing ' + shownCount + ' of ' + displayedMatches.length + ')';
      moreBtn.addEventListener('click', function () {
        visibleSongLimit += 50;
        renderSongsPanel();
      });
      moreWrap.appendChild(moreBtn);
      dom.songList.appendChild(moreWrap);
    }

    if (displayedMatches.length === 0) {
      var emptyNote = document.createElement('div');
      emptyNote.className = 'song-insight';
      emptyNote.style.padding = '8px 4px';
      emptyNote.textContent = (state.filters && state.filters.starredOnly)
        ? 'No starred songs match your current filters — click ☆ on any hit song card to star it.'
        : (state.filters.search && state.filters.search.trim())
        ? 'No songs matched both your active wheel chords and "' + state.filters.search.trim() + '".'
        : 'No exact matches in the library for this full combo — you may have invented a fresh progression!';
      dom.songList.appendChild(emptyNote);

      if (res.globalSearchMatches && res.globalSearchMatches.length > 0) {
        var gDiv = document.createElement('div');
        gDiv.className = 'partial-divider';
        gDiv.textContent = 'Matches Across Full 9,505-Song Library (ignoring active wheel chords)';
        dom.songList.appendChild(gDiv);
        for (var gm = 0; gm < res.globalSearchMatches.length; gm++) {
          dom.songList.appendChild(buildSongCardElement(res.globalSearchMatches[gm]));
        }
      }

      if (res.partialMatches && res.partialMatches.length > 0) {
        var div = document.createElement('div');
        div.className = 'partial-divider';
        div.textContent = 'Closest Sub-Combo Matches (Last 2 Chords)';
        dom.songList.appendChild(div);
        for (var p = 0; p < res.partialMatches.length; p++) {
          dom.songList.appendChild(buildSongCardElement(res.partialMatches[p]));
        }
      }
    }

    // Update live mobile badge & compact match bar right under the progression strip
    if (dom.mobSongsCount) {
      dom.mobSongsCount.textContent = String(count);
    }
    if (dom.compactMatchBar) {
      dom.compactMatchBar.innerHTML = '';
      var infoWrap = document.createElement('div');
      infoWrap.className = 'compact-match-info';
      var cBadge = document.createElement('span');
      cBadge.className = 'narrowing-count-badge' + (count === 0 ? ' is-zero' : '');
      cBadge.textContent = count + ' / ' + res.poolCount + ' songs';
      var cLabel = document.createElement('span');
      cLabel.className = 'song-meta-text';
      cLabel.textContent = chordObjs.length === 0 ? 'Library ready' : 'Next:';
      infoWrap.appendChild(cBadge);
      infoWrap.appendChild(cLabel);
      dom.compactMatchBar.appendChild(infoWrap);

      var nextWrap = document.createElement('div');
      nextWrap.className = 'compact-match-next';
      var topNext = (smartNext || []).slice(0, 3);
      for (var k = 0; k < topNext.length; k++) {
        (function (sug) {
          var chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'next-chord-chip' + (sug.isSpice ? ' is-spice' : '');
          var symSpan = document.createElement('span');
          symSpan.textContent = sug.symbol;
          var pctSpan = document.createElement('span');
          pctSpan.className = 'next-chord-pct';
          pctSpan.textContent = sug.pct !== null ? (sug.pct + '%') : (sug.roman || '');
          chip.appendChild(symSpan);
          chip.appendChild(pctSpan);
          chip.title = sug.symbol + ' — ' + sug.reason;
          chip.addEventListener('click', function () {
            appendChordSymbol(sug.symbol);
          });
          nextWrap.appendChild(chip);
        })(topNext[k]);
      }

      var viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = 'studio-btn is-sm';
      viewBtn.textContent = 'View Songs →';
      viewBtn.addEventListener('click', function () {
        state.activeIntelTab = 'songs';
        renderIntelTabs();
        setMobileView('songs');
        if (global.innerWidth > 680 && dom.panelSongs) {
          safeScrollIntoView(dom.panelSongs, 'nearest');
        }
      });
      nextWrap.appendChild(viewBtn);
      dom.compactMatchBar.appendChild(nextWrap);
    }

    return res;
  }

  function renderPianoDiagramSvg(chordObj, preferFlats) {
    var voicing = Theory.getVoicingMidi(chordObj, null, false);
    var bassPc = Theory.mod12(voicing.bass);
    var upperPcs = voicing.upper.map(function (m) { return Theory.mod12(m); });

    var whitePcs = [0, 2, 4, 5, 7, 9, 11];
    var blackSpecs = [
      { pc: 1, x: 21 },
      { pc: 3, x: 53 },
      { pc: 6, x: 117 },
      { pc: 8, x: 149 },
      { pc: 10, x: 181 }
    ];

    var pianoAria = chordObj.symbol + ' piano voicing: ' + (chordObj.noteNames ? chordObj.noteNames.join(', ') : '');
    if (dom.pianoDiagramBox) {
      dom.pianoDiagramBox.setAttribute('aria-label', 'Play ' + pianoAria);
    }
    var svg = '<svg viewBox="0 0 236 108" width="236" height="108" class="piano-diagram-svg" aria-hidden="true">';
    for (var w = 0; w < whitePcs.length; w++) {
      var pc = whitePcs[w];
      var isUpper = upperPcs.indexOf(pc) !== -1;
      var isBass = pc === bassPc;
      var fill = (isBass && !isUpper) ? '#38bdf8' : (isUpper ? '#f5b841' : '#f1f5f9');
      svg += '<rect x="' + (6 + w * 32) + '" y="4" width="30" height="96" rx="3" fill="' + fill + '" stroke="#0f172a" stroke-width="1.5"/>';
      if (isBass && isUpper) {
        svg += '<rect x="' + (6 + w * 32) + '" y="91" width="30" height="8" rx="2" fill="#38bdf8"/>';
      }
      if (isUpper || isBass) {
        svg += '<text x="' + (21 + w * 32) + '" y="86" text-anchor="middle" font-size="12" font-weight="800" fill="#0b0e14">' + Theory.getNoteName(pc, preferFlats) + '</text>';
      }
    }

    for (var b = 0; b < blackSpecs.length; b++) {
      var bs = blackSpecs[b];
      var bUpper = upperPcs.indexOf(bs.pc) !== -1;
      var bBass = bs.pc === bassPc;
      var bFill = (bBass && !bUpper) ? '#38bdf8' : (bUpper ? '#f5b841' : '#0f172a');
      svg += '<rect x="' + (6 + bs.x) + '" y="4" width="22" height="58" rx="3" fill="' + bFill + '" stroke="#020617" stroke-width="1.5"/>';
      if (bBass && bUpper) {
        svg += '<rect x="' + (6 + bs.x) + '" y="55" width="22" height="6" rx="1.5" fill="#38bdf8"/>';
      }
      if (bUpper || bBass) {
        svg += '<text x="' + (17 + bs.x) + '" y="49" text-anchor="middle" font-size="9.5" font-weight="800" fill="#0b0e14">' + Theory.getNoteName(bs.pc, preferFlats) + '</text>';
      }
    }
    svg += '</svg>';
    return svg;
  }

  function renderGuitarDiagramSvg(chordObj, isLeftHanded, preferFlats, shapeIdx, capoFret) {
    var voicings = Theory.getGuitarVoicings ? Theory.getGuitarVoicings(chordObj) : [Theory.getGuitarDiagram(chordObj)];
    var len = Math.max(1, voicings.length);
    var idx = (((shapeIdx || 0) % len) + len) % len;
    var diag = voicings[idx] || Theory.getGuitarDiagram(chordObj);
    var OPEN_MIDI = [40, 45, 50, 55, 59, 64]; // E2, A2, D3, G3, B3, E4
    var STRING_NAMES = ['E', 'A', 'D', 'G', 'B', 'e'];
    // Physical gauge: Low E (s=0) thickest wound bronze -> High e (s=5) thinnest plain steel
    var DIAG_STRING_WIDTHS = [3.0, 2.45, 2.0, 1.55, 1.2, 0.9];
    var frets = diag.frets;
    var fingers = diag.fingers || [0, 0, 0, 0, 0, 0];
    var baseFret = diag.baseFret || 1;
    var capoOffset = Number(capoFret || 0);
    var posFrets = frets.filter(function (fv) { return fv > 0; });
    var minF = posFrets.length ? Math.min.apply(null, posFrets) : baseFret;
    var maxF = posFrets.length ? Math.max.apply(null, posFrets) : (baseFret + 3);
    var winBase = (maxF <= 4 && minF >= 1) ? 1 : baseFret;
    var numFrets = Math.max(4, Math.min(6, maxF - winBase + 1));
    var left = 36;
    var top = 24;
    var strGap = 28;
    var fretGap = numFrets > 4 ? 17 : 21;

    var bottomY = top + numFrets * fretGap;
    var svgH = Math.max(154, bottomY + 36);
    var fretDescParts = [];
    for (var ds = 0; ds < 6; ds++) {
      var fv = frets[ds];
      if (fv < 0) fretDescParts.push(STRING_NAMES[ds] + ' muted');
      else if (fv === 0) fretDescParts.push(STRING_NAMES[ds] + ' open');
      else fretDescParts.push(STRING_NAMES[ds] + ' fret ' + fv);
    }
    var guitarAria = chordObj.symbol + ' guitar chord' + (isLeftHanded ? ' (left-handed)' : '') + (capoOffset ? (' capo ' + capoOffset) : '') + ': ' + fretDescParts.join(', ');
    if (dom.guitarDiagramBox) {
      dom.guitarDiagramBox.setAttribute('aria-label', 'Strum ' + guitarAria);
    }
    var svg = '<svg viewBox="0 0 216 ' + svgH + '" width="216" height="' + svgH + '" class="guitar-diagram-svg" aria-hidden="true">';
    svg += '<rect x="' + left + '" y="' + top + '" width="' + (5 * strGap) + '" height="' + (numFrets * fretGap) + '" fill="#0b101b" rx="2"/>';

    // Handedness & fret marker
    if (winBase === 1) {
      svg += '<line x1="' + left + '" y1="' + top + '" x2="' + (left + 5 * strGap) + '" y2="' + top + '" stroke="#f8fafc" stroke-width="4.5"/>';
    } else {
      svg += '<text x="30" y="' + (top + 14) + '" text-anchor="end" fill="#f5b841" font-size="11.5" font-weight="800">' + winBase + 'fr</text>';
      svg += '<line x1="' + left + '" y1="' + top + '" x2="' + (left + 5 * strGap) + '" y2="' + top + '" stroke="#64748b" stroke-width="1.6"/>';
    }

    // Fret lines
    for (var f = 1; f <= numFrets; f++) {
      var y = top + f * fretGap;
      svg += '<line x1="' + left + '" y1="' + y + '" x2="' + (left + 5 * strGap) + '" y2="' + y + '" stroke="#334155" stroke-width="1.3"/>';
    }

    // Draw barre bar when 2+ strings share winBase with finger 1
    var barreCols = [];
    for (var bs = 0; bs < 6; bs++) {
      if (frets[bs] === winBase && fingers[bs] === 1) {
        barreCols.push(isLeftHanded ? (5 - bs) : bs);
      }
    }
    if (barreCols.length >= 2) {
      var minCol = Math.min.apply(null, barreCols);
      var maxCol = Math.max.apply(null, barreCols);
      var bx1 = left + minCol * strGap;
      var bx2 = left + maxCol * strGap;
      var bCy = top + 0.5 * fretGap;
      svg += '<rect x="' + (bx1 - 6) + '" y="' + (bCy - 5.5) + '" width="' + (bx2 - bx1 + 12) + '" height="11" rx="5.5" fill="rgba(245, 184, 65, 0.35)" stroke="#f5b841" stroke-width="1.2"/>';
    }

    // Strings (flipped left-to-right when isLeftHanded === true)
    for (var s = 0; s < 6; s++) {
      var col = isLeftHanded ? (5 - s) : s;
      var x = left + col * strGap;
      var strokeW = DIAG_STRING_WIDTHS[s].toFixed(2);
      var stringStroke = s <= 2 ? '#a88454' : '#94a3b8';
      svg += '<line x1="' + x + '" y1="' + top + '" x2="' + x + '" y2="' + bottomY + '" stroke="' + stringStroke + '" stroke-width="' + strokeW + '" opacity="0.88"/>';

      var fret = frets[s];
      if (fret < 0) {
        svg += '<text x="' + x + '" y="' + (top - 7) + '" text-anchor="middle" fill="#fb7185" font-size="13" font-weight="800">×</text>';
      } else if (fret === 0) {
        svg += '<circle cx="' + x + '" cy="' + (top - 10) + '" r="4.5" fill="none" stroke="#38bdf8" stroke-width="1.8"/>';
      } else {
        var relFret = fret - winBase + 1;
        if (relFret >= 1 && relFret <= numFrets) {
          var cy = top + (relFret - 0.5) * fretGap;
          svg += '<circle cx="' + x + '" cy="' + cy + '" r="7.2" fill="#f5b841"/>';
          if (fingers[s]) {
            svg += '<text x="' + x + '" y="' + (cy + 3.6) + '" text-anchor="middle" fill="#0b0e14" font-size="10" font-weight="800">' + fingers[s] + '</text>';
          }
        }
      }

      // String name & actual sounded note name beneath
      svg += '<text x="' + x + '" y="' + (bottomY + 14) + '" text-anchor="middle" fill="' + (s <= 2 ? '#d4b483' : '#94a3b8') + '" font-size="10.5" font-weight="700">' + STRING_NAMES[s] + '</text>';
      if (fret >= 0) {
        var soundedNote = Theory.getNoteName(OPEN_MIDI[s] + fret + capoOffset, preferFlats);
        svg += '<text x="' + x + '" y="' + (bottomY + 28) + '" text-anchor="middle" fill="#f5b841" font-size="11.5" font-weight="800">' + soundedNote + '</text>';
      } else {
        svg += '<text x="' + x + '" y="' + (bottomY + 28) + '" text-anchor="middle" fill="#8e9fb8" font-size="11">—</text>';
      }
    }

    svg += '</svg>';
    return svg;
  }

  function stopNeckDemo(preserveRender) {
    if (neckDemoState.timerIds && neckDemoState.timerIds.length) {
      neckDemoState.timerIds.forEach(function (tid) { clearTimeout(tid); });
    }
    neckDemoState.timerIds = [];
    neckDemoState.mode = null;
    if (dom.fretboardViz) {
      var prevDots = dom.fretboardViz.querySelectorAll('.is-arp-active');
      for (var i = 0; i < prevDots.length; i++) prevDots[i].classList.remove('is-arp-active');
      var prevStr = dom.fretboardViz.querySelectorAll('.is-string-ring');
      for (var j = 0; j < prevStr.length; j++) prevStr[j].classList.remove('is-string-ring');
    }
    if (!preserveRender) {
      if (dom.fretboardPlayArpBtn) {
        dom.fretboardPlayArpBtn.classList.remove('is-playing');
        dom.fretboardPlayArpBtn.textContent = '▶ Play Arpeggio';
      }
      if (dom.fretboardPlayHookBtn) {
        dom.fretboardPlayHookBtn.classList.remove('is-playing');
        dom.fretboardPlayHookBtn.textContent = '▶ Play Hook';
      }
    }
  }

  function startNeckDemo(kind) {
    if (neckDemoState.mode === kind) {
      stopNeckDemo();
      return;
    }
    stopNeckDemo(true);
    var chordObjs = getActiveChordObjects();
    var targetChord = selectedChordObj || (chordObjs.length ? chordObjs[chordObjs.length - 1] : Theory.parseChord('C'));
    var capo = Math.max(0, Number(state.activeCapo || 0));
    var preferFlats = Theory.shouldPreferFlats(state.tonicPc, state.modeKey);
    var guitarChord = targetChord;
    if (capo > 0) {
      var shapeSym = Theory.transposeChordSymbol(targetChord.symbol, -capo, preferFlats);
      var parsedShape = Theory.parseChord(shapeSym);
      if (parsedShape) guitarChord = parsedShape;
    }
    var voicings = Theory.getGuitarVoicings ? Theory.getGuitarVoicings(guitarChord) : [Theory.getGuitarDiagram(guitarChord)];
    var vLen = Math.max(1, voicings.length);
    var vIdx = (((state.guitarShapeIdx || 0) % vLen) + vLen) % vLen;
    var activeDiag = voicings[vIdx] || Theory.getGuitarDiagram(guitarChord);

    if (kind === 'hook' && state.fretboardLens === 'voicing') {
      state.fretboardLens = 'hookBox';
      saveState();
      syncHeaderControls();
      renderVoicingsPanel();
    } else if (kind === 'arp' && state.fretboardLens === 'full') {
      state.fretboardLens = 'arpeggio';
      saveState();
      syncHeaderControls();
      renderVoicingsPanel();
    }

    var fretMap = Theory.getFullFretboardMap(state.tonicPc, state.modeKey, targetChord, capo, activeDiag);
    var seq = kind === 'hook'
      ? (Theory.buildNeckHookSequence ? Theory.buildNeckHookSequence(fretMap) : [])
      : (Theory.buildNeckArpeggioSequence ? Theory.buildNeckArpeggioSequence(fretMap) : []);

    if (!seq || seq.length === 0) {
      showToast('No playable notes found for this neck view.');
      return;
    }

    neckDemoState.mode = kind;
    if (dom.fretboardPlayArpBtn) {
      dom.fretboardPlayArpBtn.classList.toggle('is-playing', kind === 'arp');
      dom.fretboardPlayArpBtn.textContent = kind === 'arp' ? '■ Stop Arp' : '▶ Play Arpeggio';
    }
    if (dom.fretboardPlayHookBtn) {
      dom.fretboardPlayHookBtn.classList.toggle('is-playing', kind === 'hook');
      dom.fretboardPlayHookBtn.textContent = kind === 'hook' ? '■ Stop Hook' : '▶ Play Hook';
    }

    var stepMs = Math.max(155, Math.min(340, Math.round((60000 / Math.max(60, state.bpm || 100)) * 0.45)));
    function runNeckStep(ev) {
      if (!dom.fretboardViz) return;
      var prevDots = dom.fretboardViz.querySelectorAll('.is-arp-active');
      for (var p = 0; p < prevDots.length; p++) prevDots[p].classList.remove('is-arp-active');
      var prevStr = dom.fretboardViz.querySelectorAll('.is-string-ring');
      for (var q = 0; q < prevStr.length; q++) prevStr[q].classList.remove('is-string-ring');

      var dot = dom.fretboardViz.querySelector('[data-string="' + ev.stringIdx + '"][data-fret="' + ev.fret + '"]');
      if (dot) dot.classList.add('is-arp-active');
      var strLine = dom.fretboardViz.querySelector('[data-neck-string="' + ev.stringIdx + '"]');
      if (strLine) strLine.classList.add('is-string-ring');
      if (Audio.playGuitarPluck) Audio.playGuitarPluck(ev.midi, 0.78, 0.85);
    }
    seq.forEach(function (ev, idx) {
      if (idx === 0) {
        runNeckStep(ev);
        return;
      }
      var tid = setTimeout(function () {
        runNeckStep(ev);
      }, idx * stepMs);
      neckDemoState.timerIds.push(tid);
    });
    var endTid = setTimeout(function () {
      stopNeckDemo();
    }, seq.length * stepMs + 280);
    neckDemoState.timerIds.push(endTid);
  }

  function renderVoicingsPanel() {
    var chordObjs = getActiveChordObjects();
    var targetChord = selectedChordObj || (chordObjs.length ? chordObjs[chordObjs.length - 1] : Theory.parseChord('C'));
    var preferFlats = Theory.shouldPreferFlats(state.tonicPc, state.modeKey);
    dom.voicingChordTitle.textContent = 'Selected Chord: ' + targetChord.symbol + ' (' + targetChord.noteNames.join(' – ') + ')';

    var capo = Math.max(0, Number(state.activeCapo || 0));
    var guitarChord = targetChord;
    if (capo > 0) {
      var shapeSym = Theory.transposeChordSymbol(targetChord.symbol, -capo, preferFlats);
      var parsedShape = Theory.parseChord(shapeSym);
      if (parsedShape) guitarChord = parsedShape;
    }

    var voicings = Theory.getGuitarVoicings ? Theory.getGuitarVoicings(guitarChord) : [Theory.getGuitarDiagram(guitarChord)];
    var vLen = Math.max(1, voicings.length);
    var vIdx = (((state.guitarShapeIdx || 0) % vLen) + vLen) % vLen;
    var activeDiag = voicings[vIdx] || Theory.getGuitarDiagram(guitarChord);

    if (dom.guitarShapeLabel) {
      dom.guitarShapeLabel.textContent = (activeDiag.label || 'Open / Std') + ' (' + (vIdx + 1) + '/' + vLen + ')';
    }
    if (dom.guitarShapePrevBtn) dom.guitarShapePrevBtn.disabled = vLen <= 1;
    if (dom.guitarShapeNextBtn) dom.guitarShapeNextBtn.disabled = vLen <= 1;

    if (dom.activeCapoBanner) {
      if (capo > 0) {
        dom.activeCapoBanner.classList.add('is-visible');
        dom.activeCapoBanner.innerHTML = '';
        var cTxt = document.createElement('span');
        cTxt.textContent = 'Virtual Capo Fret ' + capo + ' • Play ' + guitarChord.symbol + ' shape (sounds ' + targetChord.symbol + ')';
        var clrBtn = document.createElement('button');
        clrBtn.type = 'button';
        clrBtn.className = 'studio-btn is-sm';
        clrBtn.textContent = 'Clear Capo';
        clrBtn.addEventListener('click', function () {
          state.activeCapo = 0;
          state.guitarShapeIdx = 0;
          saveState();
          renderVoicingsPanel();
          if (dom.guitarDiagramBox) dom.guitarDiagramBox.focus({ preventScroll: true });
          showToast('Virtual Capo cleared — standard tuning restored');
        });
        dom.activeCapoBanner.appendChild(cTxt);
        dom.activeCapoBanner.appendChild(clrBtn);
      } else {
        dom.activeCapoBanner.classList.remove('is-visible');
        dom.activeCapoBanner.innerHTML = '';
      }
    }

    dom.pianoDiagramBox.innerHTML = renderPianoDiagramSvg(targetChord, preferFlats);
    dom.guitarDiagramBox.innerHTML = renderGuitarDiagramSvg(guitarChord, Boolean(state.leftHandedGuitar), preferFlats, vIdx, capo);

    // Interactive 12-Fret Guitar Neck Explorer
    if (dom.fretboardViz && Visuals && Visuals.renderInteractiveFretboard && Theory.getFullFretboardMap) {
      var fretMap = Theory.getFullFretboardMap(state.tonicPc, state.modeKey, targetChord, capo, activeDiag);
      var keySummaryInfo = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
      var lensMode = state.fretboardLens || (state.fretboardFullScale === false ? 'hookBox' : 'full');
      Visuals.renderInteractiveFretboard(dom.fretboardViz, fretMap, {
        leftHanded: Boolean(state.leftHandedGuitar),
        lensMode: lensMode,
        labelMode: state.fretboardLabels === 'intervals' ? 'intervals' : 'notes',
        keyInfo: keySummaryInfo,
        activeChordObj: targetChord
      }, function (midiVal, cellMeta) {
        if (Audio.playGuitarPluck) Audio.playGuitarPluck(midiVal, 0.72, 0.88);
        else Audio.playMelodyNote(midiVal, 0.55);
        if (dom.fretboardViz && cellMeta && typeof cellMeta.stringIdx === 'number') {
          var strEl = dom.fretboardViz.querySelector('[data-neck-string="' + cellMeta.stringIdx + '"]');
          if (strEl) {
            strEl.classList.add('is-string-ring');
            setTimeout(function () { strEl.classList.remove('is-string-ring'); }, 320);
          }
        }
      });
    }

    // Interactive Key Scale & Pentatonic Hook Notes Explorer
    if (dom.scaleNotesBar) {
      var summary = Theory.getKeyScaleSummary(state.tonicPc, state.modeKey);
      var scaleKeyInfo = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
      dom.scaleNotesBar.textContent = '';
      var sHead = document.createElement('div');
      sHead.className = 'voicing-box-title';
      var sTitle = document.createElement('span');
      sTitle.textContent = 'Playable Scale & Hook Notes';
      var sDesc = document.createElement('span');
      sDesc.className = 'song-meta-text';
      sDesc.textContent = summary.description;
      sHead.appendChild(sTitle);
      sHead.appendChild(sDesc);
      dom.scaleNotesBar.appendChild(sHead);

      var sRow = document.createElement('div');
      sRow.className = 'scale-notes-row';
      for (var sn = 0; sn < summary.scaleNotes.length; sn++) {
        (function (noteObj) {
          var pill = document.createElement('button');
          pill.type = 'button';
          pill.className = 'scale-note-pill' + (noteObj.isPentatonic ? ' is-pentatonic' : '');
          var nSpan = document.createElement('span');
          nSpan.textContent = noteObj.name;
          var dSpan = document.createElement('span');
          dSpan.className = 'scale-note-deg';
          dSpan.textContent = noteObj.degree;
          pill.appendChild(nSpan);
          pill.appendChild(dSpan);
          pill.title = 'Tap to hear ' + noteObj.name + (noteObj.isPentatonic ? ' (Pentatonic hook note)' : ' (In-key scale note)');
          if (Theory.getNoteTheoryTooltip) {
            setTipAttrs(pill, Theory.getNoteTheoryTooltip(noteObj.midi, scaleKeyInfo, targetChord, 'Degree ' + noteObj.degree + ' • Click to audition hook tone.'));
          }
          pill.addEventListener('click', function () {
            Audio.playMelodyNote(noteObj.midi, 0.5);
          });
          sRow.appendChild(pill);
        })(summary.scaleNotes[sn]);
      }
      dom.scaleNotesBar.appendChild(sRow);
    }

    dom.capoAdvisorList.innerHTML = '';
    if (chordObjs.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'song-insight';
      empty.textContent = 'Build a chord progression to calculate the easiest acoustic guitar capo positions.';
      dom.capoAdvisorList.appendChild(empty);
      return;
    }

    var capos = Theory.getCapoRecommendations(chordObjs);
    for (var i = 0; i < capos.length; i++) {
      (function (cap) {
        var capFret = typeof cap.capo === 'number'
          ? cap.capo
          : (typeof cap.fret === 'number' ? cap.fret : (Number(String(cap.label || '').replace(/[^0-9]/g, '')) || 0));
        var isApplied = capo === capFret && capFret > 0;
        var card = document.createElement('div');
        card.className = 'capo-card' + (isApplied ? ' is-active' : '');
        var left = document.createElement('div');
        var lbl = document.createElement('div');
        lbl.className = 'capo-label';
        lbl.textContent = cap.label;
        var shapes = document.createElement('div');
        shapes.className = 'capo-chords';
        shapes.textContent = 'Shapes: ' + cap.playedChords.join('  •  ');
        left.appendChild(lbl);
        left.appendChild(shapes);

        var actWrap = document.createElement('div');
        actWrap.style.display = 'inline-flex';
        actWrap.style.gap = '6px';
        actWrap.style.flexShrink = '0';

        if (capFret > 0) {
          var applyBtn = document.createElement('button');
          applyBtn.type = 'button';
          applyBtn.className = 'studio-btn is-sm' + (isApplied ? ' is-active' : '');
          applyBtn.textContent = isApplied ? 'Capo On' : 'Apply Capo';
          applyBtn.addEventListener('click', function () {
            state.activeCapo = isApplied ? 0 : capFret;
            state.guitarShapeIdx = 0;
            saveState();
            renderVoicingsPanel();
            showToast(state.activeCapo > 0 ? ('Applied Virtual Capo Fret ' + state.activeCapo) : 'Cleared Virtual Capo');
          });
          actWrap.appendChild(applyBtn);
        }

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'studio-btn is-sm';
        btn.textContent = 'Hear';
        btn.addEventListener('click', function () {
          toggleLoopPlayback('loop');
        });
        actWrap.appendChild(btn);

        card.appendChild(left);
        card.appendChild(actWrap);
        dom.capoAdvisorList.appendChild(card);
      })(capos[i]);
    }
  }

  function renderLyricsAndArrangementPanel() {
    var sec = getActiveSectionData();
    var chordObjs = getActiveChordObjects();
    var barsPerLine = state.lyricBarsPerLine || 1;
    dom.lyricSectionLabel.textContent = state.activeSection + ' Lyrics & Musical Prosody';
    if (dom.lyricEditor.value !== (sec.lyrics || '')) {
      dom.lyricEditor.value = sec.lyrics || '';
    }

    var lines = (sec.lyrics || '').split(/\r?\n/);
    dom.syllableMeterList.innerHTML = '';

    // Map rhyme keys to palette indices
    var rhymeGroups = {};
    var rhymeCount = 0;
    var lineData = [];

    for (var i = 0; i < lines.length; i++) {
      var text = lines[i];
      var cleanForMeter = text.replace(/\[[^\]]+\]/g, '');
      var syl = Export.estimateLineSyllables(cleanForMeter);
      var rKey = Export.getEndWordRhymeKey(cleanForMeter);
      if (rKey) {
        if (!rhymeGroups[rKey]) rhymeGroups[rKey] = { count: 0, letter: '' };
        rhymeGroups[rKey].count++;
      }
      lineData.push({ text: text, syl: syl, rKey: rKey });
    }

    var letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    Object.keys(rhymeGroups).forEach(function (k) {
      if (rhymeGroups[k].count >= 2) {
        rhymeGroups[k].letter = letters[rhymeCount % letters.length];
        rhymeGroups[k].color = RHYME_PALETTE[rhymeCount % RHYME_PALETTE.length];
        rhymeCount++;
      }
    });

    var schemeLetters = [];
    var nonBlankCount = 0;
    var melodyNotes = sec.melodyNotes || [];

    for (var l = 0; l < lineData.length; l++) {
      var item = lineData[l];
      var isNonBlank = Boolean(item.text.trim());
      var barStartIdx = isNonBlank && chordObjs.length > 0
        ? (nonBlankCount * barsPerLine) % chordObjs.length
        : (nonBlankCount * barsPerLine);
      var isActivePlayingBar = isNonBlank && playingChordIdx >= 0 && chordObjs.length > 0 &&
        (playingChordIdx >= barStartIdx && playingChordIdx < barStartIdx + barsPerLine);

      var row = document.createElement('div');
      row.className = 'syllable-line' + (isActivePlayingBar ? ' is-active-bar' : '');

      var leftWrap = document.createElement('div');
      leftWrap.style.display = 'inline-flex';
      leftWrap.style.alignItems = 'center';
      leftWrap.style.gap = '6px';
      leftWrap.style.minWidth = '0';

      if (isNonBlank && chordObjs.length > 0) {
        var barChordObj = chordObjs[barStartIdx % chordObjs.length];
        var barBtn = document.createElement('button');
        barBtn.type = 'button';
        barBtn.className = 'lyric-bar-chord-btn';
        barBtn.textContent = 'B' + (barStartIdx + 1) + ' ' + barChordObj.symbol;
        barBtn.setAttribute('aria-label', 'Play Bar ' + (barStartIdx + 1) + ' chord ' + barChordObj.symbol);
        barBtn.title = 'Hear Bar ' + (barStartIdx + 1) + ' chord (' + barChordObj.symbol + ')';
        (function (cObj, bIdx) {
          barBtn.addEventListener('click', function () {
            selectedProgIndex = bIdx;
            selectedChordObj = cObj;
            playChordObject(cObj);
            renderAll();
          });
        })(barChordObj, barStartIdx % chordObjs.length);
        leftWrap.appendChild(barBtn);
      }

      var preview = document.createElement('span');
      preview.textContent = isNonBlank ? item.text.trim().slice(0, 28) : '(blank line)';
      preview.style.color = isNonBlank ? '' : 'var(--text-muted)';
      preview.style.overflow = 'hidden';
      preview.style.textOverflow = 'ellipsis';
      preview.style.whiteSpace = 'nowrap';
      leftWrap.appendChild(preview);

      var right = document.createElement('span');
      right.style.display = 'inline-flex';
      right.style.gap = '5px';
      right.style.alignItems = 'center';
      right.style.flexShrink = '0';

      if (item.rKey && rhymeGroups[item.rKey] && rhymeGroups[item.rKey].letter) {
        var rg = rhymeGroups[item.rKey];
        if (isNonBlank) schemeLetters.push(rg.letter);
        var rBadge = document.createElement('span');
        rBadge.className = 'rhyme-badge';
        rBadge.style.background = rg.color.bg;
        rBadge.style.color = rg.color.fg;
        rBadge.textContent = rg.letter;
        rBadge.setAttribute('aria-label', 'Rhyme group ' + rg.letter);
        right.appendChild(rBadge);
      } else if (isNonBlank) {
        schemeLetters.push('·');
      }

      if (isNonBlank && melodyNotes.length > 0) {
        var stepStart = (nonBlankCount * barsPerLine) * 8;
        var stepEnd = stepStart + barsPerLine * 8;
        var lineMelodyCount = 0;
        for (var mn = 0; mn < melodyNotes.length; mn++) {
          if (melodyNotes[mn].step >= stepStart && melodyNotes[mn].step < stepEnd) {
            lineMelodyCount++;
          }
        }
        var fitBadge = document.createElement('span');
        var isLocked = lineMelodyCount > 0 && Math.abs(item.syl - lineMelodyCount) <= 2;
        fitBadge.className = 'lyric-fit-badge' + (isLocked ? ' is-locked' : '');
        fitBadge.textContent = '♪' + lineMelodyCount;
        fitBadge.setAttribute('aria-label', lineMelodyCount + ' melody notes matching ' + item.syl + ' syllables');
        fitBadge.title = lineMelodyCount + " melody notes in this line's bar window (" + item.syl + ' syllables)';
        right.appendChild(fitBadge);
      }

      var sCount = document.createElement('span');
      sCount.className = 'syllable-count';
      sCount.textContent = item.syl + ' syl';
      right.appendChild(sCount);

      row.appendChild(leftWrap);
      row.appendChild(right);
      dom.syllableMeterList.appendChild(row);
      if (isNonBlank) nonBlankCount++;
    }

    if (dom.rhymeSchemeBadge) {
      dom.rhymeSchemeBadge.textContent = schemeLetters.length >= 2 ? ('Scheme: ' + schemeLetters.slice(0, 8).join('')) : 'Scheme: —';
    }

    // Live Rhyme Helper Bar
    if (dom.rhymeHelperBar) {
      dom.rhymeHelperBar.innerHTML = '';
      var suggestions = getRhymeSuggestionsForLyrics(sec.lyrics || '');
      if (!suggestions || (suggestions.perfect.length === 0 && suggestions.slant.length === 0)) {
        dom.rhymeHelperBar.innerHTML = '<span class="song-meta-text">Rhyme Co-Writer: end any line with a word (e.g. night, stay, heart, fire, rain, gold) for instant perfect &amp; slant rhymes.</span>';
      } else {
        var rLbl = document.createElement('span');
        rLbl.className = 'next-chords-label';
        rLbl.textContent = 'Rhymes for "' + suggestions.targetWord + '":';
        dom.rhymeHelperBar.appendChild(rLbl);

        suggestions.perfect.forEach(function (rw) {
          var chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'rhyme-chip';
          chip.textContent = rw;
          chip.title = 'Insert "' + rw + '" into lyrics';
          chip.addEventListener('click', function () { appendRhymeWordToEditor(rw); });
          dom.rhymeHelperBar.appendChild(chip);
        });
        suggestions.slant.forEach(function (sw) {
          var sChip = document.createElement('button');
          sChip.type = 'button';
          sChip.className = 'rhyme-chip is-slant';
          sChip.textContent = sw + ' ~';
          sChip.setAttribute('aria-label', 'Insert slant rhyme ' + sw);
          sChip.title = 'Near/Slant rhyme (~ = slant rhyme) — click to insert "' + sw + '"';
          sChip.addEventListener('click', function () { appendRhymeWordToEditor(sw); });
          dom.rhymeHelperBar.appendChild(sChip);
        });
      }
    }

    // Arrangement Chain
    dom.arrangementChain.textContent = '';
    for (var a = 0; a < state.arrangement.length; a++) {
      (function (idx, secName) {
        var chip = document.createElement('span');
        var isPlayingChip = activePlaybackMode === 'arrangement' && activeArrIdx === idx;
        chip.className = 'arr-chip' + (isPlayingChip ? ' is-playing' : '');
        chip.setAttribute('data-arr-idx', String(idx));
        var secChords = state.sections[secName] ? state.sections[secName].chords.length : 0;
        var lblSpan = document.createElement('span');
        lblSpan.textContent = secName + ' (' + secChords + ')';
        chip.appendChild(lblSpan);
        if (secChords === 0) chip.style.borderStyle = 'dashed';

        var mvLeft = document.createElement('button');
        mvLeft.type = 'button';
        mvLeft.className = 'arr-mini-btn';
        mvLeft.textContent = '◀';
        mvLeft.setAttribute('aria-label', 'Move slot ' + (idx + 1) + ' ' + secName + ' earlier');
        mvLeft.title = 'Move earlier in arrangement';
        mvLeft.disabled = idx === 0;
        mvLeft.addEventListener('click', function (ev) {
          ev.stopPropagation();
          if (idx <= 0) return;
          pushHistory();
          var tmp = state.arrangement[idx - 1];
          state.arrangement[idx - 1] = state.arrangement[idx];
          state.arrangement[idx] = tmp;
          saveState();
          renderLyricsAndArrangementPanel();
          renderSongBuilderPanel();
        });

        var mvRight = document.createElement('button');
        mvRight.type = 'button';
        mvRight.className = 'arr-mini-btn';
        mvRight.textContent = '▶';
        mvRight.setAttribute('aria-label', 'Move slot ' + (idx + 1) + ' ' + secName + ' later');
        mvRight.title = 'Move later in arrangement';
        mvRight.disabled = idx >= state.arrangement.length - 1;
        mvRight.addEventListener('click', function (ev) {
          ev.stopPropagation();
          if (idx >= state.arrangement.length - 1) return;
          pushHistory();
          var tmp = state.arrangement[idx + 1];
          state.arrangement[idx + 1] = state.arrangement[idx];
          state.arrangement[idx] = tmp;
          saveState();
          renderLyricsAndArrangementPanel();
          renderSongBuilderPanel();
        });

        var dupBtn = document.createElement('button');
        dupBtn.type = 'button';
        dupBtn.className = 'arr-mini-btn';
        dupBtn.textContent = '⧉';
        dupBtn.setAttribute('aria-label', 'Duplicate slot ' + (idx + 1) + ' ' + secName);
        dupBtn.title = 'Duplicate section slot';
        dupBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          pushHistory();
          state.arrangement.splice(idx + 1, 0, secName);
          saveState();
          renderLyricsAndArrangementPanel();
          renderSongBuilderPanel();
        });

        var rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'prog-mini-btn is-del';
        rm.textContent = '×';
        rm.setAttribute('aria-label', 'Remove slot ' + (idx + 1) + ' ' + secName + ' from arrangement');
        rm.title = 'Remove from timeline';
        rm.addEventListener('click', function (ev) {
          ev.stopPropagation();
          pushHistory();
          state.arrangement.splice(idx, 1);
          saveState();
          renderLyricsAndArrangementPanel();
          renderSongBuilderPanel();
        });
        chip.appendChild(mvLeft);
        chip.appendChild(mvRight);
        chip.appendChild(dupBtn);
        chip.appendChild(rm);
        dom.arrangementChain.appendChild(chip);
      })(a, state.arrangement[a]);
    }
  }

  function renderIntelTabs() {
    var tabs = [
      { id: 'songs', tabEl: dom.intelTabSongs, panelEl: dom.panelSongs },
      { id: 'song', tabEl: dom.intelTabSong, panelEl: dom.panelSongBuilder },
      { id: 'voicings', tabEl: dom.intelTabVoicings, panelEl: dom.panelVoicings },
      { id: 'lyrics', tabEl: dom.intelTabLyrics, panelEl: dom.panelLyrics },
      { id: 'beats', tabEl: dom.intelTabBeats, panelEl: dom.panelBeats }
    ];
    for (var i = 0; i < tabs.length; i++) {
      var active = state.activeIntelTab === tabs[i].id;
      if (tabs[i].tabEl) {
        tabs[i].tabEl.classList.toggle('is-active', active);
        tabs[i].tabEl.setAttribute('aria-selected', active ? 'true' : 'false');
        tabs[i].tabEl.tabIndex = active ? 0 : -1;
      }
      if (tabs[i].panelEl) {
        tabs[i].panelEl.classList.toggle('is-active', active);
      }
    }
  }

  var BEAT_LANES = [
    { idx: 0, name: 'Kick', voice: 'kick', states: ['Off (Silent)', '• Normal Kick', '! Accent Kick (Loud)', '★ 808 Sub Boom'] },
    { idx: 1, name: 'Snare / Clap', voice: 'snare', states: ['Off (Silent)', '• Normal Snare', '! Accent Snare (Loud)', '★ Layered Handclap'] },
    { idx: 2, name: 'Hi-Hat', voice: 'hat', states: ['Off (Silent)', '• Closed Hi-Hat', '! Accented Hi-Hat', 'O Open Hi-Hat (Sustain)'] },
    { idx: 3, name: 'Perc / Rim', voice: 'shaker', states: ['Off (Silent)', '• Shaker', '! Rimshot / Cross-Stick', '★ Wood Clave'] }
  ];

  function getBeatSubdivLabel(stepIdx) {
    return 'Beat ' + (Math.floor(stepIdx / 4) + 1) + ['', ' e', ' &', ' a'][stepIdx % 4];
  }

  function getActiveBeatGrid() {
    var sec = getActiveSectionData();
    if (Audio && Audio.decodeBeatPattern) {
      if (sec && sec.useCustomBeat && sec.beatPattern && (!Audio.hasBeatHits || Audio.hasBeatHits(sec.beatPattern))) {
        return Audio.decodeBeatPattern(sec.beatPattern);
      }
      if (sec && sec.groove && sec.groove !== 'custom' && sec.groove !== 'off' && sec.groove !== 'chordsOnly' && sec.groove !== 'click' && Audio.getGroovePreset) {
        return Audio.getGroovePreset(sec.groove).grid;
      }
      if (state.groove === 'custom' && state.beatPattern) {
        return Audio.decodeBeatPattern(state.beatPattern);
      }
      if (Audio.getGroovePreset) {
        var presetKey = (!state.groove || state.groove === 'off' || state.groove === 'chordsOnly' || state.groove === 'click')
          ? 'pop'
          : state.groove;
        return Audio.getGroovePreset(presetKey).grid;
      }
      if (state.beatPattern) return Audio.decodeBeatPattern(state.beatPattern);
    }
    return [
      [2,0,0,0,0,0,0,0,2,0,1,0,0,0,0,0],
      [0,0,0,0,2,0,0,0,0,0,0,0,2,0,0,0],
      [2,0,1,0,2,0,1,0,2,0,1,0,2,0,1,0],
      [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]
    ];
  }

  function countBeatGridHits(grid) {
    var cnt = 0;
    for (var l = 0; l < 4; l++) {
      for (var s = 0; s < 16; s++) {
        if (grid[l] && grid[l][s] > 0) cnt++;
      }
    }
    return cnt;
  }

  function commitBeatGrid(grid, opts) {
    if (!opts || !opts.skipHistory) pushHistory();
    state.beatPattern = Audio && Audio.encodeBeatPattern ? Audio.encodeBeatPattern(grid) : '';
    state.groove = 'custom';
    var sec = getActiveSectionData();
    if (sec) {
      if (sec.useCustomBeat) {
        sec.beatPattern = state.beatPattern;
        sec.groove = 'custom';
      } else if (sec.groove && sec.groove !== 'custom') {
        sec.groove = '';
      }
    }
    Audio.setSettings({ groove: state.groove, beatPattern: state.beatPattern });
    saveState();
    syncHeaderControls();
    renderSectionFlowBar();
    renderBeatStudioPanel();
  }

  function renderBeatStudioPanel(playheadStep16) {
    if (!dom.beatStepGrid) return;
    var sec = getActiveSectionData();
    var grid = getActiveBeatGrid();
    var bank = state.beatBank || 'all';
    var startStep = bank === '9-16' ? 8 : 0;
    var endStep = bank === '1-8' ? 8 : 16;
    if (dom.beatGenStyleSelect) {
      dom.beatGenStyleSelect.value = state.beatGenStyle || 'smartSection';
    }
    if (dom.beatActiveBadge) {
      var hitsCount = countBeatGridHits(grid);
      var grvOptLabel = '';
      if (dom.grooveSelect && dom.grooveSelect.selectedIndex >= 0) {
        grvOptLabel = dom.grooveSelect.options[dom.grooveSelect.selectedIndex].textContent;
      }
      if (sec && sec.useCustomBeat) {
        dom.beatActiveBadge.textContent = 'Pinned: ' + state.activeSection + ' • ' + hitsCount + ' hits';
      } else if (state.groove === 'custom') {
        dom.beatActiveBadge.textContent = 'Custom Beat • ' + hitsCount + ' hits';
      } else {
        dom.beatActiveBadge.textContent = 'Preset: ' + (grvOptLabel || state.groove) + ' • ' + hitsCount + ' hits';
      }
    }

    if (dom.beatPlayOnlyBtn) {
      var drumsPlaying = Audio.isPlaying() && activePlaybackMode === 'drums';
      dom.beatPlayOnlyBtn.classList.toggle('is-playing', drumsPlaying);
      dom.beatPlayOnlyBtn.textContent = drumsPlaying ? '■ Stop Drums' : '▶ Drums Only';
    }

    var hadGridFocus = dom.beatStepGrid.contains(document.activeElement);
    dom.beatStepGrid.textContent = '';
    dom.beatStepGrid.classList.toggle('is-bank-half', bank !== 'all');

    // Beat header ruler (1 e & a 16th-note subdivisions)
    var hdrRow = document.createElement('div');
    hdrRow.className = 'beat-lane-row is-header';
    hdrRow.setAttribute('aria-hidden', 'true');
    var corner = document.createElement('div');
    corner.className = 'beat-lane-label';
    corner.textContent = 'Voice';
    hdrRow.appendChild(corner);

    var hdrSteps = document.createElement('div');
    hdrSteps.className = 'beat-steps-row';
    var subdivChars = ['', 'e', '&', 'a'];
    for (var hs = startStep; hs < endStep; hs++) {
      var hCell = document.createElement('div');
      hCell.className = 'beat-step-hdr' + (hs % 4 === 0 ? ' is-bar-down' : '');
      hCell.textContent = hs % 4 === 0 ? String(Math.floor(hs / 4) + 1) : subdivChars[hs % 4];
      hCell.title = getBeatSubdivLabel(hs) + ' (16th step ' + (hs + 1) + ') — & = 8th upbeat; e/a = 16ths';
      hdrSteps.appendChild(hCell);
    }
    hdrRow.appendChild(hdrSteps);
    dom.beatStepGrid.appendChild(hdrRow);

    if (beatFocusStep < startStep || beatFocusStep >= endStep) {
      beatFocusStep = startStep;
    }

    for (var l = 0; l < BEAT_LANES.length; l++) {
      (function (laneInfo) {
        var row = document.createElement('div');
        row.className = 'beat-lane-row';
        var lblBtn = document.createElement('button');
        lblBtn.type = 'button';
        lblBtn.className = 'beat-lane-label is-audition';
        lblBtn.textContent = laneInfo.name;
        lblBtn.setAttribute('aria-label', 'Preview ' + laneInfo.name + ' drum sound');
        lblBtn.title = 'Tap to preview ' + laneInfo.name;
        var altChar = laneInfo.idx === 2 ? 'O' : '★';
        setTipAttrs(lblBtn, {
          title: laneInfo.name + ' Lane',
          badge: 'Tap to Audition',
          tone: 'cyan',
          body: 'Step symbols on this row cycle: Blank = Off, • = ' + laneInfo.states[1] + ', ! = ' + laneInfo.states[2] + ', ' + altChar + ' = ' + laneInfo.states[3] + '.',
          hint: 'Click lane label to preview sound; click or press Space on any pad to program.'
        });
        lblBtn.addEventListener('click', function () {
          if (Audio.playDrumHit) Audio.playDrumHit(laneInfo.voice, state.drumKit || 'studio', 0.9);
        });
        row.appendChild(lblBtn);

        var stepsWrap = document.createElement('div');
        stepsWrap.className = 'beat-steps-row';
        for (var s = startStep; s < endStep; s++) {
          (function (stepIdx) {
            var val = (grid[laneInfo.idx] && grid[laneInfo.idx][stepIdx]) ? grid[laneInfo.idx][stepIdx] : 0;
            var nxtStateIdx = (val + 1) % 4;
            var symChar = val === 0 ? '' : (val === 3 ? (laneInfo.idx === 2 ? 'O' : '★') : (val === 2 ? '!' : '•'));
            var subLbl = getBeatSubdivLabel(stepIdx);
            var btn = document.createElement('button');
            btn.type = 'button';
            var cls = 'beat-step-btn state-' + val;
            if (stepIdx % 4 === 0) cls += ' is-downbeat is-beat-start';
            if (typeof playheadStep16 === 'number' && playheadStep16 === stepIdx) cls += ' is-playhead';
            btn.className = cls;
            btn.setAttribute('data-state', String(val));
            btn.setAttribute('data-lane', String(laneInfo.idx));
            btn.setAttribute('data-step', String(stepIdx));
            btn.setAttribute('aria-label', laneInfo.name + ', Step ' + (stepIdx + 1) + ' (' + subLbl + '): ' + laneInfo.states[val] + '. Activate for ' + laneInfo.states[nxtStateIdx]);
            btn.title = laneInfo.name + ' • ' + subLbl + ': ' + laneInfo.states[val];
            setTipAttrs(btn, {
              title: laneInfo.name + ' • ' + subLbl + ' (Step ' + (stepIdx + 1) + ')',
              badge: laneInfo.states[val],
              tone: val === 3 ? 'violet' : (val === 2 ? 'gold' : 'cyan'),
              body: 'Pad symbol "' + (symChar || 'Blank') + '" = ' + laneInfo.states[val] + '.',
              meta: 'Full Cycle: Off → • Normal → ! ' + (laneInfo.idx === 3 ? 'Rimshot' : 'Accent') + ' → ' + (laneInfo.idx === 2 ? 'O Open Hat' : laneInfo.states[3]),
              hint: 'Click or press Space to switch to ' + laneInfo.states[nxtStateIdx] + '.'
            });
            btn.tabIndex = (laneInfo.idx === beatFocusLane && stepIdx === beatFocusStep) ? 0 : -1;
            btn.textContent = symChar;

            btn.addEventListener('click', function () {
              beatFocusLane = laneInfo.idx;
              beatFocusStep = stepIdx;
              var curGrid = getActiveBeatGrid();
              var nextVal = (curGrid[laneInfo.idx][stepIdx] + 1) % 4;
              curGrid[laneInfo.idx][stepIdx] = nextVal;
              if (dom.beatStepStatus) {
                dom.beatStepStatus.textContent = laneInfo.name + ' • ' + subLbl + ' (Step ' + (stepIdx + 1) + '): ' +
                  laneInfo.states[nextVal] + ' — activate again for ' + laneInfo.states[(nextVal + 1) % 4];
              }
              commitBeatGrid(curGrid);
              if (nextVal > 0 && Audio.playDrumHit) {
                var pvVoice = laneInfo.voice;
                if (laneInfo.idx === 0 && nextVal === 3) pvVoice = 'kick808';
                else if (laneInfo.idx === 1 && nextVal === 3) pvVoice = 'clap';
                else if (laneInfo.idx === 2 && nextVal === 3) pvVoice = 'openHat';
                else if (laneInfo.idx === 3 && nextVal === 2) pvVoice = 'rim';
                else if (laneInfo.idx === 3 && nextVal === 3) pvVoice = 'clave';
                Audio.playDrumHit(pvVoice, state.drumKit || 'studio', nextVal === 2 ? 1.0 : 0.78);
              }
            });

            btn.addEventListener('keydown', function (ev) {
              var nl = laneInfo.idx;
              var ns = stepIdx;
              if (ev.key === 'ArrowRight') ns = Math.min(endStep - 1, stepIdx + 1);
              else if (ev.key === 'ArrowLeft') ns = Math.max(startStep, stepIdx - 1);
              else if (ev.key === 'ArrowDown') nl = Math.min(BEAT_LANES.length - 1, laneInfo.idx + 1);
              else if (ev.key === 'ArrowUp') nl = Math.max(0, laneInfo.idx - 1);
              else return;
              ev.preventDefault();
              beatFocusLane = nl;
              beatFocusStep = ns;
              renderBeatStudioPanel(playheadStep16);
              var nxtBtn = dom.beatStepGrid.querySelector('[data-lane="' + nl + '"][data-step="' + ns + '"]');
              if (nxtBtn) nxtBtn.focus();
            });

            stepsWrap.appendChild(btn);
          })(s);
        }
        row.appendChild(stepsWrap);
        dom.beatStepGrid.appendChild(row);
      })(BEAT_LANES[l]);
    }

    if (hadGridFocus) {
      var refocusedStep = dom.beatStepGrid.querySelector('.beat-step-btn[data-lane="' + beatFocusLane + '"][data-step="' + beatFocusStep + '"]');
      if (refocusedStep) refocusedStep.focus({ preventScroll: true });
    }
  }

  function updateBeatPlayhead(step16) {
    if (!dom.beatStepGrid) return;
    var btns = dom.beatStepGrid.querySelectorAll('.beat-step-btn');
    for (var i = 0; i < btns.length; i++) {
      var st = Number(btns[i].getAttribute('data-step'));
      btns[i].classList.toggle('is-playhead', st === step16);
    }
  }

  var GROOVE_OPTIONS = [
    { val: '', label: 'Groove: Global' },
    { val: 'pop', label: 'Pop / Rock' },
    { val: 'fourFloor', label: '4-On-Floor' },
    { val: 'acoustic', label: 'Acoustic Pulse' },
    { val: 'halfTime', label: 'Half-Time Bridge' },
    { val: 'boomBap', label: 'Lo-Fi Boom-Bap' },
    { val: 'lofi', label: 'Lo-Fi Swing' },
    { val: 'indie', label: 'Indie 8ths' },
    { val: 'ballad', label: 'Ballad' },
    { val: 'shuffle', label: '50s/60s Shuffle' },
    { val: 'bossa', label: 'Bossa Nova' },
    { val: 'trap', label: 'Trap / Modern 808' },
    { val: 'reggaeton', label: 'Reggaeton Dembow' },
    { val: 'afrobeats', label: 'Afrobeats Bounce' },
    { val: 'discoFunk', label: 'Disco / Funk' },
    { val: 'house', label: 'Deep House' },
    { val: 'dnb', label: 'Drum & Bass' },
    { val: 'motown', label: 'Motown Pocket' },
    { val: 'countryTrain', label: 'Country Train' },
    { val: 'synthwave', label: '80s Synthwave' },
    { val: 'custom', label: 'Custom 16-Step' },
    { val: 'click', label: 'Metronome' },
    { val: 'chordsOnly', label: 'Drums Tacit' },
    { val: 'off', label: 'Drums Off' }
  ];

  var PLAYSTYLE_OPTIONS = [
    { val: '', label: 'Style: Global' },
    { val: 'strum', label: 'Strum' },
    { val: 'block', label: 'Block' },
    { val: 'pad', label: 'Sustained Pad' },
    { val: 'arpUp', label: 'Arp Up' },
    { val: 'arpDown', label: 'Arp Down' },
    { val: 'arp', label: 'Arpeggio' },
    { val: 'pulse8', label: 'Pop 8th Pulse' },
    { val: 'tresillo', label: 'Tresillo (3-3-2)' },
    { val: 'offbeat', label: 'Offbeat Skank' }
  ];

  var BASS_OPTIONS = [
    { val: '', label: 'Bass: Global' },
    { val: 'root', label: 'Root Anchor' },
    { val: 'octave', label: 'Octave Drive' },
    { val: 'fifth', label: 'Root–5th' },
    { val: 'walking', label: 'Walking Climb' },
    { val: 'syncopated', label: 'Syncopated Pocket' },
    { val: 'pedal', label: 'Tonic Pedal 8ths' },
    { val: 'subDrop', label: '808 Sub Drop' }
  ];

  var HARMONY_OPTIONS = [
    { val: 'auto', label: 'Harm: Global' },
    { val: 'on', label: 'Harm: 3rd ON' },
    { val: 'off', label: 'Harm: OFF' }
  ];

  function getNextSectionCandidateInArrangement(secName) {
    var arr = Array.isArray(state.arrangement) ? state.arrangement : [];
    for (var i = 0; i < arr.length - 1; i++) {
      if (arr[i] === secName && arr[i + 1] !== secName) {
        var nextSec = state.sections[arr[i + 1]];
        if (nextSec && nextSec.chords && nextSec.chords.length > 0) {
          return arr[i + 1];
        }
      }
    }
    var curIdx = SECTION_NAMES.indexOf(secName);
    for (var step = 1; step < SECTION_NAMES.length; step++) {
      var cand = SECTION_NAMES[(curIdx + step) % SECTION_NAMES.length];
      if (state.sections[cand] && state.sections[cand].chords && state.sections[cand].chords.length > 0) {
        return cand;
      }
    }
    return null;
  }

  function applySuggestionToSection(secName, sugObj) {
    if (!sugObj || !Array.isArray(sugObj.chords)) return;
    pushHistory();
    if (!state.sections[secName]) state.sections[secName] = createEmptySectionObj();
    var sec = state.sections[secName];
    sec.chords = sugObj.chords.slice();
    sec.chordBeats = Array.isArray(sugObj.chordBeats) && sugObj.chordBeats.length === sec.chords.length
      ? sugObj.chordBeats.slice()
      : sec.chords.map(function () { return 4; });
    if (sugObj.suggestedGroove) sec.groove = sugObj.suggestedGroove;
    if (sugObj.suggestedBassFeel) sec.bassFeel = sugObj.suggestedBassFeel;
    ensureSectionBeats(sec);

    var chordObjs = sec.chords.map(function (c) { return Theory.parseChord(c); }).filter(Boolean);
    var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
    var mStyle = sugObj.melodyStyle || (Theory.getSectionRoleInfo ? Theory.getSectionRoleInfo(secName).defaultMelodyStyle : 'hitHook');
    sec.melodyNotes = Melody.generateMelody(mStyle, chordObjs, analysis, state.octaveShift, getChordBeatsForSection(sec));
    sec.melodyGrid = 8;

    state.activeSection = secName;
    selectedProgIndex = 0;
    selectedChordObj = chordObjs[0] || null;
    if (selectedChordObj) playChordObject(selectedChordObj);
    saveState();
    renderAll();
    showToast(secName + ': loaded "' + sugObj.name + '" loop + melody!');
  }

  function renderSectionFlowBar() {
    if (!dom.sectionFlowBar) return;
    var sec = getActiveSectionData();
    var roleInfo = Theory.getSectionRoleInfo ? Theory.getSectionRoleInfo(state.activeSection) : { roleBadge: 'Loop Part', roleTone: 'cyan', summary: '' };
    dom.sectionFlowBar.innerHTML = '';

    var left = document.createElement('div');
    left.className = 'section-flow-left';

    var rolePill = document.createElement('span');
    rolePill.className = 'section-role-pill tone-' + (roleInfo.roleTone || 'cyan');
    rolePill.textContent = state.activeSection + ': ' + roleInfo.roleBadge;
    setTipAttrs(rolePill, {
      title: state.activeSection + ' Musical Role',
      badge: roleInfo.roleBadge,
      tone: roleInfo.roleTone,
      body: roleInfo.summary,
      meta: roleInfo.theoryTip,
      hint: 'Use the Groove, Bass Feel & Repeat controls here to make each song part feel distinct.'
    });
    left.appendChild(rolePill);

    var grooveSel = document.createElement('select');
    grooveSel.className = 'studio-select';
    grooveSel.setAttribute('aria-label', 'Active section loop groove');
    GROOVE_OPTIONS.forEach(function (gOpt) {
      var o = document.createElement('option');
      o.value = gOpt.val;
      o.textContent = gOpt.val ? ('Groove: ' + gOpt.label) : gOpt.label;
      grooveSel.appendChild(o);
    });
    grooveSel.value = sec.groove || '';
    setTipAttrs(grooveSel, {
      title: 'Section Drum Groove Override',
      badge: 'Multi-Loop Dynamics',
      tone: 'cyan',
      body: 'Give ' + state.activeSection + ' its own drum groove (e.g. sparse Acoustic Pulse in Verses, heavy 4-On-Floor in Chorus, Half-Time in Bridge) during both Play Loop and Play All!',
      hint: 'Choose "Groove: Global" to follow the top header drum selector.'
    });
    grooveSel.addEventListener('change', function () {
      sec.groove = grooveSel.value;
      saveState();
      renderAll();
    });
    left.appendChild(grooveSel);

    var bassSel = document.createElement('select');
    bassSel.className = 'studio-select';
    bassSel.setAttribute('aria-label', 'Active section bass feel');
    BASS_OPTIONS.forEach(function (bOpt) {
      var o = document.createElement('option');
      o.value = bOpt.val;
      o.textContent = bOpt.val ? ('Bass: ' + bOpt.label) : bOpt.label;
      bassSel.appendChild(o);
    });
    bassSel.value = sec.bassFeel || '';
    setTipAttrs(bassSel, {
      title: 'Section Bassline Feel',
      badge: 'Arranger Engine',
      tone: 'emerald',
      body: 'Switch bass motion per section (Root anchors Verses, Walking climbs Pre-Choruses, Octave Pulse drives Choruses).',
      hint: 'Applies to live playback, Stems, WAV, and 5-Track MIDI export.'
    });
    bassSel.addEventListener('change', function () {
      sec.bassFeel = bassSel.value;
      saveState();
      renderAll();
    });
    left.appendChild(bassSel);

    var styleSel = document.createElement('select');
    styleSel.className = 'studio-select';
    styleSel.setAttribute('aria-label', 'Active section play style');
    PLAYSTYLE_OPTIONS.forEach(function (sOpt) {
      var o = document.createElement('option');
      o.value = sOpt.val;
      o.textContent = sOpt.val ? ('Style: ' + sOpt.label) : sOpt.label;
      styleSel.appendChild(o);
    });
    styleSel.value = sec.playStyle || '';
    styleSel.addEventListener('change', function () {
      pushHistory();
      sec.playStyle = styleSel.value;
      saveState();
      renderAll();
    });
    left.appendChild(styleSel);

    var repBtn = document.createElement('button');
    repBtn.type = 'button';
    repBtn.className = 'studio-btn is-sm' + ((sec.barsRepeat || 1) > 1 ? ' is-active' : '');
    repBtn.textContent = (sec.barsRepeat || 1) + '× Arr';
    setTipAttrs(repBtn, {
      title: 'Loop Repetitions in Full Song',
      badge: 'Currently ' + (sec.barsRepeat || 1) + '×',
      tone: 'gold',
      body: 'Controls how many times ' + state.activeSection + ' repeats each time it appears in the Full Song Arrangement & Exports.',
      hint: 'Click to toggle 1× ↔ 2× passes cleanly.'
    });
    repBtn.addEventListener('click', function () {
      sec.barsRepeat = (sec.barsRepeat || 1) === 1 ? 2 : 1;
      saveState();
      renderAll();
    });
    left.appendChild(repBtn);

    var right = document.createElement('div');
    right.className = 'section-flow-right';

    var nextPartner = state.activeSection === 'Verse' ? 'Chorus'
      : (state.activeSection === 'Pre-Chorus' ? 'Chorus'
      : (state.activeSection === 'Chorus' ? 'Bridge'
      : (state.activeSection === 'Bridge' ? 'Chorus' : 'Verse')));
    var nextSecData = state.sections[nextPartner] || createEmptySectionObj();
    var pairBtn = document.createElement('button');
    pairBtn.type = 'button';
    pairBtn.className = 'studio-btn is-sm is-cyan';
    pairBtn.textContent = (nextSecData.chords && nextSecData.chords.length > 0)
      ? ('▶ Hear → ' + nextPartner)
      : ('✦ Suggest ' + nextPartner);
    setTipAttrs(pairBtn, {
      title: 'Section Co-Builder: ' + state.activeSection + ' → ' + nextPartner,
      badge: nextSecData.chords && nextSecData.chords.length > 0 ? 'Transition Audition' : 'Auto-Pair Loop',
      tone: 'cyan',
      body: nextSecData.chords && nextSecData.chords.length > 0
        ? ('Plays the end of ' + state.activeSection + ' directly into ' + nextPartner + ' so you can hear the harmonic seam between your loops.')
        : ('Your ' + nextPartner + ' is empty! Click to generate a contrasting ' + nextPartner + ' chord progression, groove & melody paired to ' + state.activeSection + '.'),
      hint: 'Open 🏗 Song Builder on the right to see all 6 sections side by side.'
    });
    pairBtn.addEventListener('click', function () {
      var curTarget = state.sections[nextPartner];
      if (curTarget && curTarget.chords && curTarget.chords.length > 0) {
        playSectionPairPreview(state.activeSection, nextPartner);
      } else if (Theory.getSectionPairSuggestions) {
        var sugs = Theory.getSectionPairSuggestions(nextPartner, state.sections, state.tonicPc, state.modeKey);
        if (sugs && sugs[0]) applySuggestionToSection(nextPartner, sugs[0]);
      }
    });
    right.appendChild(pairBtn);

    dom.sectionFlowBar.appendChild(left);
    dom.sectionFlowBar.appendChild(right);
  }

  function renderSongBuilderPanel() {
    if (!dom.songPartsGrid) return;

    // 0. Dynamic Energy Arc Visualization (#builder-energy-viz)
    if (dom.builderEnergyViz && Visuals && Visuals.renderSongEnergySvg && Theory.analyzeSongEnergyArc) {
      var arcProfile = Theory.analyzeSongEnergyArc(state.sections, state.arrangement, state.tonicPc, state.modeKey);
      Visuals.renderSongEnergySvg(dom.builderEnergyViz, arcProfile, activePlaybackMode === 'arrangement' ? activeArrIdx : -1, function (slotIdx) {
        var targetName = state.arrangement[slotIdx];
        if (targetName) {
          state.activeSection = targetName;
          selectedProgIndex = -1;
          saveState();
          renderAll();
        }
      });
    }

    // 1. Timeline Chain Chips (#builder-arrangement-bar)
    if (dom.builderArrangementBar) {
      dom.builderArrangementBar.textContent = '';
      state.arrangement.forEach(function (secName, idx) {
        var secObj = state.sections[secName] || createEmptySectionObj();
        var isPlayingChip = activePlaybackMode === 'arrangement' && activeArrIdx === idx;
        var wrap = document.createElement('span');
        wrap.className = 'arr-chip' + (isPlayingChip ? ' is-playing' : (secName === state.activeSection ? ' is-active' : ''));
        wrap.setAttribute('data-arr-idx', String(idx));

        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'studio-btn is-sm arr-slot-main' + (isPlayingChip ? ' is-playing' : (secName === state.activeSection ? ' is-active' : ''));
        var repLabel = (secObj.barsRepeat || 1) > 1 ? (' ×' + secObj.barsRepeat) : '';
        chip.textContent = (idx + 1) + '. ' + secName + ' (' + secObj.chords.length + ')' + repLabel;
        if (secObj.chords.length === 0) chip.style.borderStyle = 'dashed';
        setTipAttrs(chip, {
          title: 'Timeline Slot #' + (idx + 1) + ': ' + secName,
          badge: secObj.chords.length ? (secObj.chords.join(' – ')) : 'Empty Part',
          tone: secObj.chords.length ? 'gold' : 'coral',
          body: 'Groove: ' + (secObj.groove || state.groove) + ' • Style: ' + (secObj.playStyle || state.playStyle) + ' • Bass: ' + (secObj.bassFeel || state.bassFeel) + ' • Repeats: ' + (secObj.barsRepeat || 1) + '×.',
          hint: 'Click to jump straight into editing "' + secName + '".'
        });
        chip.addEventListener('click', function () {
          state.activeSection = secName;
          selectedProgIndex = -1;
          saveState();
          renderAll();
        });

        var mvLeft = document.createElement('button');
        mvLeft.type = 'button';
        mvLeft.className = 'arr-mini-btn';
        mvLeft.textContent = '◀';
        mvLeft.setAttribute('aria-label', 'Move slot ' + (idx + 1) + ' ' + secName + ' earlier');
        mvLeft.title = 'Move slot earlier';
        mvLeft.disabled = idx === 0;
        mvLeft.addEventListener('click', function (ev) {
          ev.stopPropagation();
          if (idx <= 0) return;
          pushHistory();
          var tmp = state.arrangement[idx - 1];
          state.arrangement[idx - 1] = state.arrangement[idx];
          state.arrangement[idx] = tmp;
          saveState();
          renderSongBuilderPanel();
          renderLyricsAndArrangementPanel();
        });

        var mvRight = document.createElement('button');
        mvRight.type = 'button';
        mvRight.className = 'arr-mini-btn';
        mvRight.textContent = '▶';
        mvRight.setAttribute('aria-label', 'Move slot ' + (idx + 1) + ' ' + secName + ' later');
        mvRight.title = 'Move slot later';
        mvRight.disabled = idx >= state.arrangement.length - 1;
        mvRight.addEventListener('click', function (ev) {
          ev.stopPropagation();
          if (idx >= state.arrangement.length - 1) return;
          pushHistory();
          var tmp = state.arrangement[idx + 1];
          state.arrangement[idx + 1] = state.arrangement[idx];
          state.arrangement[idx] = tmp;
          saveState();
          renderSongBuilderPanel();
          renderLyricsAndArrangementPanel();
        });

        var dupBtn = document.createElement('button');
        dupBtn.type = 'button';
        dupBtn.className = 'arr-mini-btn';
        dupBtn.textContent = '⧉';
        dupBtn.setAttribute('aria-label', 'Duplicate slot ' + (idx + 1) + ' ' + secName);
        dupBtn.title = 'Duplicate slot';
        dupBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          pushHistory();
          state.arrangement.splice(idx + 1, 0, secName);
          saveState();
          renderSongBuilderPanel();
          renderLyricsAndArrangementPanel();
        });

        var rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'prog-mini-btn is-del';
        rmBtn.textContent = '×';
        rmBtn.setAttribute('aria-label', 'Remove slot ' + (idx + 1) + ' ' + secName + ' from arrangement');
        rmBtn.title = 'Remove slot from arrangement';
        rmBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          pushHistory();
          state.arrangement.splice(idx, 1);
          saveState();
          renderSongBuilderPanel();
          renderLyricsAndArrangementPanel();
        });

        wrap.appendChild(chip);
        wrap.appendChild(mvLeft);
        wrap.appendChild(mvRight);
        wrap.appendChild(dupBtn);
        wrap.appendChild(rmBtn);
        dom.builderArrangementBar.appendChild(wrap);
      });
    }

    // 2. Section Transition Seam Coach (#builder-transition-coach)
    if (dom.builderTransitionCoach && Theory.analyzeSectionTransitions) {
      var trAnalysis = Theory.analyzeSectionTransitions(state.sections, state.arrangement, state.tonicPc, state.modeKey);
      dom.builderTransitionCoach.innerHTML = '';
      if (!trAnalysis.items || trAnalysis.items.length === 0) {
        var emptyTr = document.createElement('div');
        emptyTr.className = 'song-meta-text';
        emptyTr.textContent = trAnalysis.overallTip;
        dom.builderTransitionCoach.appendChild(emptyTr);
      } else {
        trAnalysis.items.slice(0, 4).forEach(function (tr) {
          var row = document.createElement('div');
          row.className = 'transition-row';
          var leftWrap = document.createElement('div');
          leftWrap.style.minWidth = '0';
          leftWrap.style.flex = '1';

          var topLine = document.createElement('div');
          topLine.style.display = 'flex';
          topLine.style.alignItems = 'center';
          topLine.style.gap = '6px';
          topLine.style.flexWrap = 'wrap';
          var pLbl = document.createElement('strong');
          pLbl.style.fontSize = '0.82rem';
          pLbl.textContent = tr.pairLabel + ' (' + tr.fromLast + ' → ' + tr.toFirst + ')';
          var badge = document.createElement('span');
          badge.className = 'transition-badge tone-' + (tr.badgeTone || 'cyan');
          badge.textContent = tr.quality;
          topLine.appendChild(pLbl);
          topLine.appendChild(badge);

          var sum = document.createElement('div');
          sum.className = 'song-meta-text';
          sum.textContent = tr.summary;
          leftWrap.appendChild(topLine);
          leftWrap.appendChild(sum);

          var audBtn = document.createElement('button');
          audBtn.type = 'button';
          audBtn.className = 'studio-btn is-sm';
          audBtn.textContent = '▶ Hear Seam';
          setTipAttrs(audBtn, {
            title: 'Audition ' + tr.pairLabel + ' Transition',
            badge: tr.quality,
            tone: tr.badgeTone,
            body: tr.summary,
            hint: tr.suggestion
          });
          audBtn.addEventListener('click', function () {
            playSectionPairPreview(tr.fromName, tr.toName);
          });

          row.appendChild(leftWrap);
          row.appendChild(audBtn);
          dom.builderTransitionCoach.appendChild(row);
        });
      }
    }

    // 3. 6-Part Multi-Loop Section Grid (#song-parts-grid)
    var focusedPartClearSec = null;
    if (dom.songPartsGrid && dom.songPartsGrid.contains(document.activeElement)) {
      var activePartCard = document.activeElement.closest ? document.activeElement.closest('.song-part-card') : null;
      if (activePartCard && document.activeElement.getAttribute('data-part-clear') === 'true') {
        focusedPartClearSec = activePartCard.getAttribute('data-part-name');
      }
    }
    dom.songPartsGrid.innerHTML = '';
    for (var s = 0; s < SECTION_NAMES.length; s++) {
      (function (secName) {
        if (!state.sections[secName]) state.sections[secName] = createEmptySectionObj();
        var sec = state.sections[secName];
        ensureSectionBeats(sec);
        var roleInfo = Theory.getSectionRoleInfo ? Theory.getSectionRoleInfo(secName) : { roleBadge: 'Part', roleTone: 'cyan', summary: '', theoryTip: '' };
        var isCurr = state.activeSection === secName;
        var isLoopingThis = Audio.isPlaying() && activePlaybackMode === 'loop' && (activeLoopSectionName === secName || (!activeLoopSectionName && isCurr));

        var card = document.createElement('article');
        card.className = 'song-part-card' + (isCurr ? ' is-active-part' : '') + (isLoopingThis ? ' is-looping-part' : '');
        card.setAttribute('data-part-name', secName);

        var head = document.createElement('div');
        head.className = 'part-card-head';
        var titleEl = document.createElement('span');
        titleEl.className = 'part-card-title';
        titleEl.textContent = secName;
        var roleBadge = document.createElement('span');
        roleBadge.className = 'section-role-pill tone-' + (roleInfo.roleTone || 'cyan');
        roleBadge.textContent = roleInfo.roleBadge;
        setTipAttrs(roleBadge, {
          title: secName + ' • ' + roleInfo.roleBadge,
          badge: (sec.melodyNotes || []).length + ' melody notes',
          tone: roleInfo.roleTone,
          body: roleInfo.summary,
          meta: roleInfo.theoryTip
        });
        head.appendChild(titleEl);
        head.appendChild(roleBadge);
        card.appendChild(head);

        var chordsLine = document.createElement('div');
        chordsLine.className = 'part-chords-line';
        chordsLine.textContent = sec.chords.length > 0 ? sec.chords.join('  •  ') : '(Empty — click a suggestion below or Edit on Wheel)';
        card.appendChild(chordsLine);

        // Per-section Loop Selects
        var loopCtrls = document.createElement('div');
        loopCtrls.className = 'part-loop-controls';

        var gSel = document.createElement('select');
        gSel.className = 'studio-select';
        gSel.setAttribute('aria-label', secName + ' drum groove');
        GROOVE_OPTIONS.forEach(function (opt) {
          var o = document.createElement('option');
          o.value = opt.val;
          o.textContent = opt.label;
          gSel.appendChild(o);
        });
        gSel.value = sec.groove || '';
        setTipAttrs(gSel, {
          title: secName + ' Drum Groove',
          badge: 'Loop Feel',
          tone: 'cyan',
          body: 'Assign a dedicated rhythm pocket specifically to the ' + secName + ' loop without changing other sections.'
        });
        gSel.addEventListener('change', function () {
          sec.groove = gSel.value;
          saveState();
          renderAll();
        });

        var bSel = document.createElement('select');
        bSel.className = 'studio-select';
        bSel.setAttribute('aria-label', secName + ' bass feel');
        BASS_OPTIONS.forEach(function (opt) {
          var o = document.createElement('option');
          o.value = opt.val;
          o.textContent = opt.label;
          bSel.appendChild(o);
        });
        bSel.value = sec.bassFeel || '';
        setTipAttrs(bSel, {
          title: secName + ' Bass Pattern',
          badge: 'Low-End Motion',
          tone: 'emerald',
          body: 'Contrast low-end energy per song section (Root Anchor vs Octave Drive vs Walking).'
        });
        bSel.addEventListener('change', function () {
          sec.bassFeel = bSel.value;
          saveState();
          renderAll();
        });

        loopCtrls.appendChild(gSel);
        loopCtrls.appendChild(bSel);

        var pSel = document.createElement('select');
        pSel.className = 'studio-select';
        pSel.setAttribute('aria-label', secName + ' play style');
        PLAYSTYLE_OPTIONS.forEach(function (opt) {
          var o = document.createElement('option');
          o.value = opt.val;
          o.textContent = opt.label;
          pSel.appendChild(o);
        });
        pSel.value = sec.playStyle || '';
        setTipAttrs(pSel, {
          title: secName + ' Accompaniment Texture',
          badge: 'Comping Pattern',
          tone: 'gold',
          body: 'Contrast sparse arpeggios or sustained pads in Verse/Bridge with driving 8ths or full strums in Chorus.'
        });
        pSel.addEventListener('change', function () {
          pushHistory();
          sec.playStyle = pSel.value;
          saveState();
          renderAll();
        });

        var hSel = document.createElement('select');
        hSel.className = 'studio-select';
        hSel.setAttribute('aria-label', secName + ' vocal harmony');
        HARMONY_OPTIONS.forEach(function (opt) {
          var o = document.createElement('option');
          o.value = opt.val;
          o.textContent = opt.label;
          hSel.appendChild(o);
        });
        hSel.value = sec.harmonyBoost || 'auto';
        setTipAttrs(hSel, {
          title: secName + ' Harmony Lift',
          badge: 'Backing Vocals',
          tone: 'violet',
          body: 'Auto-double the Chorus melody in thirds while keeping Verses intimate!'
        });
        hSel.addEventListener('change', function () {
          pushHistory();
          sec.harmonyBoost = hSel.value;
          saveState();
          renderAll();
        });

        loopCtrls.appendChild(pSel);
        loopCtrls.appendChild(hSel);
        card.appendChild(loopCtrls);

        // Loop Action Buttons
        var acts = document.createElement('div');
        acts.className = 'part-actions-row';

        var loopBtn = document.createElement('button');
        loopBtn.type = 'button';
        loopBtn.className = 'studio-btn is-sm' + (isLoopingThis ? ' is-playing' : ' is-primary');
        loopBtn.textContent = isLoopingThis ? '■ Stop' : '▶ Loop';
        loopBtn.disabled = sec.chords.length === 0;
        loopBtn.addEventListener('click', function () {
          playSpecificSectionLoop(secName);
        });

        var nextTarget = getNextSectionCandidateInArrangement(secName);
        var intoBtn = document.createElement('button');
        intoBtn.type = 'button';
        intoBtn.className = 'studio-btn is-sm is-cyan';
        intoBtn.textContent = nextTarget ? ('▶ → ' + nextTarget) : '▶ Seam';
        intoBtn.disabled = sec.chords.length === 0 || !nextTarget;
        setTipAttrs(intoBtn, {
          title: 'Audition Transition Into ' + (nextTarget || 'Next Section'),
          badge: '2-Loop Bridge Test',
          tone: 'cyan',
          body: 'Plays this ' + secName + ' loop directly into ' + (nextTarget || 'the next part') + ' using each section\'s own drum groove & bass feel.'
        });
        intoBtn.addEventListener('click', function () {
          if (nextTarget) playSectionPairPreview(secName, nextTarget);
        });

        var editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'studio-btn is-sm';
        editBtn.textContent = 'Edit';
        editBtn.addEventListener('click', function () {
          state.activeSection = secName;
          selectedProgIndex = sec.chords.length > 0 ? 0 : -1;
          selectedChordObj = selectedProgIndex >= 0 ? Theory.parseChord(sec.chords[0]) : null;
          saveState();
          renderAll();
        });

        var repToggleBtn = document.createElement('button');
        repToggleBtn.type = 'button';
        repToggleBtn.className = 'studio-btn is-sm' + ((sec.barsRepeat || 1) > 1 ? ' is-active' : '');
        repToggleBtn.textContent = (sec.barsRepeat || 1) + '×';
        setTipAttrs(repToggleBtn, {
          title: secName + ' Arrangement Repeat Count',
          badge: (sec.barsRepeat || 1) + '× Passes',
          tone: 'gold',
          body: 'Toggle whether ' + secName + ' plays once (1×) or twice (2×) per slot in the Full Song.'
        });
        repToggleBtn.addEventListener('click', function () {
          sec.barsRepeat = (sec.barsRepeat || 1) === 1 ? 2 : 1;
          saveState();
          renderAll();
        });

        var partClearBtn = document.createElement('button');
        partClearBtn.type = 'button';
        partClearBtn.className = 'studio-btn is-sm is-danger';
        partClearBtn.setAttribute('data-part-clear', 'true');
        partClearBtn.textContent = '✕ Clear';
        partClearBtn.setAttribute('aria-label', 'Clear ' + secName + ' section');
        partClearBtn.title = 'Clear ' + secName + ' chords, melody & lyrics (Undo restores)';
        partClearBtn.disabled = !(sec.chords.length > 0 || (sec.melodyNotes && sec.melodyNotes.length > 0) || (sec.lyrics && sec.lyrics.trim()) || Boolean(sec.useCustomBeat));
        partClearBtn.addEventListener('click', function () {
          clearSectionByName(secName);
          if (dom.songPartsGrid) {
            var cardAfter = dom.songPartsGrid.querySelector('.song-part-card[data-part-name="' + secName + '"]');
            var editAfter = cardAfter ? cardAfter.querySelector('[data-part-edit="true"]') : null;
            if (editAfter) editAfter.focus({ preventScroll: true });
          }
        });
        editBtn.setAttribute('data-part-edit', 'true');

        acts.appendChild(loopBtn);
        acts.appendChild(intoBtn);
        acts.appendChild(editBtn);
        acts.appendChild(repToggleBtn);
        acts.appendChild(partClearBtn);
        card.appendChild(acts);

        // 3 Context-Aware Companion Suggestions per Section
        if (Theory.getSectionPairSuggestions) {
          var sugsRow = document.createElement('div');
          sugsRow.className = 'part-sugs-row';
          var sugs = Theory.getSectionPairSuggestions(secName, state.sections, state.tonicPc, state.modeKey);
          sugs.forEach(function (sugItem) {
            var sChip = document.createElement('button');
            sChip.type = 'button';
            sChip.className = 'part-sug-chip';
            sChip.textContent = '✦ ' + sugItem.name + ': ' + sugItem.chords.join('–');
            setTipAttrs(sChip, {
              title: secName + ' Idea: ' + sugItem.name,
              badge: sugItem.romanSummary,
              tone: roleInfo.roleTone || 'cyan',
              body: sugItem.theoryBody,
              meta: 'Auto Groove: ' + sugItem.suggestedGroove + ' • Bass: ' + sugItem.suggestedBassFeel,
              hint: 'Click to load chords, matched loop groove & complementary melody into ' + secName + '.'
            });
            sChip.addEventListener('click', function () {
              applySuggestionToSection(secName, sugItem);
            });
            sugsRow.appendChild(sChip);
          });
          card.appendChild(sugsRow);
        }

        dom.songPartsGrid.appendChild(card);
      })(SECTION_NAMES[s]);
    }
  }

  function applySongBlueprint(bpId, fillEmptyOnly) {
    if (!Theory.generateFullSongBlueprint) return;
    pushHistory();
    var keepCurr = !fillEmptyOnly && Boolean(dom.blueprintKeepActiveChk && dom.blueprintKeepActiveChk.checked);
    var res = Theory.generateFullSongBlueprint(bpId || state.songBlueprintId, state.tonicPc, state.modeKey, state.sections, keepCurr ? state.activeSection : null);
    var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
    var filledCount = 0;

    SECTION_NAMES.forEach(function (secName) {
      var genSec = res.sections[secName];
      if (!genSec) return;
      var curSec = state.sections[secName] || createEmptySectionObj();
      if (fillEmptyOnly && curSec.chords && curSec.chords.length > 0) {
        ensureSectionBeats(curSec);
        return;
      }
      if (genSec.preserved) return;
      archiveSequenceToRecent(curSec, secName);

      curSec.chords = genSec.chords.slice();
      curSec.chordBeats = genSec.chordBeats.slice();
      curSec.groove = genSec.groove || '';
      curSec.playStyle = genSec.playStyle || '';
      curSec.bassFeel = genSec.bassFeel || '';
      curSec.barsRepeat = genSec.barsRepeat || 1;
      curSec.harmonyBoost = genSec.harmonyBoost || 'auto';
      var chordObjs = curSec.chords.map(function (c) { return Theory.parseChord(c); }).filter(Boolean);
      curSec.melodyNotes = Melody.generateMelody(genSec.melodyStyle || 'hitHook', chordObjs, analysis, state.octaveShift, curSec.chordBeats);
      curSec.melodyGrid = 8;
      state.sections[secName] = curSec;
      filledCount++;
    });

    if (!fillEmptyOnly) {
      state.songBlueprintId = res.id;
      state.arrangement = res.arrangement.slice();
      if (res.instrument) state.instrument = res.instrument;
      if (res.bpmHint) {
        state.bpm = Audio.setBpm(res.bpmHint);
      }
    }

    var activeSec = getActiveSectionData();
    selectedProgIndex = activeSec.chords.length > 0 ? 0 : -1;
    selectedChordObj = selectedProgIndex >= 0 ? Theory.parseChord(activeSec.chords[0]) : null;
    if (selectedChordObj) playChordObject(selectedChordObj);
    saveState();
    renderAll();
    showToast(fillEmptyOnly
      ? ('Filled ' + filledCount + ' empty song parts with contrasting loops & melodies!')
      : ('Built full "' + res.name + '" song across all 6 parts!'));
  }

  function syncSectionHarmonyChip() {
    if (!dom.sectionHarmonyChip) return;
    var sec = getActiveSectionData();
    var secName = state.activeSection || 'Section';
    var isOn = (Melody && Melody.isSectionHarmonyEnabled)
      ? Melody.isSectionHarmonyEnabled(sec, state.harmonyVoice)
      : (sec.harmonyBoost === 'on' || (sec.harmonyBoost !== 'off' && Boolean(state.harmonyVoice)));
    var boost = (sec && sec.harmonyBoost) || 'auto';
    dom.sectionHarmonyChip.classList.toggle('is-active', isOn);
    dom.sectionHarmonyChip.setAttribute('aria-pressed', isOn ? 'true' : 'false');
    dom.sectionHarmonyChip.textContent = secName + ' Harmony: ' + (isOn ? 'ON' : 'OFF');
    var sourceDesc = boost === 'on'
      ? 'section override ON (tap to turn OFF for ' + secName + ' only)'
      : (boost === 'off'
        ? 'section override OFF (tap to turn ON for ' + secName + ' only)'
        : (isOn
          ? 'ON via song default (tap to turn OFF for ' + secName + ' only)'
          : 'OFF via song default (tap to turn ON for ' + secName + ' only)'));
    dom.sectionHarmonyChip.title = secName + ' subtle +3rd backing harmony: ' + sourceDesc;
  }

  function buildHarmonyNotesList(melodyNotes, chordObjs, chordBeats, forceEnable) {
    var enabled = typeof forceEnable === 'boolean' ? forceEnable : Boolean(state.harmonyVoice);
    if (!enabled || !melodyNotes || !melodyNotes.length) return [];
    if (Melody && Melody.buildSubtleHarmonyNotes) {
      return Melody.buildSubtleHarmonyNotes(
        melodyNotes,
        chordObjs,
        chordBeats,
        { tonicPc: state.tonicPc, modeKey: state.modeKey }
      );
    }
    return [];
  }

  function renderHookDnaBar(chordObjs) {
    if (!dom.hookDnaBar) return;
    var sec = getActiveSectionData();
    var dna = Theory.analyzeHookDna(sec.melodyNotes || [], chordObjs, state.tonicPc, state.modeKey, getChordBeatsForSection(sec));
    dom.hookDnaBar.innerHTML = '';

    var metricsWrap = document.createElement('div');
    metricsWrap.className = 'hook-dna-metrics';

    var bScore = document.createElement('span');
    bScore.className = 'hook-dna-badge is-score';
    bScore.textContent = 'Hook DNA: ' + dna.hookScore + '/100';
    setTipAttrs(bScore, {
      title: 'Hook DNA Catchiness Score (' + dna.hookScore + '/100)',
      badge: 'Topline Telemetry',
      tone: 'gold',
      body: 'Combines vocal singability range, downbeat chord grounding, AA\'BA motif symmetry, and breathing rest space.',
      hint: dna.coachTip
    });
    metricsWrap.appendChild(bScore);

    var bRange = document.createElement('span');
    bRange.className = 'hook-dna-badge';
    bRange.textContent = 'Range: ' + dna.rangeLabel;
    setTipAttrs(bRange, {
      title: 'Melodic Range: ' + dna.rangeLabel,
      badge: dna.rangeSemitones + ' Semitones',
      tone: 'cyan',
      body: 'Most chart choruses span 5–14 semitones so crowds can sing the climax without straining.',
      hint: 'Use Oct- / Oct+ or click cells to sculpt a rising Chorus peak.'
    });
    metricsWrap.appendChild(bRange);

    var bGround = document.createElement('span');
    bGround.className = 'hook-dna-badge' + (dna.chordTonePct >= 65 ? ' is-good' : '');
    bGround.textContent = 'Chord Grounding: ' + dna.chordTonePct + '%';
    setTipAttrs(bGround, {
      title: 'Strong-Beat Chord Grounding: ' + dna.chordTonePct + '%',
      badge: dna.chordTonePct >= 65 ? 'Locked In' : 'Open Tension',
      tone: dna.chordTonePct >= 65 ? 'emerald' : 'coral',
      body: 'Percentage of strong-beat melody notes landing directly on active chord tones or soothing 9ths.',
      hint: 'Click "Snap Key" above to lock more notes cleanly onto active chord tones.'
    });
    metricsWrap.appendChild(bGround);

    var bMotif = document.createElement('span');
    bMotif.className = 'hook-dna-badge';
    bMotif.textContent = dna.motifScoreLabel;
    setTipAttrs(bMotif, {
      title: 'Rhythmic Motif Symmetry: ' + dna.motifScoreLabel,
      badge: 'Hook Structure',
      tone: 'violet',
      body: 'Measures rhythmic echo between Bar 1 and Bar 3 (AA\'BA)—repetition builds instant anticipation in listeners.',
      hint: 'Click "Echo 1→3" to mirror Bar 1\'s motif onto Bar 3 harmony.'
    });
    metricsWrap.appendChild(bMotif);

    var bPeak = document.createElement('span');
    bPeak.className = 'hook-dna-badge';
    bPeak.textContent = dna.climaxLabel + ' • Space ' + dna.spacePct + '%';
    metricsWrap.appendChild(bPeak);

    dom.hookDnaBar.appendChild(metricsWrap);

    var tip = document.createElement('span');
    tip.className = 'hook-dna-tip';
    tip.textContent = 'Tip: ' + dna.coachTip;
    dom.hookDnaBar.appendChild(tip);
  }

  function recordNoteToRoll(midiVal) {
    pushHistory();
    var sec = getActiveSectionData();
    var chordObjs = getActiveChordObjects();
    var chordBeats = getChordBeatsForSection(sec);
    var layout = Theory.getChordStepLayout(chordObjs.length, chordBeats);
    var maxSteps = Math.max(8, layout.totalEighthSteps);
    var targetStep;
    if (Audio.isPlaying() && activeMelodyStep >= 0 && activeMelodyStep < maxSteps) {
      targetStep = activeMelodyStep;
      recStepCursor = (targetStep + 2) % maxSteps;
    } else if (state.melodyBarView !== 'all' && layout.items && layout.items.length > 0) {
      var bvIdx = Math.max(0, Math.min(layout.items.length - 1, Number(state.melodyBarView) || 0));
      var bvStart = layout.items[bvIdx].startEighth;
      var bvSpan = Math.max(2, layout.items[bvIdx].eighthSteps || 8);
      if (recStepCursor < bvStart || recStepCursor >= bvStart + bvSpan) {
        recStepCursor = bvStart;
      }
      targetStep = recStepCursor;
      recStepCursor = bvStart + ((recStepCursor - bvStart + 2) % bvSpan);
    } else {
      targetStep = recStepCursor % maxSteps;
      recStepCursor = (targetStep + 2) % maxSteps;
    }
    var recList = (sec.melodyNotes || []).filter(function (n) { return n.step !== targetStep; });
    recList.push({ step: targetStep, midi: midiVal, len: 2, vel: 0.88 });
    sec.melodyNotes = enforceMonophonicSpans(recList, maxSteps);
    sec.melodyGrid = 8;
    saveState();
    renderMelodyStudio();
    if (dom.zenMelodyBar && mobileView === 'zen') renderZenMelodyBar();
    if (state.activeIntelTab === 'lyrics') renderLyricsAndArrangementPanel();
  }

  function renderMelodyBarTabs(layout, chordObjs, sec) {
    if (!dom.melodyBarTabs) return;
    var items = (layout && layout.items) ? layout.items : [];
    var notes = (sec && sec.melodyNotes) ? sec.melodyNotes : [];
    if (state.melodyBarView !== 'all') {
      var parsedBar = Number(state.melodyBarView);
      if (!Number.isFinite(parsedBar) || parsedBar < 0 || parsedBar >= items.length) {
        state.melodyBarView = items.length > 0 ? String(Math.max(0, items.length - 1)) : 'all';
      } else {
        state.melodyBarView = String(Math.round(parsedBar));
      }
    }

    var focusedBarView = null;
    if (dom.melodyBarTabs.contains(document.activeElement)) {
      focusedBarView = document.activeElement.getAttribute('data-bar-view');
    }
    dom.melodyBarTabs.innerHTML = '';

    function makeBarTab(viewVal, labelTxt, countVal, tipTitle) {
      var isAct = String(state.melodyBarView) === String(viewVal);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'melody-bar-tab-' + String(viewVal);
      btn.className = 'melody-bar-tab' + (isAct ? ' is-active' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-controls', 'melody-roll');
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
      btn.setAttribute('data-bar-view', String(viewVal));
      btn.setAttribute('aria-label', labelTxt + ' (' + countVal + (countVal === 1 ? ' note)' : ' notes)'));
      btn.tabIndex = isAct ? 0 : -1;
      if (isAct && dom.melodyRoll) {
        dom.melodyRoll.setAttribute('aria-labelledby', btn.id);
      }
      btn.title = tipTitle;
      btn.textContent = labelTxt + ' ';
      var cnt = document.createElement('span');
      cnt.className = 'sec-count';
      cnt.setAttribute('aria-hidden', 'true');
      cnt.textContent = String(countVal);
      btn.appendChild(cnt);
      btn.addEventListener('click', function () {
        state.melodyBarView = String(viewVal);
        if (viewVal !== 'all' && items && items[Number(viewVal)]) {
          recStepCursor = items[Number(viewVal)].startEighth;
        }
        saveState();
        renderMelodyStudio();
      });
      dom.melodyBarTabs.appendChild(btn);
    }

    makeBarTab('all', 'All Bars', notes.length, 'Show entire Piano Roll across all bars');
    for (var b = 0; b < items.length; b++) {
      var item = items[b];
      var bStart = item.startEighth;
      var bEnd = bStart + item.eighthSteps;
      var bCount = notes.filter(function (n) { return n.step >= bStart && n.step < bEnd; }).length;
      var chSym = chordObjs[b] ? chordObjs[b].symbol : '';
      var lbl = chSym ? ('Bar ' + (b + 1) + ': ' + chSym) : ('Bar ' + (b + 1));
      makeBarTab(String(b), lbl, bCount, 'Zoom Piano Roll to Bar ' + (b + 1) + (chSym ? (' (' + chSym + ')') : ''));
    }

    bindTablistArrowNav(dom.melodyBarTabs);
    if (focusedBarView !== null) {
      var refocused = dom.melodyBarTabs.querySelector('[data-bar-view="' + focusedBarView + '"]') || dom.melodyBarTabs.querySelector('.melody-bar-tab.is-active');
      if (refocused) refocused.focus({ preventScroll: true });
    }

    if (dom.clearMelodyBarBtn) {
      var showBarClear = false;
      if (state.melodyBarView !== 'all' && items.length > 0) {
        var bSel = Math.max(0, Math.min(items.length - 1, Number(state.melodyBarView) || 0));
        var bs = items[bSel].startEighth;
        var be = bs + items[bSel].eighthSteps;
        var hasBarNotes = notes.some(function (n) {
          var endS = n.step + Math.max(1, n.len || 1);
          return endS > bs && n.step < be;
        });
        if (hasBarNotes) {
          showBarClear = true;
          dom.clearMelodyBarBtn.textContent = '✕ Clear Bar ' + (bSel + 1);
        }
      }
      if (!showBarClear) {
        preserveFocusBeforeDisable(dom.clearMelodyBarBtn, function () {
          return dom.melodyBarTabs ? dom.melodyBarTabs.querySelector('.melody-bar-tab.is-active') : dom.sparkMelodyBtn;
        });
      }
      dom.clearMelodyBarBtn.classList.toggle('is-hidden', !showBarClear);
    }
  }

  function renderMelodyStudio() {
    var isMobileMelodyView = Boolean(global.innerWidth && global.innerWidth <= 860 && mobileView === 'melody');
    var collapsed = Boolean(state.melodyCollapsed) && !isMobileMelodyView;
    dom.melodyBody.classList.toggle('is-collapsed', collapsed);
    if (dom.melodyBody && dom.melodyBody.parentElement) {
      dom.melodyBody.parentElement.classList.toggle('is-melody-collapsed', collapsed);
    }
    dom.melodyToggleBtn.textContent = collapsed ? '▸ Melody Studio' : '▾ Melody Studio';
    dom.melodyToggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');

    var octMap = { '-1': 'C3–E4', '0': 'C4–E5', '1': 'C5–E6' };
    dom.octaveReadout.textContent = octMap[String(state.octaveShift)] || 'C4–E5';
    syncSectionHarmonyChip();
    syncClearButtonStates();

    if (collapsed) return;

    var sec = getActiveSectionData();
    ensureSectionBeats(sec);
    Melody.normalizeSectionMelody(sec);
    var chordObjs = getActiveChordObjects();
    var chordBeats = getChordBeatsForSection(sec);
    var layout = Theory.getChordStepLayout(chordObjs.length, chordBeats);
    var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);

    renderHookDnaBar(chordObjs);
    renderMelodyBarTabs(layout, chordObjs, sec);

    var activeMelodyMidis = [];
    if (activeMelodyStep >= 0 && sec.melodyNotes) {
      for (var m = 0; m < sec.melodyNotes.length; m++) {
        var nt = sec.melodyNotes[m];
        if (activeMelodyStep >= nt.step && activeMelodyStep < nt.step + (nt.len || 1)) {
          activeMelodyMidis.push(nt.midi);
        }
      }
    }

    var paintHistoryPushed = false;
    Melody.renderPianoRoll(dom.melodyRoll, {
      chords: chordObjs,
      chordBeats: chordBeats,
      melodyNotes: sec.melodyNotes || [],
      octaveShift: state.octaveShift,
      barFilter: state.melodyBarView || 'all',
      keyInfo: analysis,
      activeMelodyStep: activeMelodyStep
    }, {
      onToggleNote: function (midi, step, removeOnly, len) {
        pushHistory();
        var list = sec.melodyNotes || [];
        var idx = -1;
        for (var i = 0; i < list.length; i++) {
          if (list[i].midi === midi && list[i].step === step) {
            idx = i;
            break;
          }
        }
        if (idx !== -1) {
          list.splice(idx, 1);
        } else if (!removeOnly) {
          // Enforce clean monophonic topline per step so single taps replace instead of stacking dissonant clusters
          list = list.filter(function (n) { return n.step !== step; });
          list.push({ step: step, midi: midi, len: len || 1, vel: 0.85 });
          list = enforceMonophonicSpans(list, Math.max(8, layout.totalEighthSteps));
        }
        sec.melodyNotes = list;
        sec.melodyGrid = 8;
        saveState();
        renderMelodyStudio();
      },
      onPaintNote: function (midi, step) {
        if (!paintHistoryPushed) {
          pushHistory();
          paintHistoryPushed = true;
        }
        var list = sec.melodyNotes || [];
        for (var i = 0; i < list.length; i++) {
          if (list[i].midi === midi && list[i].step === step) return false;
        }
        for (var r = list.length - 1; r >= 0; r--) {
          if (list[r].step === step && list[r].midi !== midi) {
            list.splice(r, 1);
          }
        }
        if (dom.melodyRoll) {
          var siblings = dom.melodyRoll.querySelectorAll('.roll-cell[data-step="' + step + '"].has-note');
          for (var sb = 0; sb < siblings.length; sb++) {
            if (Number(siblings[sb].getAttribute('data-midi')) !== midi) {
              siblings[sb].classList.remove('has-note', 'is-note-head', 'is-note-tail');
              siblings[sb].setAttribute('aria-pressed', 'false');
              var oldTag = siblings[sb].querySelector('.roll-note-tag');
              if (oldTag) oldTag.remove();
            }
          }
        }
        list.push({ step: step, midi: midi, len: 1, vel: 0.86 });
        sec.melodyNotes = enforceMonophonicSpans(list, Math.max(8, layout.totalEighthSteps));
        sec.melodyGrid = 8;
        saveState();
        renderHookDnaBar(chordObjs);
        return true;
      },
      onFinishPaint: function () {
        paintHistoryPushed = false;
        renderMelodyStudio();
        if (state.activeIntelTab === 'lyrics') renderLyricsAndArrangementPanel();
      },
      onExtendNote: function (noteObj) {
        pushHistory();
        var maxSteps = Math.max(8, layout.totalEighthSteps);
        var nextNoteStep = maxSteps;
        var list = sec.melodyNotes || [];
        for (var ni = 0; ni < list.length; ni++) {
          if (list[ni].step > noteObj.step && list[ni].step < nextNoteStep) {
            nextNoteStep = list[ni].step;
          }
        }
        var maxSpanForNote = Math.max(1, nextNoteStep - noteObj.step);
        var cycle = { 1: 2, 2: 3, 3: 4, 4: 6, 6: 1 };
        var nxtLen = cycle[noteObj.len] || ((noteObj.len % 4) + 1);
        noteObj.len = (noteObj.step + nxtLen <= maxSteps && nxtLen <= maxSpanForNote) ? nxtLen : 1;
        saveState();
        renderMelodyStudio();
      }
    });

    Melody.renderPlayablePiano(dom.playablePiano, {
      octaveShift: state.octaveShift,
      compactOctave: Boolean(state.pianoCompact),
      keyInfo: analysis,
      activeChordObj: selectedChordObj,
      activeMelodyMidis: activeMelodyMidis,
      liveMicMidi: liveMicMidi
    }, function (midiVal) {
      Audio.playMelodyNote(midiVal, 0.5);
      if (state.melodyRec) {
        recordNoteToRoll(midiVal);
      }
    });
  }

  function renderAll() {
    if (currentTooltipEl && !currentTooltipEl.isConnected) {
      hideTheoryTooltip();
    }
    syncHeaderControls();

    var chordObjs = getActiveChordObjects();
    var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
    var matchRes = Songs.matchSongs(chordObjs, state.filters, analysis);
    var smartNext = Theory.getSmartNextChords(chordObjs, matchRes.nextChordSuggestions, analysis.tonicPc, analysis.modeKey);

    if (wheelController) {
      wheelController.update({
        wheelAnalysis: analysis,
        progressionChords: chordObjs,
        activeChordObj: selectedChordObj,
        playingChordIdx: playingChordIdx,
        nextSuggestions: smartNext,
        extMode: state.extMode
      });
    }

    if (mobileView === 'zen') {
      studioPanelsDirty = true;
      zenStageDirty = false;
      renderZenStage(matchRes, smartNext, chordObjs, analysis);
    } else {
      zenStageDirty = true;
      studioPanelsDirty = false;
      renderSectionTabs();
      renderProgressionStrip();
      renderSectionFlowBar();
      renderHitCoachBar();
      renderIntelTabs();
      renderSongsPanel(matchRes, smartNext);
      renderSongBuilderPanel();
      renderVoicingsPanel();
      renderLyricsAndArrangementPanel();
      renderMelodyStudio();
      renderBeatStudioPanel();
    }
  }

  function updateArrangementPlayhead() {
    if (dom.arrangementChain) {
      var chips = dom.arrangementChain.querySelectorAll('.arr-chip');
      for (var i = 0; i < chips.length; i++) {
        var idx = Number(chips[i].getAttribute('data-arr-idx'));
        chips[i].classList.toggle('is-playing', activePlaybackMode === 'arrangement' && idx === activeArrIdx);
      }
    }
    if (dom.builderArrangementBar) {
      var bChips = dom.builderArrangementBar.querySelectorAll('[data-arr-idx]');
      for (var j = 0; j < bChips.length; j++) {
        var bIdx = Number(bChips[j].getAttribute('data-arr-idx'));
        var isMatch = activePlaybackMode === 'arrangement' && bIdx === activeArrIdx;
        bChips[j].classList.toggle('is-playing', isMatch);
        var mainBtn = bChips[j].querySelector('.arr-slot-main');
        if (mainBtn) mainBtn.classList.toggle('is-playing', isMatch);
      }
    }
  }

  function buildCompositePlaybackPlan(sectionEntryList) {
    var arrChords = [];
    var arrBeats = [];
    var arrMelody = [];
    var arrHarmony = [];
    var arrSlotStyles = [];
    var chordToArrIdx = [];
    var stepOffset = 0;

    var passes = [];
    for (var i = 0; i < sectionEntryList.length; i++) {
      var sName = sectionEntryList[i].name;
      var arrSlotIdx = typeof sectionEntryList[i].arrIdx === 'number' ? sectionEntryList[i].arrIdx : i;
      var sec = state.sections[sName];
      if (!sec || !sec.chords || sec.chords.length === 0) continue;
      ensureSectionBeats(sec);
      var parsed = sec.chords.map(function (c) { return Theory.parseChord(c); }).filter(Boolean);
      if (parsed.length === 0) continue;
      var secBeats = getChordBeatsForSection(sec).slice(0, parsed.length);
      var repeats = Math.max(1, Math.min(4, sectionEntryList[i].repeats || 1));
      for (var rep = 0; rep < repeats; rep++) {
        passes.push({ sName: sName, arrSlotIdx: arrSlotIdx, sec: sec, parsed: parsed, secBeats: secBeats });
      }
    }

    for (var p = 0; p < passes.length; p++) {
      var curPass = passes[p];
      var nextPass = p + 1 < passes.length ? passes[p + 1] : null;
      var nextGroove = nextPass ? (nextPass.sec.groove || state.groove) : 'chordsOnly';
      var allowFill = Boolean(nextPass && curPass.sName !== 'Outro' && nextGroove !== 'chordsOnly' && nextGroove !== 'off');
      var secLayout = Theory.getChordStepLayout(curPass.parsed.length, curPass.secBeats);

      arrChords = arrChords.concat(curPass.parsed);
      arrBeats = arrBeats.concat(curPass.secBeats);
      for (var ci = 0; ci < curPass.parsed.length; ci++) {
        chordToArrIdx.push(curPass.arrSlotIdx);
        var effGrv = curPass.sec.groove || state.groove;
        var effPat = (curPass.sec.useCustomBeat && curPass.sec.beatPattern)
          ? curPass.sec.beatPattern
          : (effGrv === 'custom' ? state.beatPattern : '');
        arrSlotStyles.push({
          instrument: curPass.sec.instrument || state.instrument,
          playStyle: curPass.sec.playStyle || state.playStyle,
          bassFeel: curPass.sec.bassFeel || state.bassFeel,
          groove: effGrv,
          drumKit: curPass.sec.drumKit || state.drumKit || 'studio',
          swing: typeof curPass.sec.swing === 'number' ? curPass.sec.swing : (typeof state.swing === 'number' ? state.swing : 0),
          fillFrequency: state.fillFrequency || 'transitions',
          beatPattern: effPat,
          pedalMidi: 36 + Theory.mod12(state.tonicPc),
          fillAtEnd: allowFill && ci === curPass.parsed.length - 1
        });
      }

      var notes = curPass.sec.melodyNotes || [];
      var maxSteps = secLayout.totalEighthSteps;
      var validNotes = [];
      for (var n = 0; n < notes.length; n++) {
        if (notes[n].step < maxSteps) {
          validNotes.push(notes[n]);
          arrMelody.push({
            step: stepOffset + notes[n].step,
            midi: notes[n].midi,
            len: notes[n].len,
            vel: notes[n].vel
          });
        }
      }
      var useH = (Melody && Melody.isSectionHarmonyEnabled)
        ? Melody.isSectionHarmonyEnabled(curPass.sec, state.harmonyVoice)
        : (curPass.sec.harmonyBoost === 'on' ? true : (curPass.sec.harmonyBoost === 'off' ? false : Boolean(state.harmonyVoice)));
      if (useH && validNotes.length > 0) {
        var passHarm = buildHarmonyNotesList(validNotes, curPass.parsed, curPass.secBeats, true);
        for (var hn = 0; hn < passHarm.length; hn++) {
          arrHarmony.push({
            step: stepOffset + passHarm[hn].step,
            midi: passHarm[hn].midi,
            len: passHarm[hn].len,
            vel: passHarm[hn].vel
          });
        }
      }
      stepOffset += maxSteps;
    }

    return {
      parsedChords: arrChords,
      chordBeats: arrBeats,
      melodyNotes: arrMelody,
      harmonyNotes: arrHarmony,
      slotStyles: arrSlotStyles,
      chordToArrIdx: chordToArrIdx
    };
  }

  function playSpecificSectionLoop(targetSectionName) {
    if (Audio.isPlaying() && activePlaybackMode === 'loop' && activeLoopSectionName === targetSectionName) {
      Audio.stopLoop();
      return;
    }
    state.activeSection = targetSectionName;
    activeLoopSectionName = targetSectionName;
    toggleLoopPlayback('loop', true);
  }

  function playSectionPairPreview(fromName, toName) {
    var fromSec = state.sections[fromName];
    var toSec = state.sections[toName];
    if (!fromSec || !fromSec.chords.length || !toSec || !toSec.chords.length) {
      showToast('Need chords in both ' + fromName + ' and ' + toName + ' to audition this seam.');
      return;
    }
    var planData = buildCompositePlaybackPlan([
      { name: fromName, arrIdx: 0, repeats: 1 },
      { name: toName, arrIdx: 1, repeats: 1 }
    ]);
    var arrVoicings = computeSectionVoicings(planData.parsedChords).map(function (v) { return v.all; });
    var arrHarmony = planData.harmonyNotes || [];
    activePlaybackMode = 'preview';
    activeLoopSectionName = null;
    Audio.playLoop(
      function () {
        return {
          chords: arrVoicings,
          chordBeats: planData.chordBeats,
          melodyNotes: planData.melodyNotes,
          harmonyNotes: arrHarmony,
          slotStyles: planData.slotStyles
        };
      },
      null,
      function () {
        activePlaybackMode = null;
        syncTransportButtons();
        renderSectionTabs();
        renderSongBuilderPanel();
      },
      state.bpm
    );
    syncTransportButtons();
    showToast('Auditioning ' + fromName + ' → ' + toName + ' transition seam');
  }

  function togglePrimaryTransport() {
    if (Audio.isPlaying()) {
      Audio.stopLoop();
      return;
    }
    var curSec = getActiveSectionData();
    if (curSec && curSec.chords && curSec.chords.length > 0) {
      toggleLoopPlayback('loop');
      return;
    }
    var hasAny = SECTION_NAMES.some(function (sn) {
      return state.sections[sn] && state.sections[sn].chords && state.sections[sn].chords.length > 0;
    });
    toggleLoopPlayback(hasAny ? 'arrangement' : 'loop');
  }

  function toggleDrumsOnlyPlayback() {
    if (Audio.isPlaying() && activePlaybackMode === 'drums') {
      Audio.stopLoop();
      return;
    }
    activePlaybackMode = 'drums';
    activeLoopSectionName = null;
    Audio.playLoop(
      function () {
        var curSec = getActiveSectionData();
        var grv = (curSec && curSec.groove)
          ? curSec.groove
          : ((state.groove === 'off' || state.groove === 'chordsOnly') ? 'pop' : state.groove);
        var pat = (curSec && curSec.useCustomBeat && curSec.beatPattern)
          ? curSec.beatPattern
          : (grv === 'custom' ? (state.beatPattern || '') : '');
        return {
          drumsOnly: true,
          chords: [[]],
          chordBeats: [4],
          melodyNotes: [],
          harmonyNotes: [],
          slotStyles: [{
            groove: grv,
            drumKit: (curSec && curSec.drumKit) || state.drumKit || 'studio',
            swing: (curSec && typeof curSec.swing === 'number') ? curSec.swing : (typeof state.swing === 'number' ? state.swing : 0),
            fillFrequency: state.fillFrequency || 'transitions',
            beatPattern: pat,
            pedalMidi: 36 + Theory.mod12(state.tonicPc),
            fillAtEnd: false
          }]
        };
      },
      function (globalStep) {
        updateBeatPlayhead(globalStep % 16);
      },
      function () {
        activePlaybackMode = null;
        updateBeatPlayhead(-1);
        syncTransportButtons();
        renderBeatStudioPanel();
      },
      state.bpm
    );
    syncTransportButtons();
    renderBeatStudioPanel(0);
  }

  function toggleLoopPlayback(mode, forceStartTarget) {
    if (!forceStartTarget && Audio.isPlaying() && (activePlaybackMode === mode || (mode === 'loop' && activePlaybackMode === 'drums'))) {
      Audio.stopLoop();
      return;
    }

    var allStemsSilent = Boolean(state.muteChords && state.muteBass && state.muteMelody && (state.muteDrums || state.groove === 'off' || state.groove === 'chordsOnly'));
    if (allStemsSilent) {
      state.muteChords = false;
      state.muteBass = false;
      syncHeaderControls();
      saveState();
      showToast('Auto-unmuted Chords & Bass so loop plays!');
    } else if (state.muteChords) {
      showToast('Playing loop (Chords stem muted — click 🔇 Chords Muted to unmute)');
    }

    if (mode === 'arrangement') {
      activeLoopSectionName = null;
      cachedArrPlanRev = -1;
      function getLiveArrangementPlan() {
        if (cachedArrPlanObj && cachedArrPlanRev === stateRevision) {
          return cachedArrPlanObj;
        }
        var entries = (state.arrangement || []).map(function (nm, idx) {
          var sec = state.sections[nm];
          return { name: nm, arrIdx: idx, repeats: sec ? (sec.barsRepeat || 1) : 1 };
        });
        var planData = buildCompositePlaybackPlan(entries);
        var arrVoicings = computeSectionVoicings(planData.parsedChords).map(function (v) { return v.all; });
        cachedArrPlanObj = {
          planData: planData,
          audioPlan: {
            chords: arrVoicings,
            chordBeats: planData.chordBeats,
            melodyNotes: planData.melodyNotes,
            harmonyNotes: planData.harmonyNotes || [],
            slotStyles: planData.slotStyles
          }
        };
        cachedArrPlanRev = stateRevision;
        return cachedArrPlanObj;
      }

      var initialArr = getLiveArrangementPlan();
      if (initialArr.planData.parsedChords.length === 0) {
        showToast('Add chords to at least one section to play the arrangement.');
        return;
      }

      activePlaybackMode = 'arrangement';
      activeArrIdx = initialArr.planData.chordToArrIdx.length > 0 ? initialArr.planData.chordToArrIdx[0] : -1;
      Audio.playLoop(
        function () {
          var curArr = getLiveArrangementPlan();
          return curArr.audioPlan;
        },
        function (globalStep, chordIdx, offsetInChord) {
          updateBeatPlayhead(globalStep % 16);
          var curPlanData = cachedArrPlanObj ? cachedArrPlanObj.planData : initialArr.planData;
          if (offsetInChord === 0 && chordIdx < curPlanData.chordToArrIdx.length && curPlanData.chordToArrIdx[chordIdx] !== activeArrIdx) {
            activeArrIdx = curPlanData.chordToArrIdx[chordIdx];
            updateArrangementPlayhead();
          }
        },
        function () {
          activePlaybackMode = null;
          activeArrIdx = -1;
          playingChordIdx = -1;
          activeMelodyStep = -1;
          updateBeatPlayhead(-1);
          updateZenPlayhead(-1, []);
          renderAll();
        },
        state.bpm
      );
      renderSectionTabs();
      updateArrangementPlayhead();
      return;
    }

    // Active section loop
    var secData = getActiveSectionData();
    if (!secData.chords || secData.chords.length === 0) {
      var anyPopulated = SECTION_NAMES.some(function (sn) {
        return state.sections[sn] && state.sections[sn].chords && state.sections[sn].chords.length > 0;
      });
      if (anyPopulated) {
        showToast('Active section empty — playing populated song arrangement');
        toggleLoopPlayback('arrangement', true);
        return;
      }
      activeLoopSectionName = null;
      showToast('Press chords on the Circle of Fifths first to play a loop!');
      return;
    }

    activePlaybackMode = 'loop';
    var pinnedLoopSectionName = state.activeSection;
    activeLoopSectionName = pinnedLoopSectionName;
    cachedLoopPlanRev = -1;
    function getLiveSectionLoopPlan() {
      var loopSecName = activeLoopSectionName || pinnedLoopSectionName || state.activeSection;
      if (cachedLoopPlanObj && cachedLoopPlanRev === stateRevision && cachedLoopPlanSec === loopSecName) {
        return cachedLoopPlanObj;
      }
      var curSec = state.sections[loopSecName] || getActiveSectionData();
      ensureSectionBeats(curSec);
      var chords = (curSec.chords || []).map(function (sym) { return Theory.parseChord(sym); }).filter(Boolean);
      var voicings = computeSectionVoicings(chords).map(function (v) { return v.all; });
      var curNotes = curSec.melodyNotes || [];
      var curBeats = getChordBeatsForSection(curSec);
      var useHarmony = (Melody && Melody.isSectionHarmonyEnabled)
        ? Melody.isSectionHarmonyEnabled(curSec, state.harmonyVoice)
        : (curSec.harmonyBoost === 'on' ? true : (curSec.harmonyBoost === 'off' ? false : state.harmonyVoice));
      var effGrv = curSec.groove || state.groove;
      var effPat = (curSec.useCustomBeat && curSec.beatPattern)
        ? curSec.beatPattern
        : (effGrv === 'custom' ? state.beatPattern : '');
      var slotStyles = chords.map(function () {
        return {
          instrument: curSec.instrument || state.instrument,
          playStyle: curSec.playStyle || state.playStyle,
          bassFeel: curSec.bassFeel || state.bassFeel,
          groove: effGrv,
          drumKit: curSec.drumKit || state.drumKit || 'studio',
          swing: typeof curSec.swing === 'number' ? curSec.swing : (typeof state.swing === 'number' ? state.swing : 0),
          fillFrequency: state.fillFrequency || 'transitions',
          beatPattern: effPat,
          pedalMidi: 36 + Theory.mod12(state.tonicPc),
          fillAtEnd: false
        };
      });
      var hList = useHarmony ? buildHarmonyNotesList(curNotes, chords, curBeats, true) : [];
      cachedLoopPlanObj = {
        chords: voicings,
        chordBeats: curBeats,
        melodyNotes: curNotes,
        harmonyNotes: hList,
        slotStyles: slotStyles
      };
      cachedLoopPlanRev = stateRevision;
      cachedLoopPlanSec = loopSecName;
      return cachedLoopPlanObj;
    }

    Audio.playLoop(
      getLiveSectionLoopPlan,
      function (globalStep, chordIdx, offsetInChord, melStep) {
        var isViewingLoopedSection = !activeLoopSectionName || state.activeSection === activeLoopSectionName;
        if (mobileView !== 'zen') {
          updateBeatPlayhead(globalStep % 16);
        }
        if ((globalStep % 2 === 0 || typeof melStep === 'number') && isViewingLoopedSection) {
          activeMelodyStep = typeof melStep === 'number'
            ? melStep
            : (chordIdx * 8 + Math.floor(offsetInChord / 2));
          var activeMelList = getActiveSectionData().melodyNotes;
          if (mobileView === 'zen') {
            updateZenPlayhead(activeMelodyStep, activeMelList);
          } else {
            Melody.updatePlayhead(dom.melodyRoll, dom.playablePiano, activeMelodyStep, activeMelList);
          }
        }
        if (offsetInChord === 0 && isViewingLoopedSection) {
          playingChordIdx = chordIdx;
          var chordObjs = getActiveChordObjects();
          if (chordObjs[chordIdx]) {
            selectedChordObj = chordObjs[chordIdx];
          }
          var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
          var mRes = Songs.matchSongs(chordObjs, state.filters, analysis);
          var smartNext = Theory.getSmartNextChords(chordObjs, mRes.nextChordSuggestions, analysis.tonicPc, analysis.modeKey);
          if (mobileView === 'zen') {
            if (zenWheelController) {
              zenWheelController.update({
                wheelAnalysis: analysis,
                progressionChords: chordObjs,
                activeChordObj: selectedChordObj,
                playingChordIdx: playingChordIdx,
                nextSuggestions: smartNext,
                extMode: state.extMode,
                zoomToKey: state.zenWheelZoomed !== false
              });
            }
            if (dom.zenProgStrip) {
              var zPills = dom.zenProgStrip.querySelectorAll('.zen-prog-pill');
              for (var zp = 0; zp < zPills.length; zp++) {
                zPills[zp].classList.toggle('is-playing', zp === playingChordIdx);
              }
            }
            renderZenPiano(analysis, chordObjs);
          } else {
            if (wheelController) {
              wheelController.update({
                wheelAnalysis: analysis,
                progressionChords: chordObjs,
                activeChordObj: selectedChordObj,
                playingChordIdx: playingChordIdx,
                nextSuggestions: smartNext,
                extMode: state.extMode
              });
            }
            updateProgressionPlayhead(playingChordIdx);
            var voicingsVisible = state.activeIntelTab === 'voicings' && (!global.innerWidth || global.innerWidth > 860 || mobileView === 'tools');
            if (voicingsVisible && !isPointerActiveInVoicings) renderVoicingsPanel();
            if (state.activeIntelTab === 'lyrics') renderLyricsAndArrangementPanel();
          }
        }
      },
      function () {
        activePlaybackMode = null;
        activeLoopSectionName = null;
        activeArrIdx = -1;
        playingChordIdx = -1;
        activeMelodyStep = -1;
        updateBeatPlayhead(-1);
        updateZenPlayhead(-1, []);
        updateProgressionPlayhead(-1);
        renderAll();
      },
      state.bpm
    );
    renderSectionTabs();
    renderSongBuilderPanel();
  }

  function buildExportPayload() {
    var populated = [];
    for (var i = 0; i < state.arrangement.length; i++) {
      var sName = state.arrangement[i];
      var sec = state.sections[sName];
      if (sec && sec.chords && sec.chords.length > 0) {
        ensureSectionBeats(sec);
        var rep = Math.max(1, Math.min(4, sec.barsRepeat || 1));
        for (var r = 0; r < rep; r++) {
          populated.push({
            name: rep > 1 ? (sName + ' (' + (r + 1) + '/' + rep + ')') : sName,
            rawName: sName,
            chords: sec.chords,
            chordBeats: sec.chordBeats,
            melodyNotes: sec.melodyNotes,
            lyrics: r === 0 ? sec.lyrics : '',
            instrument: sec.instrument || '',
            groove: sec.groove || '',
            playStyle: sec.playStyle || '',
            bassFeel: sec.bassFeel || '',
            drumKit: sec.drumKit || '',
            swing: typeof sec.swing === 'number' ? sec.swing : null,
            useCustomBeat: Boolean(sec.useCustomBeat),
            beatPattern: sec.beatPattern || '',
            harmonyBoost: sec.harmonyBoost || 'auto'
          });
        }
      }
    }
    for (var pi = 0; pi < populated.length; pi++) {
      var nxtPop = pi + 1 < populated.length ? populated[pi + 1] : null;
      var nxtGrv = nxtPop ? (nxtPop.groove || state.groove) : 'chordsOnly';
      var allowEndFill = state.fillFrequency !== 'off' && nxtPop && populated[pi].rawName !== 'Outro' && nxtGrv !== 'chordsOnly' && nxtGrv !== 'off';
      populated[pi].fillAtEnd = Boolean(allowEndFill);
    }
    var activeSec = getActiveSectionData();
    var activeCopy = {
      name: state.activeSection,
      chords: activeSec.chords,
      chordBeats: activeSec.chordBeats,
      melodyNotes: activeSec.melodyNotes,
      lyrics: activeSec.lyrics,
      instrument: activeSec.instrument || '',
      groove: activeSec.groove || '',
      playStyle: activeSec.playStyle || '',
      bassFeel: activeSec.bassFeel || '',
      drumKit: activeSec.drumKit || '',
      swing: typeof activeSec.swing === 'number' ? activeSec.swing : null,
      useCustomBeat: Boolean(activeSec.useCustomBeat),
      beatPattern: activeSec.beatPattern || '',
      harmonyBoost: activeSec.harmonyBoost || 'auto',
      fillAtEnd: false
    };
    return {
      title: state.title,
      tonicPc: state.tonicPc,
      modeKey: state.modeKey,
      bpm: state.bpm,
      instrument: state.instrument,
      playStyle: state.playStyle,
      bassFeel: state.bassFeel || 'root',
      groove: state.groove,
      drumKit: state.drumKit || 'studio',
      swing: typeof state.swing === 'number' ? state.swing : 0,
      fillFrequency: state.fillFrequency || 'transitions',
      beatPattern: state.beatPattern || '',
      pedalMidi: 36 + Theory.mod12(state.tonicPc),
      leadTimbre: state.leadTimbre || 'vocalLead',
      activeCapo: state.activeCapo || 0,
      lyricBarsPerLine: state.lyricBarsPerLine || 1,
      muteChords: Boolean(state.muteChords),
      muteBass: Boolean(state.muteBass),
      muteMelody: Boolean(state.muteMelody),
      muteDrums: Boolean(state.muteDrums),
      volume: typeof state.volume === 'number' ? state.volume : 0.85,
      reverbMix: state.reverbMix,
      smartVoiceLeading: state.smartVoiceLeading,
      harmonyVoice: state.harmonyVoice,
      sections: state.sections,
      sectionOrder: SECTION_NAMES,
      activeSectionName: state.activeSection,
      activeSectionData: activeCopy,
      timelineSections: populated.length > 0 ? populated : [activeCopy]
    };
  }

  var ZEN_GROOVE_CYCLE = [
    { id: 'pop', label: '🥁 Pop' },
    { id: 'lofi', label: '🥁 Lo-Fi' },
    { id: 'bossa', label: '🥁 Bossa' },
    { id: 'fourFloor', label: '🥁 4-Flr' },
    { id: 'acoustic', label: '🥁 Strum' },
    { id: 'chordsOnly', label: '🥁 Calm' }
  ];

  var ZEN_SOUND_CYCLE = [
    { id: 'feltPiano', label: '🎹 Felt' },
    { id: 'grandPiano', label: '🎹 Grand' },
    { id: 'rhodes', label: '🎹 Rhodes' },
    { id: 'vibraphone', label: '🎶 Vibes' },
    { id: 'guitar12String', label: '🎸 12-Str' },
    { id: 'chorusGuitar', label: '🎸 Chorus' },
    { id: 'concertHarp', label: '🎻 Harp' },
    { id: 'chamberChoir', label: '🎤 Choir' },
    { id: 'synthPad', label: '✨ Pad' },
    { id: 'synthPluck', label: '⚡ Pluck' }
  ];

  var zenSparkSeed = 0;

  function toggleZenWheelZoom() {
    state.zenWheelZoomed = state.zenWheelZoomed === false;
    saveState();
    renderZenStage();
    showToast(state.zenWheelZoomed ? '🔍 Zoomed in on ' + Theory.getNoteName(state.tonicPc, Theory.shouldPreferFlats(state.tonicPc, state.modeKey)) : '🔍 Showing full Circle of Fifths');
  }

  function previewZenWedgeAudio(ring, index) {
    if (Audio && Audio.ensureContext) Audio.ensureContext();
    var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
    var wedge = null;
    for (var i = 0; i < analysis.wedges.length; i++) {
      if (analysis.wedges[i].ring === ring && analysis.wedges[i].index === index) {
        wedge = analysis.wedges[i];
        break;
      }
    }
    if (!wedge) return;
    var chordObj = Theory.applyExtension(wedge.rootPc, wedge.baseQuality, state.extMode, analysis);
    if (!chordObj) return;
    playChordObject(chordObj);
  }

  function handleZenWedgeActivate(ring, index, opts) {
    opts = opts || {};
    if (Audio && Audio.ensureContext) Audio.ensureContext();
    var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
    var wedge = null;
    for (var i = 0; i < analysis.wedges.length; i++) {
      if (analysis.wedges[i].ring === ring && analysis.wedges[i].index === index) {
        wedge = analysis.wedges[i];
        break;
      }
    }
    if (!wedge) return;

    var chordObj = Theory.applyExtension(wedge.rootPc, wedge.baseQuality, state.extMode, analysis);
    if (!chordObj) return;

    selectedChordObj = chordObj;
    if (!opts.skipAudio) {
      playChordObject(chordObj);
    }

    if (!opts.auditionOnly && state.buildMode !== 'audition') {
      var curSec = getActiveSectionData();
      ensureSectionBeats(curSec);
      if (curSec.chords.length >= 8) {
        showToast('8-chord Zen loop full — tap 🎹 Jam or ✕ to clear');
        renderZenStage();
        return;
      }
      pushHistory();
      var prevTonicPc = state.tonicPc;
      curSec.chords.push(chordObj.normalizedSymbol);
      curSec.chordBeats.push(4);
      selectedProgIndex = curSec.chords.length - 1;
      var updatedChords = getActiveChordObjects();
      if (updatedChords.length > 0 && Theory.detectKeyFromChords) {
        var detected = Theory.detectKeyFromChords(updatedChords);
        if (detected) {
          state.tonicPc = detected.tonicPc;
          state.modeKey = detected.modeKey;
          state.autoKey = true;
        }
      }
      syncMelodyToSectionHarmony(curSec, prevTonicPc, state.tonicPc);
      saveState();
      renderAll();
    } else {
      if (opts.isLongPress || state.buildMode === 'audition') {
        showToast('Auditioned ' + chordObj.symbol + (state.buildMode === 'audition' ? ' (switch to + Build to add)' : ''));
      }
      renderZenStage();
      studioPanelsDirty = true;
    }
  }

  function updateZenPlayhead(activeStep, melodyNotes) {
    var activeMidis = {};
    var activePcs = {};
    if (activeStep >= 0 && Array.isArray(melodyNotes)) {
      for (var i = 0; i < melodyNotes.length; i++) {
        var nt = melodyNotes[i];
        if (activeStep >= nt.step && activeStep < nt.step + (nt.len || 1)) {
          activeMidis[nt.midi] = true;
          activePcs[Theory.mod12(nt.midi)] = true;
        }
      }
    }
    if (dom.zenPiano) {
      var keys = dom.zenPiano.querySelectorAll('.zen-piano-key');
      for (var k = 0; k < keys.length; k++) {
        var km = Number(keys[k].getAttribute('data-midi'));
        var kpc = Theory.mod12(km);
        keys[k].classList.toggle('is-playing', Boolean(activeMidis[km] || activePcs[kpc]));
      }
    }
    if (dom.zenMelodySteps) {
      var sBtns = dom.zenMelodySteps.querySelectorAll('.zen-mel-step');
      for (var s = 0; s < sBtns.length; s++) {
        var stepVal = Number(sBtns[s].getAttribute('data-abs-step'));
        sBtns[s].classList.toggle('is-playhead', activeStep >= 0 && stepVal === activeStep);
      }
    }
  }

  function renderZenMelodyBar(preChordObjs, preAnalysis) {
    if (!dom.zenMelodyBar) return;
    var sec = getActiveSectionData();
    ensureSectionBeats(sec);
    var chordObjs = preChordObjs || getActiveChordObjects();
    var analysis = preAnalysis || Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
    var preferFlats = Boolean(analysis && analysis.preferFlats);
    var layout = Theory.getChordStepLayout
      ? Theory.getChordStepLayout(chordObjs.length, getChordBeatsForSection(sec))
      : { items: [], totalEighthSteps: 8 };

    if (dom.zenMelodyRecBtn) {
      var recOn = Boolean(state.melodyRec);
      dom.zenMelodyRecBtn.classList.toggle('is-active', recOn);
      dom.zenMelodyRecBtn.setAttribute('aria-pressed', recOn ? 'true' : 'false');
      dom.zenMelodyRecBtn.textContent = recOn ? '■ Rec ON' : '● Rec';
    }

    if (!dom.zenMelodySteps) return;
    dom.zenMelodySteps.innerHTML = '';

    var barIdx = 0;
    if (Audio.isPlaying() && playingChordIdx >= 0 && playingChordIdx < chordObjs.length) {
      barIdx = playingChordIdx;
    } else if (selectedProgIndex >= 0 && selectedProgIndex < chordObjs.length) {
      barIdx = selectedProgIndex;
    }
    var item = (layout.items && layout.items[barIdx]) ? layout.items[barIdx] : { startEighth: 0, eighthSteps: 8 };
    var barStart = item.startEighth || 0;
    var barChord = chordObjs[barIdx] || selectedChordObj || Theory.applyExtension(state.tonicPc, (state.modeKey === 'minor' || state.modeKey === 'dorian' || state.modeKey === 'phrygian') ? 'min' : 'maj', 'triad', analysis);
    var chordTones = (barChord && barChord.chordTonePcs) ? barChord.chordTonePcs : [];
    var notes = sec.melodyNotes || [];

    var headMap = {};
    var sustainMap = {};
    for (var n = 0; n < notes.length; n++) {
      var nt = notes[n];
      headMap[nt.step] = nt;
      var nLen = Math.max(1, nt.len || 1);
      for (var ext = 1; ext < nLen; ext++) {
        sustainMap[nt.step + ext] = nt;
      }
    }

    var lowOct = 60 + (state.octaveShift || 0) * 12;
    for (var s = 0; s < 8; s++) {
      (function (localStep) {
        var absStep = barStart + localStep;
        var headNt = headMap[absStep] || null;
        var susNt = sustainMap[absStep] || null;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('data-abs-step', String(absStep));
        var cls = 'zen-mel-step' + (localStep % 2 === 0 ? ' is-beat-down' : '');
        if (headNt) {
          cls += ' has-note';
          if (chordTones.indexOf(Theory.mod12(headNt.midi)) !== -1) cls += ' is-chord-tone';
        } else if (susNt) {
          cls += ' is-sustain';
        }
        if (activeMelodyStep >= 0 && activeMelodyStep === absStep) cls += ' is-playhead';
        btn.className = cls;

        if (headNt) {
          var contour = document.createElement('span');
          contour.className = 'zen-step-contour';
          var pctH = Math.max(22, Math.min(92, Math.round(((headNt.midi - (lowOct - 2)) / 18) * 100)));
          contour.style.height = pctH + '%';
          btn.appendChild(contour);
        }

        var lbl = document.createElement('span');
        lbl.className = 'zen-step-lbl';
        var noteStr = headNt ? (Theory.getNoteName(Theory.mod12(headNt.midi), preferFlats) + (Math.floor(headNt.midi / 12) - 1)) : (susNt ? '—' : String(localStep + 1));
        lbl.textContent = noteStr;
        btn.appendChild(lbl);
        btn.setAttribute('aria-label', 'Step ' + (localStep + 1) + (headNt ? (' ' + noteStr + ', tap to remove') : ', tap to place note'));

        btn.addEventListener('click', function () {
          if (Audio && Audio.ensureContext) Audio.ensureContext();
          pushHistory();
          var curSec = getActiveSectionData();
          ensureSectionBeats(curSec);
          var list = (curSec.melodyNotes || []).slice();
          var exIdx = -1;
          for (var i = 0; i < list.length; i++) {
            if (list[i].step === absStep) { exIdx = i; break; }
          }
          if (exIdx !== -1) {
            list.splice(exIdx, 1);
          } else {
            var targetMidi = null;
            if (typeof lastZenPianoMidi === 'number' && (!Melody || !Melody.isSafeTensionForChord || Melody.isSafeTensionForChord(Theory.mod12(lastZenPianoMidi), barChord, state.modeKey))) {
              targetMidi = lastZenPianoMidi;
            } else {
              var candPc = chordTones.length > 0 ? chordTones[localStep % chordTones.length] : Theory.mod12(state.tonicPc);
              targetMidi = lowOct + Theory.mod12(candPc - lowOct);
              if (targetMidi < lowOct) targetMidi += 12;
            }
            list.push({ step: absStep, midi: targetMidi, len: 2, vel: 0.86 });
            var curLayout = Theory.getChordStepLayout ? Theory.getChordStepLayout(Math.max(1, curSec.chords.length), getChordBeatsForSection(curSec)) : { totalEighthSteps: 8 };
            list = enforceMonophonicSpans(list, Math.max(8, curLayout.totalEighthSteps));
            Audio.playMelodyNote(targetMidi, 0.44);
          }
          curSec.melodyNotes = list;
          curSec.melodyGrid = 8;
          saveState();
          renderMelodyStudio();
          renderZenMelodyBar();
        });

        dom.zenMelodySteps.appendChild(btn);
      })(s);
    }
  }

  function renderZenPiano(preAnalysis, preChordObjs) {
    if (!dom.zenPiano) return;
    var analysis = preAnalysis || Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
    var chordObjs = preChordObjs || getActiveChordObjects();
    var octaveShift = state.octaveShift || 0;
    var baseMidi = 60 + octaveShift * 12;
    var isWide = Boolean(global.innerWidth && global.innerWidth > 860);
    lastZenIsWideViewport = isWide;
    var totalKeys = isWide ? 25 : 13;

    if (dom.zenOctLabel) {
      var topOct = Math.floor((baseMidi + totalKeys - 1) / 12) - 1;
      var botOct = Math.floor(baseMidi / 12) - 1;
      dom.zenOctLabel.textContent = 'C' + botOct + '–C' + topOct;
    }

    var scalePcs = (analysis && analysis.scalePcs) ? analysis.scalePcs : Theory.getScalePcs(state.tonicPc, state.modeKey);
    var refChord = (playingChordIdx >= 0 && chordObjs[playingChordIdx])
      ? chordObjs[playingChordIdx]
      : (selectedChordObj || chordObjs[0] || Theory.applyExtension(state.tonicPc, (state.modeKey === 'minor' || state.modeKey === 'dorian' || state.modeKey === 'phrygian') ? 'min' : 'maj', 'triad', analysis));
    var chordPcs = (refChord && refChord.chordTonePcs) ? refChord.chordTonePcs : [];
    var localScalePcs = (Melody && Melody.buildLocalScalePcs)
      ? Melody.buildLocalScalePcs(refChord, scalePcs, state.modeKey)
      : scalePcs;

    var preferFlats = Boolean(analysis && analysis.preferFlats);
    var mode = (Theory.MODES && Theory.MODES[state.modeKey]) ? Theory.MODES[state.modeKey] : { scale: [0, 2, 4, 5, 7, 9, 11] };
    var tonicPc = Theory.mod12(state.tonicPc);
    var BLACK_MAP = { 1: true, 3: true, 6: true, 8: true, 10: true };

    var sec = getActiveSectionData();
    var activeMidis = [];
    if (activeMelodyStep >= 0 && sec && Array.isArray(sec.melodyNotes)) {
      for (var am = 0; am < sec.melodyNotes.length; am++) {
        var mNt = sec.melodyNotes[am];
        if (activeMelodyStep >= mNt.step && activeMelodyStep < mNt.step + (mNt.len || 1)) {
          activeMidis.push(mNt.midi);
        }
      }
    }

    function classifyPitch(pc) {
      var inKey = scalePcs.indexOf(pc) !== -1;
      var isTonic = pc === tonicPc;
      var isChord = chordPcs.indexOf(pc) !== -1;
      var isUsable = isTonic || isChord || inKey;
      var rel = Theory.mod12(pc - tonicPc);
      var degIdx = mode.scale.indexOf(rel);
      var degText = isTonic ? '★' : (degIdx !== -1 ? String(degIdx + 1) : (isChord ? '♪' : ''));
      var cls = isTonic ? ' is-tonic' : (isChord ? ' is-chord-tone' : (isUsable ? ' is-usable-key' : ' is-out-of-key'));
      var roleDesc = isTonic ? 'Home tonic in key' : (isChord ? 'Chord tone in key' : (isUsable ? ('Usable note in key, degree ' + degText) : 'Outside current key'));
      return { cls: cls, degText: degText, roleDesc: roleDesc };
    }

    var layoutSig = totalKeys + ':' + baseMidi + ':' + (preferFlats ? '1' : '0');
    var existingKeys = dom.zenPiano.getAttribute('data-layout-sig') === layoutSig
      ? dom.zenPiano.querySelectorAll('.zen-piano-key')
      : null;

    if (existingKeys && existingKeys.length === totalKeys) {
      for (var ek = 0; ek < existingKeys.length; ek++) {
        var kEl = existingKeys[ek];
        var km = Number(kEl.getAttribute('data-midi'));
        var kpc = Theory.mod12(km);
        var kInfo = classifyPitch(kpc);
        var isBlk = kEl.classList.contains('is-black');
        var keepActive = kEl.classList.contains('is-active') ? ' is-active' : '';
        kEl.className = 'zen-piano-key ' + (isBlk ? 'is-black' : 'is-white') + kInfo.cls + (activeMidis.indexOf(km) !== -1 ? ' is-playing' : '') + keepActive;
        var kOct = Math.floor(km / 12) - 1;
        var kFull = Theory.getNoteName(kpc, preferFlats) + kOct;
        kEl.setAttribute('aria-label', 'Play ' + kFull + ' (' + kInfo.roleDesc + ')');
        var degEl = kEl.querySelector('.zen-kb-deg');
        if (kInfo.degText) {
          if (!degEl) {
            degEl = document.createElement('span');
            degEl.className = 'zen-kb-deg';
            degEl.setAttribute('aria-hidden', 'true');
            kEl.insertBefore(degEl, kEl.firstChild);
          }
          if (degEl.textContent !== kInfo.degText) degEl.textContent = kInfo.degText;
        } else if (degEl) {
          degEl.remove();
        }
      }
      return;
    }

    dom.zenPiano.setAttribute('data-layout-sig', layoutSig);
    dom.zenPiano.innerHTML = '';
    var whiteCount = 0;
    for (var o = 0; o < totalKeys; o++) {
      var m = baseMidi + o;
      var pc = Theory.mod12(m);
      if (BLACK_MAP[pc]) continue;
      whiteCount++;
      var wInfo = classifyPitch(pc);
      var wBtn = document.createElement('button');
      wBtn.type = 'button';
      wBtn.className = 'zen-piano-key is-white' + wInfo.cls + (activeMidis.indexOf(m) !== -1 ? ' is-playing' : '');
      wBtn.setAttribute('data-midi', String(m));
      var wOct = Math.floor(m / 12) - 1;
      var wName = Theory.getNoteName(pc, preferFlats) + wOct;
      wBtn.setAttribute('aria-label', 'Play ' + wName + ' (' + wInfo.roleDesc + ')');

      if (wInfo.degText) {
        var wd = document.createElement('span');
        wd.className = 'zen-kb-deg';
        wd.setAttribute('aria-hidden', 'true');
        wd.textContent = wInfo.degText;
        wBtn.appendChild(wd);
      }
      var wn = document.createElement('span');
      wn.className = 'zen-kb-name';
      wn.setAttribute('aria-hidden', 'true');
      wn.textContent = wName;
      wBtn.appendChild(wn);

      (function (midiNum, keyEl) {
        keyEl.addEventListener('click', function (ev) {
          if (ev.detail !== 0 || (Date.now() - lastZenPianoPointerAt < 380)) return;
          lastZenPianoMidi = midiNum;
          if (Audio && Audio.ensureContext) Audio.ensureContext();
          Audio.playMelodyNote(midiNum, 0.46);
          if (state.melodyRec) recordNoteToRoll(midiNum);
          keyEl.classList.add('is-active');
          setTimeout(function () { keyEl.classList.remove('is-active'); }, 220);
        });
      })(m, wBtn);

      dom.zenPiano.appendChild(wBtn);
    }

    var seenWhites = 0;
    for (var k = 0; k < totalKeys; k++) {
      var bm = baseMidi + k;
      var bpc = Theory.mod12(bm);
      if (!BLACK_MAP[bpc]) {
        seenWhites++;
        continue;
      }
      var bInfo = classifyPitch(bpc);
      var bBtn = document.createElement('button');
      bBtn.type = 'button';
      bBtn.className = 'zen-piano-key is-black' + bInfo.cls + (activeMidis.indexOf(bm) !== -1 ? ' is-playing' : '');
      bBtn.setAttribute('data-midi', String(bm));
      var leftPct = ((seenWhites - 0.34) / Math.max(1, whiteCount)) * 100;
      bBtn.style.left = leftPct.toFixed(2) + '%';
      bBtn.style.width = ((0.68 / Math.max(1, whiteCount)) * 100).toFixed(2) + '%';

      var bShort = Theory.getNoteName(bpc, preferFlats);
      var bOct = Math.floor(bm / 12) - 1;
      bBtn.setAttribute('aria-label', 'Play ' + bShort + bOct + ' (' + bInfo.roleDesc + ')');

      if (bInfo.degText) {
        var bd = document.createElement('span');
        bd.className = 'zen-kb-deg';
        bd.setAttribute('aria-hidden', 'true');
        bd.textContent = bInfo.degText;
        bBtn.appendChild(bd);
      }
      var bn = document.createElement('span');
      bn.className = 'zen-kb-name';
      bn.setAttribute('aria-hidden', 'true');
      bn.textContent = bShort;
      bBtn.appendChild(bn);

      (function (midiNum, keyEl) {
        keyEl.addEventListener('click', function (ev) {
          if (ev.detail !== 0 || (Date.now() - lastZenPianoPointerAt < 380)) return;
          lastZenPianoMidi = midiNum;
          if (Audio && Audio.ensureContext) Audio.ensureContext();
          Audio.playMelodyNote(midiNum, 0.46);
          if (state.melodyRec) recordNoteToRoll(midiNum);
          keyEl.classList.add('is-active');
          setTimeout(function () { keyEl.classList.remove('is-active'); }, 220);
        });
      })(bm, bBtn);

      dom.zenPiano.appendChild(bBtn);
    }
  }

  function loadRecentSequences() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(RECENT_SEQS_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (it) {
        return it && Array.isArray(it.chords) && it.chords.length > 0;
      }).slice(0, 24);
    } catch (e) {
      return [];
    }
  }

  function saveRecentSequences(list) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(RECENT_SEQS_KEY, JSON.stringify((list || []).slice(0, 24)));
      }
    } catch (e) {}
  }

  function cloneMelodyNotesList(notes) {
    if (!Array.isArray(notes)) return [];
    return notes.filter(Boolean).map(function (n) {
      return {
        step: Number(n.step) || 0,
        midi: Number(n.midi) || 60,
        len: Math.max(1, Number(n.len) || 1),
        vel: typeof n.vel === 'number' ? n.vel : 0.85
      };
    });
  }

  function updateZenSavedCount() {
    var savedList = (Cloud && Cloud.getVault) ? (Cloud.getVault().progressions || []) : [];
    var recentList = loadRecentSequences();
    var total = savedList.length + recentList.length;
    if (dom.zenSavedCount) {
      dom.zenSavedCount.textContent = String(total);
    }
    if (dom.zenLoadSeqBtn) {
      dom.zenLoadSeqBtn.setAttribute('aria-label', 'Load saved or old chord sequences (' + total + ' available)');
    }
  }

  function archiveSequenceToRecent(sec, secNameOverride) {
    if (!sec || !Array.isArray(sec.chords) || sec.chords.length < 2) return null;
    var chordObjs = sec.chords.map(function (sym) { return Theory.parseChord(sym); }).filter(Boolean);
    if (chordObjs.length < 2) return null;

    var det = Theory.detectKeyFromChords ? Theory.detectKeyFromChords(chordObjs) : null;
    var tonicPc = det ? det.tonicPc : state.tonicPc;
    var modeKey = det ? det.modeKey : state.modeKey;
    var preferFlats = Theory.shouldPreferFlats(tonicPc, modeKey);
    var modeName = (Theory.MODES[modeKey] && Theory.MODES[modeKey].shortName) || 'Major';
    var keyLabel = Theory.getNoteName(tonicPc, preferFlats) + ' ' + modeName;
    var romans = chordObjs.map(function (c) {
      return Theory.getRomanForChord(c.rootPc, c.baseQuality, tonicPc, modeKey);
    });
    var chordsCopy = chordObjs.map(function (c) { return c.normalizedSymbol; });
    var beatsCopy = (Array.isArray(sec.chordBeats) && sec.chordBeats.length === chordsCopy.length)
      ? sec.chordBeats.slice()
      : chordsCopy.map(function () { return 4; });
    var secName = secNameOverride || state.activeSection || 'Verse';
    var sig = chordsCopy.join('|');

    var entry = {
      id: 'rec_' + Date.now() + '_' + Math.random().toString(16).slice(2, 6),
      sectionName: secName,
      title: secName + ' (' + chordObjs.map(function (c) { return c.symbol; }).join(' – ') + ')',
      chords: chordsCopy,
      chordBeats: beatsCopy,
      melodyNotes: cloneMelodyNotesList(sec.melodyNotes),
      roman: romans.join(' '),
      tonicPc: tonicPc,
      modeKey: modeKey,
      keyLabel: keyLabel,
      bpm: state.bpm || 100,
      savedAt: Date.now()
    };

    var list = loadRecentSequences().filter(function (it) {
      return (it.chords || []).join('|') !== sig;
    });
    list.unshift(entry);
    saveRecentSequences(list);
    updateZenSavedCount();
    return entry;
  }

  function loadSequenceIntoActiveSection(seqItem, transposeToCurrentKey) {
    if (!seqItem || !Array.isArray(seqItem.chords) || seqItem.chords.length === 0) return;
    if (Audio && Audio.ensureContext) Audio.ensureContext();
    var curSec = getActiveSectionData();
    var targetSig = seqItem.chords.join('|');
    if (curSec.chords && curSec.chords.length >= 2 && curSec.chords.join('|') !== targetSig) {
      archiveSequenceToRecent(curSec, state.activeSection);
    }

    pushHistory();
    var prevTonicPc = state.tonicPc;
    var sec = getActiveSectionData();
    var loadedChords = [];

    if (transposeToCurrentKey) {
      var realized = seqItem.roman
        ? Theory.parseProgressionInput(seqItem.roman, state.tonicPc, state.modeKey)
        : [];
      if (realized && realized.length > 0) {
        loadedChords = realized;
      } else if (typeof seqItem.tonicPc === 'number' && Theory.transposeChord) {
        var semitones = Theory.mod12(state.tonicPc - seqItem.tonicPc);
        var prefF = Theory.shouldPreferFlats(state.tonicPc, state.modeKey);
        loadedChords = seqItem.chords.map(function (sym) {
          var tr = Theory.transposeChord(sym, semitones, prefF);
          return tr ? tr.normalizedSymbol : sym;
        });
      } else {
        loadedChords = seqItem.chords.slice();
      }
      sec.chords = loadedChords;
      sec.chordBeats = (Array.isArray(seqItem.chordBeats) && seqItem.chordBeats.length === sec.chords.length)
        ? seqItem.chordBeats.slice()
        : sec.chords.map(function () { return 4; });
      if (Array.isArray(seqItem.melodyNotes) && seqItem.melodyNotes.length > 0) {
        sec.melodyNotes = cloneMelodyNotesList(seqItem.melodyNotes);
        sec.melodyGrid = 8;
        syncMelodyToSectionHarmony(sec, typeof seqItem.tonicPc === 'number' ? seqItem.tonicPc : state.tonicPc, state.tonicPc);
      } else {
        syncMelodyToSectionHarmony(sec, state.tonicPc, state.tonicPc);
      }
    } else {
      sec.chords = seqItem.chords.slice();
      sec.chordBeats = (Array.isArray(seqItem.chordBeats) && seqItem.chordBeats.length === sec.chords.length)
        ? seqItem.chordBeats.slice()
        : sec.chords.map(function () { return 4; });
      var parsedLoaded = sec.chords.map(function (sym) { return Theory.parseChord(sym); }).filter(Boolean);
      if (typeof seqItem.tonicPc === 'number' && seqItem.modeKey) {
        state.tonicPc = seqItem.tonicPc;
        state.modeKey = seqItem.modeKey;
      } else if (parsedLoaded.length > 0 && Theory.detectKeyFromChords) {
        var detLoaded = Theory.detectKeyFromChords(parsedLoaded);
        if (detLoaded) {
          state.tonicPc = detLoaded.tonicPc;
          state.modeKey = detLoaded.modeKey;
        }
      }
      if (Array.isArray(seqItem.melodyNotes) && seqItem.melodyNotes.length > 0) {
        sec.melodyNotes = cloneMelodyNotesList(seqItem.melodyNotes);
        sec.melodyGrid = 8;
      } else {
        syncMelodyToSectionHarmony(sec, prevTonicPc, state.tonicPc);
      }
    }

    selectedProgIndex = sec.chords.length > 0 ? 0 : -1;
    selectedChordObj = sec.chords.length > 0 ? Theory.parseChord(sec.chords[0]) : null;
    if (Audio.isPlaying() && activePlaybackMode === 'loop' && sec.chords.length > 0) {
      activeLoopSectionName = state.activeSection;
      playingChordIdx = 0;
    } else if (selectedChordObj) {
      playChordObject(selectedChordObj);
    }

    if (dom.zenSeqDialog && dom.zenSeqDialog.open) {
      closeDialogEl(dom.zenSeqDialog);
    }
    saveState();
    renderAll();
    var pFlats = Theory.shouldPreferFlats(state.tonicPc, state.modeKey);
    var mLbl = (Theory.MODES[state.modeKey] && Theory.MODES[state.modeKey].shortName) || 'Major';
    var curKeyStr = Theory.getNoteName(state.tonicPc, pFlats) + ' ' + mLbl;
    showToast('Loaded into ' + state.activeSection + (transposeToCurrentKey ? (' (' + curKeyStr + ')') : '') + ': ' + sec.chords.join(' → '));
  }

  function switchZenSection(targetSecName, opts) {
    opts = opts || {};
    if (SECTION_NAMES.indexOf(targetSecName) === -1) return;
    var prevSecName = state.activeSection;
    var prevSec = getActiveSectionData();
    if (targetSecName === prevSecName) {
      if (Audio.isPlaying() && activePlaybackMode === 'loop' && prevSec.chords && prevSec.chords.length > 0 && activeLoopSectionName !== targetSecName) {
        activeLoopSectionName = targetSecName;
        playingChordIdx = 0;
        saveState();
        renderAll();
      }
      return;
    }

    archiveSequenceToRecent(prevSec, prevSecName);
    state.activeSection = targetSecName;
    var nextSec = getActiveSectionData();
    ensureSectionBeats(nextSec);
    var nextChordObjs = getActiveChordObjects();
    selectedProgIndex = nextChordObjs.length > 0 ? 0 : -1;
    selectedChordObj = nextChordObjs[0] || null;

    if (nextChordObjs.length > 0 && Theory.detectKeyFromChords) {
      var detNext = Theory.detectKeyFromChords(nextChordObjs);
      if (detNext) {
        state.tonicPc = detNext.tonicPc;
        state.modeKey = detNext.modeKey;
      }
    }

    if (Audio.isPlaying() && activePlaybackMode === 'loop' && nextChordObjs.length > 0) {
      activeLoopSectionName = targetSecName;
      playingChordIdx = 0;
    }

    saveState();
    renderAll();

    if (opts.focusActiveTab && dom.zenSectionTabs) {
      var activeBtn = dom.zenSectionTabs.querySelector('.zen-sec-tab.is-active');
      if (activeBtn && activeBtn.focus) activeBtn.focus({ preventScroll: true });
    }
  }

  function renderZenSectionTabs() {
    if (!dom.zenSectionTabs) return;
    var hadFocus = dom.zenSectionTabs.contains(document.activeElement);
    dom.zenSectionTabs.innerHTML = '';
    var zLoopPlaying = Audio.isPlaying() && activePlaybackMode === 'loop';

    for (var i = 0; i < SECTION_NAMES.length; i++) {
      (function (secName, idx) {
        var sec = (state.sections && state.sections[secName]) || { chords: [] };
        var count = Array.isArray(sec.chords) ? sec.chords.length : 0;
        var isAct = state.activeSection === secName;
        var isPlay = Boolean(zLoopPlaying && activeLoopSectionName === secName);

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'zen-sec-tab' +
          (isAct ? ' is-active' : '') +
          (count > 0 ? ' has-chords' : '') +
          (isPlay ? ' is-playing' : '');
        btn.setAttribute('role', 'tab');
        btn.setAttribute('data-zen-sec', secName);
        btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
        btn.setAttribute('aria-controls', 'zen-prog-strip');
        btn.setAttribute('aria-label', secName + ' (' + count + (count === 1 ? ' chord)' : ' chords)') + (isPlay ? ', currently looping' : ''));
        btn.title = secName + (count > 0 ? (' — ' + sec.chords.join(' – ')) : ' (empty)');
        btn.tabIndex = isAct ? 0 : -1;
        btn.textContent = ZEN_SEC_SHORT[secName] || secName;

        btn.addEventListener('click', function () {
          switchZenSection(secName);
        });
        btn.addEventListener('keydown', function (ev) {
          var nextIdx = -1;
          if (ev.key === 'ArrowRight') nextIdx = (idx + 1) % SECTION_NAMES.length;
          else if (ev.key === 'ArrowLeft') nextIdx = (idx - 1 + SECTION_NAMES.length) % SECTION_NAMES.length;
          else if (ev.key === 'Home') nextIdx = 0;
          else if (ev.key === 'End') nextIdx = SECTION_NAMES.length - 1;
          if (nextIdx !== -1) {
            ev.preventDefault();
            switchZenSection(SECTION_NAMES[nextIdx], { focusActiveTab: true });
          }
        });

        dom.zenSectionTabs.appendChild(btn);
      })(SECTION_NAMES[i], i);
    }

    if (hadFocus) {
      var curAct = dom.zenSectionTabs.querySelector('.zen-sec-tab.is-active');
      if (curAct && curAct.focus) curAct.focus({ preventScroll: true });
    }
  }

  function renderZenSeqDialog() {
    if (!dom.zenSeqDialog) return;
    if (dom.zenSeqTargetLabel) {
      dom.zenSeqTargetLabel.textContent = state.activeSection;
    }
    var curSec = getActiveSectionData();
    if (dom.zenSeqSaveNowBtn) {
      dom.zenSeqSaveNowBtn.disabled = !(curSec && curSec.chords && curSec.chords.length > 0);
    }

    function buildSeqCard(item, isSaved) {
      var row = document.createElement('div');
      row.className = 'project-card';

      var info = document.createElement('div');
      var title = document.createElement('div');
      title.className = 'capo-label';
      title.textContent = (item.chords || []).join(' → ');

      var meta = document.createElement('div');
      meta.className = 'capo-chords';
      var parts = [];
      if (item.sectionName) parts.push(item.sectionName);
      if (item.keyLabel) parts.push(item.keyLabel);
      if (item.roman) parts.push(item.roman);
      if (item.melodyNotes && item.melodyNotes.length > 0) parts.push('♪ ' + item.melodyNotes.length);
      if (item.bpm) parts.push(item.bpm + ' BPM');
      meta.textContent = parts.join(' • ');

      info.appendChild(title);
      info.appendChild(meta);

      var btns = document.createElement('div');
      btns.style.display = 'inline-flex';
      btns.style.gap = '6px';
      btns.style.flexWrap = 'wrap';
      btns.style.flexShrink = '0';

      var loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.className = 'studio-btn is-sm is-primary';
      loadBtn.textContent = 'Load';
      loadBtn.title = 'Load chords in original key into ' + state.activeSection;
      loadBtn.addEventListener('click', function () {
        loadSequenceIntoActiveSection(item, false);
      });

      var inKeyBtn = document.createElement('button');
      inKeyBtn.type = 'button';
      inKeyBtn.className = 'studio-btn is-sm';
      inKeyBtn.textContent = 'In Key';
      inKeyBtn.title = 'Transpose and load into current key';
      inKeyBtn.addEventListener('click', function () {
        loadSequenceIntoActiveSection(item, true);
      });

      btns.appendChild(loadBtn);
      btns.appendChild(inKeyBtn);

      if (isSaved) {
        var delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'studio-btn is-sm is-danger';
        delBtn.textContent = '✕';
        delBtn.setAttribute('aria-label', 'Delete saved sequence ' + (item.chords || []).join(' '));
        delBtn.addEventListener('click', function () {
          if (Cloud && Cloud.deleteItem) Cloud.deleteItem('progression', item.id);
          renderVaultModal();
          updateCloudStatusBadge();
          updateZenSavedCount();
          renderZenSeqDialog();
          showToast('Deleted saved sequence.');
        });
        btns.appendChild(delBtn);
      } else {
        var promoteBtn = document.createElement('button');
        promoteBtn.type = 'button';
        promoteBtn.className = 'studio-btn is-sm';
        promoteBtn.textContent = '★';
        promoteBtn.title = 'Save permanently to Saved Sequences';
        promoteBtn.setAttribute('aria-label', 'Save sequence ' + (item.chords || []).join(' ') + ' permanently');
        promoteBtn.addEventListener('click', function () {
          if (!Cloud || !Cloud.saveProgression) return;
          Cloud.saveProgression({
            title: item.title || ((item.sectionName || 'Zen') + ' Combo (' + (item.chords || []).join(' – ') + ')'),
            sectionName: item.sectionName || state.activeSection,
            chords: (item.chords || []).slice(),
            chordBeats: Array.isArray(item.chordBeats) ? item.chordBeats.slice() : (item.chords || []).map(function () { return 4; }),
            melodyNotes: cloneMelodyNotesList(item.melodyNotes),
            roman: item.roman || '',
            tonicPc: typeof item.tonicPc === 'number' ? item.tonicPc : state.tonicPc,
            modeKey: item.modeKey || state.modeKey,
            keyLabel: item.keyLabel || 'C Major',
            bpm: item.bpm || state.bpm || 100
          });
          renderVaultModal();
          updateCloudStatusBadge();
          updateZenSavedCount();
          renderZenSeqDialog();
          showToast('Saved "' + (item.chords || []).join(' → ') + '" to Saved Sequences!');
        });
        btns.appendChild(promoteBtn);
      }

      row.appendChild(info);
      row.appendChild(btns);
      return row;
    }

    if (dom.zenSeqSavedList) {
      dom.zenSeqSavedList.innerHTML = '';
      var savedProgs = (Cloud && Cloud.getVault) ? (Cloud.getVault().progressions || []) : [];
      if (savedProgs.length === 0) {
        var sEmpty = document.createElement('div');
        sEmpty.className = 'song-insight';
        sEmpty.textContent = 'No saved sequences yet. Tap ★ in Zen Mode to bookmark a chord sequence permanently.';
        dom.zenSeqSavedList.appendChild(sEmpty);
      } else {
        for (var sIdx = 0; sIdx < savedProgs.length; sIdx++) {
          dom.zenSeqSavedList.appendChild(buildSeqCard(savedProgs[sIdx], true));
        }
      }
    }

    if (dom.zenSeqRecentList) {
      dom.zenSeqRecentList.innerHTML = '';
      var recentList = loadRecentSequences();
      if (recentList.length === 0) {
        var rEmpty = document.createElement('div');
        rEmpty.className = 'song-insight';
        rEmpty.textContent = 'Sequences you build (2+ chords) are archived here automatically when you switch sections, spark, or clear.';
        dom.zenSeqRecentList.appendChild(rEmpty);
      } else {
        for (var rIdx = 0; rIdx < recentList.length; rIdx++) {
          dom.zenSeqRecentList.appendChild(buildSeqCard(recentList[rIdx], false));
        }
      }
    }
  }

  function openZenSeqDialog() {
    renderZenSeqDialog();
    openDialogEl(dom.zenSeqDialog);
  }

  function renderZenStage(preMatchRes, preSmartNext, preChordObjs, preAnalysis) {
    if (!dom.zenStage) return;
    var chordObjs = preChordObjs || getActiveChordObjects();
    var analysis = preAnalysis || Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);

    if (dom.zenKeySelect && dom.zenKeySelect.options.length > 0) {
      dom.zenKeySelect.value = String(state.tonicPc);
    }
    if (dom.zenModeSelect) {
      dom.zenModeSelect.value = state.modeKey;
    }
    if (dom.zenBpmBtn) {
      dom.zenBpmBtn.textContent = (state.bpm || 100) + ' BPM';
    }
    renderZenSectionTabs();
    if (dom.zenSectionBtn) {
      dom.zenSectionBtn.textContent = '»';
      dom.zenSectionBtn.setAttribute('aria-label', 'Cycle to next song section (currently ' + state.activeSection + ')');
      dom.zenSectionBtn.title = 'Next section (' + state.activeSection + ')';
    }
    updateZenSavedCount();

    if (dom.zenPadModeBtn) {
      var isBuild = state.buildMode !== 'audition';
      dom.zenPadModeBtn.textContent = isBuild ? '+ Build' : '🎹 Jam';
      dom.zenPadModeBtn.classList.toggle('is-active', isBuild);
      dom.zenPadModeBtn.setAttribute('aria-pressed', isBuild ? 'true' : 'false');
    }
    if (dom.zen7thsBtn) {
      var isLush = state.extMode !== 'triad';
      dom.zen7thsBtn.textContent = isLush ? '7ths ON' : '7ths';
      dom.zen7thsBtn.classList.toggle('is-active', isLush);
      dom.zen7thsBtn.setAttribute('aria-pressed', isLush ? 'true' : 'false');
    }
    if (dom.zenZoomBtn) {
      var isZoomed = state.zenWheelZoomed !== false;
      dom.zenZoomBtn.textContent = isZoomed ? '🔍 Full Wheel' : '🔍 Zoom Key';
      dom.zenZoomBtn.setAttribute('aria-pressed', isZoomed ? 'true' : 'false');
    }
    if (dom.zenGrooveBtn) {
      var gFound = null;
      for (var gi = 0; gi < ZEN_GROOVE_CYCLE.length; gi++) {
        if (ZEN_GROOVE_CYCLE[gi].id === state.groove) {
          gFound = ZEN_GROOVE_CYCLE[gi].label;
          break;
        }
      }
      dom.zenGrooveBtn.textContent = gFound || ('🥁 ' + (state.groove || 'pop').slice(0, 6));
    }
    if (dom.zenSoundBtn) {
      var sFound = null;
      for (var si = 0; si < ZEN_SOUND_CYCLE.length; si++) {
        if (ZEN_SOUND_CYCLE[si].id === state.instrument) {
          sFound = ZEN_SOUND_CYCLE[si].label;
          break;
        }
      }
      var extraSoundMap = {
        uprightPiano: '🎹 Upright', wurlitzer: '🎹 Wurli', clavinet: '🎹 Clav',
        celesta: '🔔 Celesta', guitar: '🎸 Guitar', nylonGuitar: '🎸 Nylon',
        cleanElectric: '🎸 Clean', strings: '🎻 Str', organ: '🎹 Organ',
        brassSynth: '🎺 Brass'
      };
      dom.zenSoundBtn.textContent = sFound || extraSoundMap[state.instrument] || '🎹 Sound';
    }

    // Progression Strip (capped cleanly to single-screen row)
    if (dom.zenProgStrip) {
      dom.zenProgStrip.innerHTML = '';
      if (chordObjs.length === 0) {
        var emptyHint = document.createElement('span');
        emptyHint.className = 'zen-prog-empty';
        emptyHint.textContent = 'Tap wheel chords or ✦ Spark';
        dom.zenProgStrip.appendChild(emptyHint);
      } else {
        for (var p = 0; p < chordObjs.length; p++) {
          (function (pIdx, cObj) {
            var pill = document.createElement('button');
            pill.type = 'button';
            pill.setAttribute('data-zprog-idx', String(pIdx));
            pill.className = 'zen-prog-pill' +
              (playingChordIdx === pIdx ? ' is-playing' : (selectedProgIndex === pIdx ? ' is-selected' : ''));
            pill.textContent = cObj.symbol;
            pill.setAttribute('aria-label', 'Play and select Bar ' + (pIdx + 1) + ' ' + cObj.symbol);
            pill.addEventListener('click', function () {
              if (Audio && Audio.ensureContext) Audio.ensureContext();
              selectedProgIndex = pIdx;
              selectedChordObj = cObj;
              playChordObject(cObj);
              renderAll();
            });
            dom.zenProgStrip.appendChild(pill);
          })(p, chordObjs[p]);
        }
      }
    }

    if (zenWheelController) {
      var zMatch = preMatchRes || Songs.matchSongs(chordObjs, state.filters, analysis);
      var zNext = preSmartNext || Theory.getSmartNextChords(chordObjs, zMatch.nextChordSuggestions, analysis.tonicPc, analysis.modeKey);
      zenWheelController.update({
        wheelAnalysis: analysis,
        progressionChords: chordObjs,
        activeChordObj: selectedChordObj,
        playingChordIdx: playingChordIdx,
        nextSuggestions: zNext,
        extMode: state.extMode,
        zoomToKey: state.zenWheelZoomed !== false
      });
    }

    renderZenMelodyBar(chordObjs, analysis);
    renderZenPiano(analysis, chordObjs);
    syncClearButtonStates();
    syncTransportButtons();
  }

  function sparkZenIdea() {
    if (Audio && Audio.ensureContext) Audio.ensureContext();
    var sec = getActiveSectionData();
    archiveSequenceToRecent(sec, state.activeSection);
    pushHistory();
    var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
    var isMinorFlavor = state.modeKey === 'minor' || state.modeKey === 'dorian' || state.modeKey === 'phrygian';
    var pool = isMinorFlavor
      ? [
          ['i', 'VI', 'III', 'VII'],
          ['i', 'iv', 'VII', 'III'],
          ['i', 'VI', 'iv', 'V7'],
          ['i', 'VII', 'VI', 'V7']
        ]
      : [
          ['I', 'V', 'vi', 'IV'],
          ['I', 'IV', 'vi', 'V'],
          ['vi', 'IV', 'I', 'V'],
          ['I', 'vi', 'IV', 'iv']
        ];
    var template = pool[zenSparkSeed % pool.length];
    var styles = ['hitHook', 'anthemic', 'syncopated', 'chorusLift', 'callResponse'];
    var melStyle = styles[zenSparkSeed % styles.length];
    zenSparkSeed++;

    var mapDeg = function (tok) {
      var t = Theory.mod12(state.tonicPc);
      var ext = state.extMode || 'triad';
      if (tok === 'I') return Theory.applyExtension(t, 'maj', ext, analysis);
      if (tok === 'i') return Theory.applyExtension(t, 'min', ext, analysis);
      if (tok === 'ii') return Theory.applyExtension(Theory.mod12(t + 2), 'min', ext, analysis);
      if (tok === 'iii') return Theory.applyExtension(Theory.mod12(t + 4), 'min', ext, analysis);
      if (tok === 'III') return Theory.applyExtension(Theory.mod12(t + 3), 'maj', ext, analysis);
      if (tok === 'IV') return Theory.applyExtension(Theory.mod12(t + 5), 'maj', ext, analysis);
      if (tok === 'iv') return Theory.applyExtension(Theory.mod12(t + 5), 'min', ext, analysis);
      if (tok === 'V') return Theory.applyExtension(Theory.mod12(t + 7), 'maj', ext, analysis);
      if (tok === 'V7') return Theory.applyExtension(Theory.mod12(t + 7), 'maj', ext === 'triad' ? '7' : ext, analysis);
      if (tok === 'vi') return Theory.applyExtension(Theory.mod12(t + 9), 'min', ext, analysis);
      if (tok === 'VI') return Theory.applyExtension(Theory.mod12(t + 8), 'maj', ext, analysis);
      if (tok === 'VII') return Theory.applyExtension(Theory.mod12(t + 10), 'maj', ext, analysis);
      return Theory.applyExtension(t, isMinorFlavor ? 'min' : 'maj', ext, analysis);
    };

    var built = template.map(mapDeg).filter(Boolean);
    sec.chords = built.map(function (c) { return c.normalizedSymbol; });
    sec.chordBeats = sec.chords.map(function () { return 4; });
    selectedProgIndex = 0;
    selectedChordObj = built[0] || null;
    if (state.groove === 'off' || state.groove === 'chordsOnly') {
      state.groove = 'pop';
    }
    if (Melody && Melody.generateMelody) {
      sec.melodyNotes = Melody.generateMelody(melStyle, built, analysis, state.octaveShift, sec.chordBeats, zenSparkSeed);
      sec.melodyGrid = 8;
    }
    saveState();
    renderAll();
    if (!Audio.isPlaying()) {
      toggleLoopPlayback('loop', true);
    } else if (selectedChordObj) {
      playChordObject(selectedChordObj);
    }
    showToast('✦ Sparked ' + sec.chords.join(' – ') + '!');
  }

  function setMobileView(view) {
    var prevView = mobileView;
    mobileView = view || 'wheel';
    if (dom.studioApp) {
      dom.studioApp.setAttribute('data-mobile-view', mobileView);
    }
    if (document && document.documentElement) {
      document.documentElement.classList.toggle('is-zen-view', mobileView === 'zen');
    }
    if (dom.zenModeBtn) {
      dom.zenModeBtn.classList.toggle('is-active', mobileView === 'zen');
      dom.zenModeBtn.setAttribute('aria-pressed', mobileView === 'zen' ? 'true' : 'false');
    }
    var navMap = {
      wheel: dom.mobNavWheel,
      songs: dom.mobNavSongs,
      zen: dom.mobNavZen,
      melody: dom.mobNavMelody,
      tools: dom.mobNavTools
    };
    Object.keys(navMap).forEach(function (k) {
      if (navMap[k]) {
        var isActNav = (k === mobileView);
        navMap[k].classList.toggle('is-active', isActNav);
        if (isActNav) navMap[k].setAttribute('aria-current', 'page');
        else navMap[k].removeAttribute('aria-current');
      }
    });
    if (prevView !== mobileView && global.scrollTo && (mobileView === 'zen' || (global.innerWidth && global.innerWidth <= 860))) {
      global.scrollTo(0, 0);
    }
    if (mobileView === 'zen') {
      if (zenStageDirty || prevView !== 'zen') {
        zenStageDirty = false;
        renderZenStage();
      }
    } else if (prevView === 'zen' && studioPanelsDirty) {
      studioPanelsDirty = false;
      renderAll();
    }
  }

  function transposeLyricsChords(lyricsText, delta, preferFlats) {
    if (!lyricsText || !delta) return lyricsText || '';
    return String(lyricsText).replace(/\[([^\]]+)\]/g, function (m, tok) {
      var trimmed = tok.trim();
      var tr = Theory.transposeSectionData({ chords: [trimmed], chordBeats: [4], melodyNotes: [] }, delta, preferFlats);
      if (tr && tr.chords && tr.chords[0] && Theory.parseChord(trimmed)) {
        return '[' + tr.chords[0] + ']';
      }
      return m;
    });
  }

  function transposeAllSectionsByDelta(delta, preferFlats) {
    for (var s = 0; s < SECTION_NAMES.length; s++) {
      var sName = SECTION_NAMES[s];
      var sec = state.sections[sName];
      if (!sec) continue;
      if ((sec.chords && sec.chords.length > 0) || (sec.melodyNotes && sec.melodyNotes.length > 0)) {
        var transposed = Theory.transposeSectionData(sec, delta, preferFlats);
        sec.chords = transposed.chords;
        sec.chordBeats = transposed.chordBeats || sec.chordBeats;
        ensureSectionBeats(sec);
        sec.melodyNotes = transposed.melodyNotes;
      }
      if (sec.lyrics) {
        sec.lyrics = transposeLyricsChords(sec.lyrics, delta, preferFlats);
      }
    }
  }

  function transposeActiveSection(delta) {
    var sec = getActiveSectionData();
    pushHistory();
    state.tonicPc = Theory.mod12(state.tonicPc + delta);
    state.autoKey = false;
    var preferFlats = Theory.shouldPreferFlats(state.tonicPc, state.modeKey);
    transposeAllSectionsByDelta(delta, preferFlats);
    selectedProgIndex = Math.max(0, Math.min(selectedProgIndex, sec.chords.length - 1));
    selectedChordObj = sec.chords.length > 0 ? Theory.parseChord(sec.chords[selectedProgIndex]) : null;
    if (selectedChordObj) playChordObject(selectedChordObj);
    var keyLabel = Theory.getNoteName(state.tonicPc, preferFlats) + ' ' + (Theory.MODES[state.modeKey] ? Theory.MODES[state.modeKey].shortName : 'Major');
    showToast('Transposed full song to ' + keyLabel);
    saveState();
    renderAll();
  }

  function restoreDialogReturnFocus(dlg) {
    if (!dlg) return;
    var target = (dlg._returnFocusEl && dlg._returnFocusEl.isConnected)
      ? dlg._returnFocusEl
      : (dlg._returnFocusId ? document.getElementById(dlg._returnFocusId) : null);
    dlg._returnFocusEl = null;
    dlg._returnFocusId = '';
    if (target && typeof target.focus === 'function') {
      target.focus({ preventScroll: true });
    }
  }

  function openDialogEl(dlg) {
    if (!dlg) return;
    hideTheoryTooltip();
    dlg._returnFocusEl = document.activeElement;
    dlg._returnFocusId = (document.activeElement && document.activeElement.id) || '';
    if (!dlg._boundCloseFocus) {
      dlg._boundCloseFocus = true;
      dlg.addEventListener('close', function () {
        restoreDialogReturnFocus(dlg);
      });
    }
    if (typeof dlg.showModal === 'function') {
      if (!dlg.open) dlg.showModal();
    } else {
      dlg.setAttribute('open', 'open');
    }
  }

  function closeDialogEl(dlg) {
    if (!dlg) return;
    if (typeof dlg.close === 'function') {
      if (dlg.open) dlg.close();
    } else {
      dlg.removeAttribute('open');
      restoreDialogReturnFocus(dlg);
    }
  }

  function handleQuickChordLoad() {
    if (!dom.quickChordInput) return;
    var raw = dom.quickChordInput.value.trim();
    if (!raw) {
      showToast('Enter chords or Roman numerals, e.g. "C G Am F" or "I V/7 vi IV iv"');
      return;
    }
    var parsedChords = Theory.parseProgressionInput(raw, state.tonicPc, state.modeKey);
    if (!parsedChords || parsedChords.length === 0) {
      showToast('Could not parse chords — try "Am F C G" or "I V/7 vi IV iv".');
      return;
    }
    pushHistory();
    var prevTonicPc = state.tonicPc;
    var sec = getActiveSectionData();
    sec.chords = parsedChords.slice();
    sec.chordBeats = sec.chords.map(function () { return 4; });
    selectedProgIndex = 0;
    selectedChordObj = Theory.parseChord(sec.chords[0]);

    var hasRomanToken = /(?:^|[\s,|–-])(?:b|#)?(?:iii|vii|ii|iv|vi|i|v|III|VII|II|IV|VI|I|V)(?:[^A-Ga-g]|$)/.test(raw);
    if (state.autoKey && !hasRomanToken && sec.chords.length > 0) {
      var det = Theory.detectKeyFromChords(getActiveChordObjects());
      state.tonicPc = det.tonicPc;
      state.modeKey = det.modeKey;
    }

    syncMelodyToSectionHarmony(sec, prevTonicPc, state.tonicPc);
    if (selectedChordObj) playChordObject(selectedChordObj);
    saveState();
    renderAll();
    showToast('Loaded quick progression: ' + sec.chords.join(' → '));
  }

  function openModulateModal() {
    if (!dom.modulateList || !dom.modulateDialog) return;
    dom.modulateList.innerHTML = '';
    var opts = Theory.getModulationOptions(state.tonicPc, state.modeKey) || [];
    for (var i = 0; i < opts.length; i++) {
      (function (opt) {
        var card = document.createElement('div');
        card.className = 'recipe-card';
        card.style.cursor = 'default';

        var title = document.createElement('div');
        title.className = 'recipe-name';
        title.textContent = opt.title + ' → ' + opt.targetLabel;
        card.appendChild(title);

        if (opt.description) {
          var desc = document.createElement('div');
          desc.className = 'song-meta-text';
          desc.textContent = opt.description;
          card.appendChild(desc);
        }

        var metaParts = [];
        if (opt.prepChord) metaParts.push('Prep Dominant: ' + opt.prepChord);
        if (opt.sharedPivots && opt.sharedPivots.length) metaParts.push('Shared Pivots: ' + opt.sharedPivots.join(', '));
        if (metaParts.length > 0) {
          var meta = document.createElement('div');
          meta.className = 'recipe-chords';
          meta.textContent = metaParts.join('  •  ');
          card.appendChild(meta);
        }

        var btnRow = document.createElement('div');
        btnRow.style.display = 'flex';
        btnRow.style.gap = '6px';
        btnRow.style.marginTop = '6px';
        btnRow.style.flexWrap = 'wrap';

        var applyBtn = document.createElement('button');
        applyBtn.type = 'button';
        applyBtn.className = 'studio-btn is-sm is-primary';
        applyBtn.textContent = 'Modulate to ' + opt.targetLabel;
        applyBtn.addEventListener('click', function () {
          pushHistory();
          var sec = getActiveSectionData();
          state.tonicPc = opt.newTonicPc;
          state.modeKey = opt.newModeKey;
          state.autoKey = false;
          var preferFlats = Theory.shouldPreferFlats(state.tonicPc, state.modeKey);
          if (!opt.keepChordsPitch && opt.deltaSemitones) {
            transposeAllSectionsByDelta(opt.deltaSemitones, preferFlats);
            syncAllSectionsMelodies(state.tonicPc, state.tonicPc);
          } else {
            syncAllSectionsMelodies(state.tonicPc, state.tonicPc);
          }
          selectedProgIndex = Math.max(0, Math.min(selectedProgIndex, sec.chords.length - 1));
          selectedChordObj = sec.chords.length > 0 ? Theory.parseChord(sec.chords[selectedProgIndex]) : Theory.parseChord(opt.targetLabel.split(' ')[0]);
          if (selectedChordObj) playChordObject(selectedChordObj);
          closeDialogEl(dom.modulateDialog);
          saveState();
          renderAll();
          showToast('Modulated to ' + opt.targetLabel + ' (' + opt.title + ')');
        });
        btnRow.appendChild(applyBtn);

        if (opt.prepChord) {
          var prepBtn = document.createElement('button');
          prepBtn.type = 'button';
          prepBtn.className = 'studio-btn is-sm';
          prepBtn.textContent = 'Add Prep ' + opt.prepChord + ' + Modulate';
          prepBtn.addEventListener('click', function () {
            pushHistory();
            var sec = getActiveSectionData();
            ensureSectionBeats(sec);
            var prepParsed = Theory.parseChord(opt.prepChord);
            if (prepParsed) {
              sec.chords.push(prepParsed.normalizedSymbol);
              sec.chordBeats.push(2);
            }
            var prevTonicPc = state.tonicPc;
            state.tonicPc = opt.newTonicPc;
            state.modeKey = opt.newModeKey;
            state.autoKey = false;
            syncAllSectionsMelodies(prevTonicPc, state.tonicPc);
            selectedProgIndex = sec.chords.length - 1;
            selectedChordObj = prepParsed || Theory.parseChord(opt.targetLabel.split(' ')[0]);
            if (selectedChordObj) playChordObject(selectedChordObj);
            closeDialogEl(dom.modulateDialog);
            saveState();
            renderAll();
            showToast('Added pivot/dominant ' + opt.prepChord + ' & shifted key to ' + opt.targetLabel);
          });
          btnRow.appendChild(prepBtn);
        }

        card.appendChild(btnRow);
        dom.modulateList.appendChild(card);
      })(opts[i]);
    }
    openDialogEl(dom.modulateDialog);
  }

  function openCopySectionModal() {
    if (!dom.copyTargetList || !dom.copySectionDialog) return;
    dom.copyTargetList.innerHTML = '';
    var src = getActiveSectionData();
    ensureSectionBeats(src);

    for (var i = 0; i < SECTION_NAMES.length; i++) {
      var targetName = SECTION_NAMES[i];
      if (targetName === state.activeSection) continue;
      (function (destName) {
        var existing = state.sections[destName] || { chords: [] };
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'recipe-card';
        var cTitle = document.createElement('span');
        cTitle.className = 'recipe-name';
        cTitle.textContent = 'Copy ' + state.activeSection + ' → ' + destName;
        var cDesc = document.createElement('span');
        cDesc.className = 'recipe-chords';
        cDesc.textContent = existing.chords && existing.chords.length
          ? ('Replaces ' + existing.chords.length + ' existing chords in ' + destName)
          : (destName + ' is currently empty');
        btn.appendChild(cTitle);
        btn.appendChild(cDesc);
        btn.addEventListener('click', function () {
          pushHistory();
          var liftOctave = Boolean(dom.copyLiftOctaveChk && dom.copyLiftOctaveChk.checked);
          var copiedNotes = (src.melodyNotes || []).map(function (n) {
            return {
              step: n.step,
              midi: liftOctave ? Math.min(84, n.midi + 12) : n.midi,
              len: n.len,
              vel: n.vel
            };
          });
          state.sections[destName] = {
            chords: (src.chords || []).slice(),
            chordBeats: getChordBeatsForSection(src),
            melodyNotes: copiedNotes,
            melodyGrid: 8,
            lyrics: src.lyrics || '',
            instrument: src.instrument || '',
            groove: src.groove || '',
            playStyle: src.playStyle || '',
            bassFeel: src.bassFeel || '',
            drumKit: src.drumKit || '',
            swing: typeof src.swing === 'number' ? src.swing : null,
            useCustomBeat: Boolean(src.useCustomBeat),
            beatPattern: src.beatPattern || '',
            barsRepeat: src.barsRepeat || 1,
            harmonyBoost: src.harmonyBoost || 'auto'
          };
          state.activeSection = destName;
          selectedProgIndex = state.sections[destName].chords.length > 0 ? 0 : -1;
          selectedChordObj = selectedProgIndex >= 0 ? Theory.parseChord(state.sections[destName].chords[0]) : null;
          closeDialogEl(dom.copySectionDialog);
          saveState();
          renderAll();
          showToast('Copied ' + state.sections[destName].chords.length + ' chords to ' + destName + (liftOctave ? ' (+1 octave melody lift)' : ''));
        });
        dom.copyTargetList.appendChild(btn);
      })(targetName);
    }
    openDialogEl(dom.copySectionDialog);
  }

  function isValidGrooveKey(g) {
    if (!g) return false;
    if (g === 'custom') return true;
    return Boolean(Audio && Audio.GROOVE_PRESETS && Audio.GROOVE_PRESETS[g]);
  }

  function sanitizeBeatPattern(pat, fallbackGroove) {
    if (Audio && Audio.encodeBeatPattern) {
      if (pat) return Audio.encodeBeatPattern(pat);
      if (Audio.getGroovePreset) return Audio.encodeBeatPattern(Audio.getGroovePreset(fallbackGroove || 'pop').grid);
    }
    return '';
  }

  function normalizeLoadedState(parsed) {
    var def = createDefaultState();
    var p = parsed && typeof parsed === 'object' ? parsed : {};
    var merged = Object.assign({}, def, p, {
      filters: Object.assign({}, def.filters, (p.filters && typeof p.filters === 'object') ? p.filters : {})
    });
    if (typeof merged.title !== 'string' || !merged.title.trim()) {
      merged.title = def.title;
    } else {
      merged.title = merged.title.slice(0, 120);
    }
    merged.tonicPc = Number.isFinite(Number(merged.tonicPc)) ? Theory.mod12(Math.round(Number(merged.tonicPc))) : def.tonicPc;
    if (!Theory.MODES || !Theory.MODES[merged.modeKey]) {
      merged.modeKey = def.modeKey;
    }
    var rawBpm = Number(merged.bpm);
    merged.bpm = Number.isFinite(rawBpm) ? Math.max(40, Math.min(220, Math.round(rawBpm))) : def.bpm;
    var rawVol = Number(merged.volume);
    merged.volume = Number.isFinite(rawVol) ? Math.max(0, Math.min(1, rawVol)) : 0.85;
    var rawRev = Number(merged.reverbMix);
    merged.reverbMix = Number.isFinite(rawRev) ? Math.max(0, Math.min(1, rawRev)) : def.reverbMix;
    var rawSwing = Number(merged.swing);
    merged.swing = Number.isFinite(rawSwing) ? Math.max(0, Math.min(65, Math.round(rawSwing))) : def.swing;
    merged.buildMode = 'build';
    merged.zenWheelZoomed = p.zenWheelZoomed !== false;

    if (VALID_INSTRUMENTS.indexOf(merged.instrument) === -1) merged.instrument = def.instrument;
    if (VALID_PLAYSTYLES.indexOf(merged.playStyle) === -1) merged.playStyle = def.playStyle;
    if (VALID_BASSFEELS.indexOf(merged.bassFeel) === -1) merged.bassFeel = def.bassFeel;
    if (!isValidGrooveKey(merged.groove)) merged.groove = def.groove;
    if (VALID_LEADS.indexOf(merged.leadTimbre) === -1) merged.leadTimbre = def.leadTimbre;
    if (VALID_DRUM_KITS.indexOf(merged.drumKit) === -1) merged.drumKit = def.drumKit;
    if (VALID_FILL_FREQS.indexOf(merged.fillFrequency) === -1) merged.fillFrequency = def.fillFrequency;
    if (VALID_NECK_LENSES.indexOf(merged.fretboardLens) === -1) {
      merged.fretboardLens = merged.fretboardFullScale === false ? 'hookBox' : 'full';
    }
    merged.fretboardLabels = merged.fretboardLabels === 'intervals' ? 'intervals' : 'notes';
    merged.beatBank = (merged.beatBank === '1-8' || merged.beatBank === '9-16') ? merged.beatBank : 'all';
    if (global.innerWidth && global.innerWidth <= 680 && merged.beatBank === 'all') {
      merged.beatBank = '1-8';
    }
    if (Audio && Audio.BEAT_GEN_STYLES) {
      var validGen = Audio.BEAT_GEN_STYLES.some(function (st) { return st.id === merged.beatGenStyle; });
      if (!validGen) merged.beatGenStyle = def.beatGenStyle;
    } else if (typeof merged.beatGenStyle !== 'string' || !merged.beatGenStyle) {
      merged.beatGenStyle = def.beatGenStyle;
    }
    if (merged.groove !== 'custom') {
      var presetFallback = (merged.groove === 'off' || merged.groove === 'chordsOnly' || merged.groove === 'click') ? 'pop' : merged.groove;
      merged.beatPattern = sanitizeBeatPattern('', presetFallback);
    } else if (Audio && Audio.hasBeatHits && !Audio.hasBeatHits(merged.beatPattern)) {
      merged.groove = 'pop';
      merged.beatPattern = sanitizeBeatPattern('', 'pop');
    } else {
      merged.beatPattern = sanitizeBeatPattern(merged.beatPattern, merged.groove);
    }
    merged.muteChords = Boolean(merged.muteChords);
    merged.muteBass = Boolean(merged.muteBass);
    merged.muteMelody = Boolean(merged.muteMelody);
    merged.muteDrums = Boolean(merged.muteDrums);
    if (['songs', 'song', 'voicings', 'lyrics', 'beats'].indexOf(merged.activeIntelTab) === -1) {
      merged.activeIntelTab = def.activeIntelTab;
    }
    if (merged.melodyBarView !== 'all') {
      var barViewIdx = Number(merged.melodyBarView);
      merged.melodyBarView = (Number.isFinite(barViewIdx) && barViewIdx >= 0 && barViewIdx <= 15)
        ? String(Math.round(barViewIdx))
        : def.melodyBarView;
    }

    if (SECTION_NAMES.indexOf(merged.activeSection) === -1) {
      merged.activeSection = def.activeSection;
    }
    if (Array.isArray(merged.arrangement)) {
      var validArr = merged.arrangement.filter(function (nm) {
        return SECTION_NAMES.indexOf(nm) !== -1;
      });
      merged.arrangement = validArr.length > 0 ? validArr : def.arrangement.slice();
    } else {
      merged.arrangement = def.arrangement.slice();
    }

    var srcSections = (p.sections && typeof p.sections === 'object') ? p.sections : {};
    var rebuiltSections = {};
    for (var s = 0; s < SECTION_NAMES.length; s++) {
      var sName = SECTION_NAMES[s];
      var srcSec = (srcSections[sName] && typeof srcSections[sName] === 'object') ? srcSections[sName] : {};
      var cleanSec = createEmptySectionObj();
      var cleanChords = [];
      var cleanBeats = [];
      var srcChords = Array.isArray(srcSec.chords) ? srcSec.chords : [];
      var srcBeats = Array.isArray(srcSec.chordBeats) ? srcSec.chordBeats : [];
      for (var c = 0; c < srcChords.length; c++) {
        var cp = Theory.parseChord(String(srcChords[c] || ''));
        if (cp) {
          cleanChords.push(cp.normalizedSymbol);
          var bt = Number(srcBeats[c]);
          cleanBeats.push(Number.isFinite(bt) && bt > 0 && bt <= 16 ? bt : 4);
        }
      }
      cleanSec.chords = cleanChords;
      cleanSec.chordBeats = cleanBeats;
      cleanSec.melodyNotes = Array.isArray(srcSec.melodyNotes) ? srcSec.melodyNotes.slice() : [];
      cleanSec.melodyGrid = srcSec.melodyGrid === 8 ? 8 : (cleanSec.melodyNotes.length > 0 ? srcSec.melodyGrid : 8);
      cleanSec.lyrics = typeof srcSec.lyrics === 'string' ? srcSec.lyrics.slice(0, 12000) : '';
      cleanSec.instrument = VALID_INSTRUMENTS.indexOf(srcSec.instrument) !== -1 ? srcSec.instrument : '';
      cleanSec.groove = isValidGrooveKey(srcSec.groove) ? srcSec.groove : '';
      cleanSec.playStyle = VALID_PLAYSTYLES.indexOf(srcSec.playStyle) !== -1 ? srcSec.playStyle : '';
      cleanSec.bassFeel = VALID_BASSFEELS.indexOf(srcSec.bassFeel) !== -1 ? srcSec.bassFeel : '';
      cleanSec.drumKit = VALID_DRUM_KITS.indexOf(srcSec.drumKit) !== -1 ? srcSec.drumKit : '';
      cleanSec.swing = (typeof srcSec.swing === 'number' && Number.isFinite(srcSec.swing))
        ? Math.max(0, Math.min(65, Math.round(srcSec.swing)))
        : null;
      cleanSec.useCustomBeat = Boolean(srcSec.useCustomBeat);
      cleanSec.beatPattern = srcSec.beatPattern ? sanitizeBeatPattern(srcSec.beatPattern, cleanSec.groove || merged.groove) : '';
      if (cleanSec.useCustomBeat && Audio && Audio.hasBeatHits && !Audio.hasBeatHits(cleanSec.beatPattern)) {
        cleanSec.useCustomBeat = false;
        cleanSec.beatPattern = '';
        if (cleanSec.groove === 'custom') cleanSec.groove = '';
      }
      cleanSec.barsRepeat = (Number(srcSec.barsRepeat) >= 1 && Number(srcSec.barsRepeat) <= 4) ? Math.round(Number(srcSec.barsRepeat)) : 1;
      cleanSec.harmonyBoost = (srcSec.harmonyBoost === 'on' || srcSec.harmonyBoost === 'off') ? srcSec.harmonyBoost : 'auto';
      rebuiltSections[sName] = cleanSec;
      ensureSectionBeats(rebuiltSections[sName]);
      Melody.normalizeSectionMelody(rebuiltSections[sName]);
    }
    merged.sections = rebuiltSections;
    return merged;
  }

  function applyLoadedProjectState(nextState, toastMsg) {
    Audio.stopLoop();
    stopMicPitchSession();
    historyStack = [];
    redoStack = [];
    state = normalizeLoadedState(nextState);
    var activeSec = getActiveSectionData();
    selectedProgIndex = activeSec.chords.length > 0 ? 0 : -1;
    selectedChordObj = selectedProgIndex >= 0 ? Theory.parseChord(activeSec.chords[0]) : null;
    saveState();
    populateStaticSelectors();
    renderAll();
    if (toastMsg) showToast(toastMsg);
  }

  function updateCloudStatusBadge(statusObj, countsObj) {
    var st = statusObj || (Cloud && Cloud.getLastStatus ? Cloud.getLastStatus() : null) || {};
    var counts = countsObj || (Cloud && Cloud.getCounts ? Cloud.getCounts() : { songs: 0, progressions: 0, favorites: 0 });
    var total = (counts.songs || 0) + (counts.progressions || 0) + (counts.favorites || 0);
    if (dom.vaultCountBadge) {
      dom.vaultCountBadge.textContent = String(total);
    }
    if (dom.cloudStatusBtn) {
      if (st.mode === 'gcp') {
        dom.cloudStatusBtn.textContent = '☁ GCP • ' + total;
        dom.cloudStatusBtn.classList.add('is-active');
      } else if (st.ok) {
        dom.cloudStatusBtn.textContent = '☁ Vault • ' + total;
        dom.cloudStatusBtn.classList.add('is-active');
      } else {
        dom.cloudStatusBtn.textContent = '☁ Local • ' + total;
        dom.cloudStatusBtn.classList.remove('is-active');
      }
    }
    if (dom.nlDirectorSourcePill) {
      if (st.mode === 'gcp') {
        dom.nlDirectorSourcePill.textContent = '☁ Vertex AI Live';
        dom.nlDirectorSourcePill.className = 'song-badge is-pattern';
      } else if (st.ok) {
        dom.nlDirectorSourcePill.textContent = '☁ Cloud API Ready';
        dom.nlDirectorSourcePill.className = 'song-badge is-pattern';
      } else {
        dom.nlDirectorSourcePill.textContent = 'Offline Theory Engine';
        dom.nlDirectorSourcePill.className = 'song-badge';
      }
    }
  }

  function handleQuickSaveSong() {
    if (!Cloud) return Promise.resolve();
    var p = Cloud.saveSong(state, state.title || 'Untitled Song Sketch');
    renderVaultModal();
    updateCloudStatusBadge();
    showToast('Saved "' + (state.title || 'Untitled Song Sketch') + '" to Vault!');
    return p.then(function () {
      renderVaultModal();
      updateCloudStatusBadge();
    });
  }

  function handleSaveProgression() {
    var sec = getActiveSectionData();
    var chordObjs = getActiveChordObjects();
    if (chordObjs.length === 0) {
      showToast('Build a chord progression first before saving.');
      return;
    }
    var preferFlats = Theory.shouldPreferFlats(state.tonicPc, state.modeKey);
    var modeName = (Theory.MODES[state.modeKey] && Theory.MODES[state.modeKey].shortName) || 'Major';
    var keyLabel = Theory.getNoteName(state.tonicPc, preferFlats) + ' ' + modeName;
    var romans = chordObjs.map(function (c) {
      return Theory.getRomanForChord(c.rootPc, c.baseQuality, state.tonicPc, state.modeKey);
    });
    if (!Cloud) return;
    var resP = Cloud.saveProgression({
      title: state.activeSection + ' Combo (' + chordObjs.map(function (c) { return c.symbol; }).join(' – ') + ')',
      sectionName: state.activeSection,
      chords: sec.chords.slice(),
      chordBeats: getChordBeatsForSection(sec),
      melodyNotes: cloneMelodyNotesList(sec.melodyNotes),
      roman: romans.join(' '),
      tonicPc: state.tonicPc,
      modeKey: state.modeKey,
      keyLabel: keyLabel,
      bpm: state.bpm
    });
    renderVaultModal();
    updateCloudStatusBadge();
    updateZenSavedCount();
    if (dom.zenSeqDialog && dom.zenSeqDialog.open) renderZenSeqDialog();
    showToast('Saved progression "' + sec.chords.join(' → ') + '" to Vault!');
    return resP.then(function () {
      renderVaultModal();
      updateCloudStatusBadge();
      updateZenSavedCount();
      if (dom.zenSeqDialog && dom.zenSeqDialog.open) renderZenSeqDialog();
    });
  }

  function setVaultTab(tabId) {
    activeVaultTab = tabId || 'songs';
    var tabs = [
      { id: 'songs', tabEl: dom.vaultTabSongs, panelEl: dom.vaultPanelSongs },
      { id: 'progs', tabEl: dom.vaultTabProgs, panelEl: dom.vaultPanelProgs },
      { id: 'favs', tabEl: dom.vaultTabFavs, panelEl: dom.vaultPanelFavs },
      { id: 'cloud', tabEl: dom.vaultTabCloud, panelEl: dom.vaultPanelCloud }
    ];
    for (var i = 0; i < tabs.length; i++) {
      var active = tabs[i].id === activeVaultTab;
      if (tabs[i].tabEl) {
        tabs[i].tabEl.classList.toggle('is-active', active);
        tabs[i].tabEl.setAttribute('aria-selected', active ? 'true' : 'false');
        tabs[i].tabEl.tabIndex = active ? 0 : -1;
      }
      if (tabs[i].panelEl) {
        tabs[i].panelEl.classList.toggle('is-active', active);
      }
    }
  }

  function renderVaultModal() {
    if (!Cloud) return;
    var vault = Cloud.getVault();

    if (dom.vaultWorkspaceInput && dom.vaultWorkspaceInput.value !== vault.workspace) {
      dom.vaultWorkspaceInput.value = vault.workspace || 'default';
    }

    // 1. Saved Songs list (#projects-list)
    if (dom.projectsList) {
      dom.projectsList.innerHTML = '';
      var list = vault.songs || [];
      if (list.length === 0) {
        var empty = document.createElement('div');
        empty.className = 'song-insight';
        empty.textContent = 'No saved songs yet. Click "+ Save Song" above or "★ Save Song" in the header to store sketches here & in Cloud Storage.';
        dom.projectsList.appendChild(empty);
      } else {
        for (var i = 0; i < list.length; i++) {
          (function (item) {
            var row = document.createElement('div');
            row.className = 'project-card';

            var info = document.createElement('div');
            var title = document.createElement('div');
            title.className = 'capo-label';
            title.textContent = item.title || 'Untitled Song Sketch';

            var meta = document.createElement('div');
            meta.className = 'capo-chords';
            var totalChords = 0;
            var snapSec = (item.data && item.data.sections) || {};
            SECTION_NAMES.forEach(function (sn) {
              if (snapSec[sn] && snapSec[sn].chords) totalChords += snapSec[sn].chords.length;
            });
            var dt = item.savedAt ? new Date(item.savedAt).toLocaleString() : '';
            meta.textContent = (item.keyLabel || 'C Major') + ' • ' + (item.bpm || 100) + ' BPM • ' + totalChords + ' chords' + (dt ? (' • ' + dt) : '');

            info.appendChild(title);
            info.appendChild(meta);

            var btns = document.createElement('div');
            btns.style.display = 'inline-flex';
            btns.style.gap = '6px';
            btns.style.flexShrink = '0';

            var loadBtn = document.createElement('button');
            loadBtn.type = 'button';
            loadBtn.className = 'studio-btn is-sm is-primary';
            loadBtn.textContent = 'Load';
            loadBtn.addEventListener('click', function () {
              closeDialogEl(dom.projectsDialog);
              applyLoadedProjectState(item.data, 'Loaded saved song "' + (item.title || 'Untitled') + '"!');
            });

            var delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'studio-btn is-sm is-danger';
            delBtn.textContent = 'Delete';
            delBtn.addEventListener('click', function () {
              Cloud.deleteItem('song', item.id);
              renderVaultModal();
              updateCloudStatusBadge();
              showToast('Deleted saved song.');
            });

            btns.appendChild(loadBtn);
            btns.appendChild(delBtn);
            row.appendChild(info);
            row.appendChild(btns);
            dom.projectsList.appendChild(row);
          })(list[i]);
        }
      }
    }

    // 2. Saved Progressions list (#saved-progs-list)
    if (dom.savedProgsList) {
      dom.savedProgsList.innerHTML = '';
      var progs = vault.progressions || [];
      if (progs.length === 0) {
        var pEmpty = document.createElement('div');
        pEmpty.className = 'song-insight';
        pEmpty.textContent = 'No saved progressions yet. Click "★ Save Combo" above the progression strip to save chord combos for reuse in any key.';
        dom.savedProgsList.appendChild(pEmpty);
      } else {
        for (var pIdx = 0; pIdx < progs.length; pIdx++) {
          (function (pItem) {
            var pRow = document.createElement('div');
            pRow.className = 'project-card';

            var pInfo = document.createElement('div');
            var pTitle = document.createElement('div');
            pTitle.className = 'capo-label';
            pTitle.textContent = pItem.title || (pItem.chords || []).join(' → ');
            var pMeta = document.createElement('div');
            pMeta.className = 'capo-chords';
            pMeta.textContent = (pItem.keyLabel || 'C Major') + ' • Roman: ' + (pItem.roman || '—') + ' • ' + (pItem.bpm || 100) + ' BPM';
            pInfo.appendChild(pTitle);
            pInfo.appendChild(pMeta);

            var pBtns = document.createElement('div');
            pBtns.style.display = 'inline-flex';
            pBtns.style.gap = '6px';
            pBtns.style.flexWrap = 'wrap';

            var curKeyBtn = document.createElement('button');
            curKeyBtn.type = 'button';
            curKeyBtn.className = 'studio-btn is-sm is-primary';
            curKeyBtn.textContent = 'Load in Current Key';
            curKeyBtn.addEventListener('click', function () {
              pushHistory();
              var sec = getActiveSectionData();
              var realized = pItem.roman
                ? Theory.parseProgressionInput(pItem.roman, state.tonicPc, state.modeKey)
                : (pItem.chords || []).slice();
              sec.chords = (realized && realized.length) ? realized : (pItem.chords || []).slice();
              sec.chordBeats = Array.isArray(pItem.chordBeats) && pItem.chordBeats.length === sec.chords.length
                ? pItem.chordBeats.slice()
                : sec.chords.map(function () { return 4; });
              syncMelodyToSectionHarmony(sec, state.tonicPc, state.tonicPc);
              selectedProgIndex = 0;
              selectedChordObj = sec.chords.length ? Theory.parseChord(sec.chords[0]) : null;
              if (selectedChordObj) playChordObject(selectedChordObj);
              closeDialogEl(dom.projectsDialog);
              saveState();
              renderAll();
              showToast('Loaded combo transposed to current key: ' + sec.chords.join(' → '));
            });

            var origKeyBtn = document.createElement('button');
            origKeyBtn.type = 'button';
            origKeyBtn.className = 'studio-btn is-sm';
            origKeyBtn.textContent = 'Original Key';
            origKeyBtn.addEventListener('click', function () {
              pushHistory();
              var prevTonicPc = state.tonicPc;
              if (typeof pItem.tonicPc === 'number') state.tonicPc = pItem.tonicPc;
              if (pItem.modeKey) state.modeKey = pItem.modeKey;
              state.autoKey = false;
              var sec = getActiveSectionData();
              sec.chords = (pItem.chords || []).slice();
              sec.chordBeats = Array.isArray(pItem.chordBeats) && pItem.chordBeats.length === sec.chords.length
                ? pItem.chordBeats.slice()
                : sec.chords.map(function () { return 4; });
              syncMelodyToSectionHarmony(sec, prevTonicPc, state.tonicPc);
              selectedProgIndex = 0;
              selectedChordObj = sec.chords.length ? Theory.parseChord(sec.chords[0]) : null;
              if (selectedChordObj) playChordObject(selectedChordObj);
              closeDialogEl(dom.projectsDialog);
              saveState();
              renderAll();
              showToast('Loaded "' + (pItem.keyLabel || 'Original') + '" combo: ' + sec.chords.join(' → '));
            });

            var pDelBtn = document.createElement('button');
            pDelBtn.type = 'button';
            pDelBtn.className = 'studio-btn is-sm is-danger';
            pDelBtn.textContent = 'Delete';
            pDelBtn.addEventListener('click', function () {
              Cloud.deleteItem('progression', pItem.id);
              renderVaultModal();
              updateCloudStatusBadge();
              updateZenSavedCount();
              if (dom.zenSeqDialog && dom.zenSeqDialog.open) renderZenSeqDialog();
            });

            pBtns.appendChild(curKeyBtn);
            pBtns.appendChild(origKeyBtn);
            pBtns.appendChild(pDelBtn);
            pRow.appendChild(pInfo);
            pRow.appendChild(pBtns);
            dom.savedProgsList.appendChild(pRow);
          })(progs[pIdx]);
        }
      }
    }

    // 3. Starred Reference Hits list (#starred-songs-list)
    if (dom.starredSongsList) {
      dom.starredSongsList.innerHTML = '';
      var favs = vault.favorites || [];
      if (favs.length === 0) {
        var fEmpty = document.createElement('div');
        fEmpty.className = 'song-insight';
        fEmpty.textContent = 'No starred songs yet. Click ☆ next to any song title in the Hit Song Matcher to bookmark it here.';
        dom.starredSongsList.appendChild(fEmpty);
      } else {
        for (var fIdx = 0; fIdx < favs.length; fIdx++) {
          (function (fItem) {
            var fRow = document.createElement('div');
            fRow.className = 'project-card';

            var fInfo = document.createElement('div');
            var fTitle = document.createElement('div');
            fTitle.className = 'capo-label';
            fTitle.textContent = fItem.title + ' — ' + fItem.artist + ' (' + fItem.year + ')';
            var fMeta = document.createElement('div');
            fMeta.className = 'capo-chords';
            fMeta.textContent = (fItem.chords || []).join(' – ') + ' • ' + fItem.bpm + ' BPM • ' + (fItem.originalKey || '');
            fInfo.appendChild(fTitle);
            fInfo.appendChild(fMeta);

            var fBtns = document.createElement('div');
            fBtns.style.display = 'inline-flex';
            fBtns.style.gap = '6px';

            var fLoadBtn = document.createElement('button');
            fLoadBtn.type = 'button';
            fLoadBtn.className = 'studio-btn is-sm is-primary';
            fLoadBtn.textContent = 'Load Chords';
            fLoadBtn.addEventListener('click', function () {
              pushHistory();
              var prevTonicPc = state.tonicPc;
              var sec = getActiveSectionData();
              sec.chords = (fItem.chords || []).slice();
              sec.chordBeats = sec.chords.map(function () { return 4; });
              state.bpm = fItem.bpm || state.bpm;
              Audio.setBpm(state.bpm);
              selectedProgIndex = 0;
              selectedChordObj = sec.chords.length ? Theory.parseChord(sec.chords[0]) : null;
              if (state.autoKey && sec.chords.length > 0) {
                var detF = Theory.detectKeyFromChords(getActiveChordObjects());
                state.tonicPc = detF.tonicPc;
                state.modeKey = detF.modeKey;
              }
              syncMelodyToSectionHarmony(sec, prevTonicPc, state.tonicPc);
              if (selectedChordObj) playChordObject(selectedChordObj);
              closeDialogEl(dom.projectsDialog);
              saveState();
              renderAll();
              showToast('Loaded starred hit "' + fItem.title + '"!');
            });

            var fDelBtn = document.createElement('button');
            fDelBtn.type = 'button';
            fDelBtn.className = 'studio-btn is-sm is-danger';
            fDelBtn.textContent = 'Unstar';
            fDelBtn.addEventListener('click', function () {
              Cloud.deleteItem('favorite', fItem.id);
              renderVaultModal();
              renderSongsPanel();
              updateCloudStatusBadge();
            });

            fBtns.appendChild(fLoadBtn);
            fBtns.appendChild(fDelBtn);
            fRow.appendChild(fInfo);
            fRow.appendChild(fBtns);
            dom.starredSongsList.appendChild(fRow);
          })(favs[fIdx]);
        }
      }
    }

    // 4. Cloud API & Billing Telemetry panel (#cloud-billing-panel)
    if (dom.cloudBillingPanel) {
      var st = Cloud.getLastStatus() || {};
      var tel = st.telemetry || {};
      var modeLabel = st.mode === 'gcp' ? 'Google Cloud Run + GCS' : 'Local Dev + Vault Sync';
      var costStr = '$' + Number(tel.estimatedCostUsd || 0).toFixed(6) + ' / $' + Number(st.budgetCapUsd || 5).toFixed(2);
      var metrics = [
        { lbl: 'Runtime Mode', val: modeLabel, cls: st.mode === 'gcp' ? 'is-emerald' : 'is-cyan' },
        { lbl: 'GCP Project', val: (st.projectId || 'orbital-fifths-3590') + ' (' + (st.region || 'us-central1') + ')', cls: '' },
        { lbl: 'GCS Vault Bucket', val: 'gs://' + (st.bucket || 'orbital-fifths-3590-vault'), cls: 'is-cyan' },
        { lbl: 'Cloud Billing API', val: (st.billingEnabled ? 'Active ' : 'Linked ') + (st.billingAccountMasked || '••••-0EC81B'), cls: 'is-gold' },
        { lbl: 'Est. API Spend', val: costStr, cls: 'is-emerald' },
        { lbl: 'Vault Storage', val: (st.storageBytes || 0) + ' B (' + vault.songs.length + 'S / ' + vault.progressions.length + 'C / ' + vault.favorites.length + '★)', cls: '' },
        { lbl: 'Vault API Ops', val: (tel.vaultReads || 0) + ' reads • ' + (tel.vaultWrites || 0) + ' writes', cls: '' },
        { lbl: 'Vertex AI Usage', val: (tel.aiCalls || 0) + ' calls • ' + ((tel.promptTokens || 0) + (tel.candidatesTokens || 0)) + ' toks', cls: '' }
      ];
      dom.cloudBillingPanel.innerHTML = '';
      var grid = document.createElement('div');
      grid.className = 'cloud-metric-grid';
      metrics.forEach(function (m) {
        var card = document.createElement('div');
        card.className = 'cloud-metric-card';
        var lEl = document.createElement('span');
        lEl.className = 'cloud-metric-label';
        lEl.textContent = m.lbl;
        var vEl = document.createElement('span');
        vEl.className = 'cloud-metric-val ' + m.cls;
        vEl.textContent = m.val;
        card.appendChild(lEl);
        card.appendChild(vEl);
        grid.appendChild(card);
      });
      dom.cloudBillingPanel.appendChild(grid);
    }
  }

  function openProjectsModal(initialTab) {
    setVaultTab(initialTab || activeVaultTab || 'songs');
    renderVaultModal();
    openDialogEl(dom.projectsDialog);
    if (Cloud && Cloud.fetchCloudStatus) {
      Cloud.fetchCloudStatus().then(function () {
        if (dom.projectsDialog && dom.projectsDialog.open) renderVaultModal();
      });
    }
  }

  function updateExportHubPreview(formatKey) {
    currentExportPreviewFormat = formatKey || currentExportPreviewFormat || 'chordpro';
    if (!dom.exportPreviewPre) return;
    var scope = dom.exportScopeSelect ? dom.exportScopeSelect.value : 'arrangement';
    var payload = buildExportPayload();
    var opts = { scope: scope };

    if (currentExportPreviewFormat === 'chordpro') {
      dom.exportPreviewPre.textContent = Export.renderChordProText(payload, opts);
    } else if (currentExportPreviewFormat === 'abc') {
      dom.exportPreviewPre.textContent = Export.renderAbcNotation(payload, opts);
    } else if (currentExportPreviewFormat === 'musicxml') {
      dom.exportPreviewPre.textContent = Export.renderMusicXml(payload, opts);
    } else if (currentExportPreviewFormat === 'tab') {
      dom.exportPreviewPre.textContent = Export.renderGuitarTabText(payload, opts);
    } else if (currentExportPreviewFormat === 'leadsheet') {
      dom.exportPreviewPre.textContent = Export.renderLeadSheetText(payload);
    } else if (currentExportPreviewFormat === 'markdown') {
      dom.exportPreviewPre.textContent = Export.renderMarkdownSummary(payload, opts);
    } else if (currentExportPreviewFormat === 'json') {
      dom.exportPreviewPre.textContent = JSON.stringify(state, null, 2);
    } else if (currentExportPreviewFormat === 'midi') {
      var midiBytes = Export.buildMidiBytes(payload, opts);
      dom.exportPreviewPre.textContent = '6-Track SMF Format 1 MIDI Ready (' + midiBytes.length + ' bytes, scope: ' + scope + ')\nTrack 0: Tempo & Section Markers\nTrack 1: Upper Chords\nTrack 2: Dedicated Bass (' + (payload.bassFeel || 'root') + ')\nTrack 3: Lead Melody (' + (payload.leadTimbre || 'vocalLead') + ')\nTrack 4: 3rd Vocal Harmony\nTrack 5: Ch 10 GM Drums (' + (payload.groove || 'pop') + ')';
    } else {
      dom.exportPreviewPre.textContent = '44.1 kHz Stereo PCM Audio Export Ready (scope: ' + scope + ', tempo: ' + payload.bpm + ' BPM, groove: ' + payload.groove + ').';
    }
  }

  function openExportHubModal() {
    updateExportHubPreview(currentExportPreviewFormat);
    openDialogEl(dom.exportHubDialog);
  }

  function buildStateSummaryForAi() {
    var sec = getActiveSectionData();
    var preferFlats = Theory.shouldPreferFlats(state.tonicPc, state.modeKey);
    var populated = SECTION_NAMES.filter(function (sn) {
      return state.sections[sn] && state.sections[sn].chords && state.sections[sn].chords.length > 0;
    });
    return {
      title: state.title || 'Untitled Song Sketch',
      tonicPc: state.tonicPc,
      keyName: Theory.getNoteName(state.tonicPc, preferFlats),
      modeKey: state.modeKey,
      bpm: state.bpm,
      activeSection: state.activeSection,
      instrument: state.instrument,
      playStyle: state.playStyle,
      bassFeel: state.bassFeel,
      groove: state.groove,
      drumKit: state.drumKit,
      swing: state.swing,
      leadTimbre: state.leadTimbre,
      harmonyVoice: Boolean(state.harmonyVoice),
      reverbMix: state.reverbMix,
      activeCapo: state.activeCapo || 0,
      extMode: state.extMode,
      muteChords: Boolean(state.muteChords),
      muteBass: Boolean(state.muteBass),
      muteMelody: Boolean(state.muteMelody),
      muteDrums: Boolean(state.muteDrums),
      arrangement: (state.arrangement || []).slice(),
      activeChords: (sec.chords || []).slice(),
      activeChordBeats: getChordBeatsForSection(sec),
      activeMelodyNoteCount: Array.isArray(sec.melodyNotes) ? sec.melodyNotes.length : 0,
      activeLyrics: (sec.lyrics || '').slice(0, 400),
      populatedSections: populated
    };
  }

  function renderNlDirectorStatus(summaryText, appliedChips, resMeta) {
    if (!dom.nlDirectorStatus) return;
    if (!summaryText && (!appliedChips || appliedChips.length === 0)) {
      dom.nlDirectorStatus.innerHTML = '';
      dom.nlDirectorStatus.classList.add('is-empty');
      return;
    }
    dom.nlDirectorStatus.innerHTML = '';
    dom.nlDirectorStatus.classList.remove('is-empty');

    var topRow = document.createElement('div');
    topRow.className = 'nl-status-summary';
    var badge = document.createElement('span');
    badge.className = 'song-badge is-pattern';
    if (resMeta && resMeta.source === 'vertex-ai') {
      badge.textContent = '☁ Vertex AI • ' + (resMeta.model || 'gemini');
    } else if (resMeta && resMeta.source === 'theory-engine') {
      badge.textContent = '☁ Cloud Theory';
    } else if (resMeta && resMeta.source === 'client-theory-engine') {
      badge.textContent = 'Local Theory';
    } else {
      badge.textContent = 'Studio';
    }
    var txtSpan = document.createElement('span');
    txtSpan.textContent = summaryText || 'Updated musical state.';
    topRow.appendChild(badge);
    topRow.appendChild(txtSpan);
    dom.nlDirectorStatus.appendChild(topRow);

    if (appliedChips && appliedChips.length > 0) {
      var listEl = document.createElement('div');
      listEl.className = 'nl-applied-list';
      for (var i = 0; i < appliedChips.length; i++) {
        var chip = document.createElement('span');
        chip.className = 'nl-applied-chip';
        chip.textContent = appliedChips[i];
        listEl.appendChild(chip);
      }
      dom.nlDirectorStatus.appendChild(listEl);
    }
  }

  function applyPlainLanguageModification(mod, resMeta) {
    if (!mod || typeof mod !== 'object') return [];
    pushHistory();
    var applied = [];

    if (mod.targetSection && SECTION_NAMES.indexOf(mod.targetSection) !== -1) {
      if (state.activeSection !== mod.targetSection) {
        state.activeSection = mod.targetSection;
        selectedProgIndex = -1;
        applied.push('Section: ' + mod.targetSection);
      }
    }

    var transposedBySemi = false;
    if (typeof mod.transposeSemitones === 'number' && Number.isFinite(mod.transposeSemitones)) {
      var trDelta = Math.max(-11, Math.min(11, Math.round(mod.transposeSemitones)));
      if (trDelta !== 0) {
        state.tonicPc = Theory.mod12(state.tonicPc + trDelta);
        state.autoKey = false;
        transposeAllSectionsByDelta(trDelta, Theory.shouldPreferFlats(state.tonicPc, state.modeKey));
        transposedBySemi = true;
        applied.push('Transpose: ' + (trDelta > 0 ? '+' : '') + trDelta + ' st');
      }
    }

    if (!transposedBySemi && (typeof mod.tonicPc === 'number' || mod.modeKey)) {
      var prevPc = state.tonicPc;
      var prevMode = state.modeKey;
      var nextPc = typeof mod.tonicPc === 'number' ? Theory.mod12(Math.round(mod.tonicPc)) : prevPc;
      var nextMode = (mod.modeKey && Theory.MODES && Theory.MODES[mod.modeKey]) ? mod.modeKey : prevMode;
      var keyChanged = nextPc !== prevPc || nextMode !== prevMode;
      if (keyChanged) {
        var rawDiff = Theory.mod12(nextPc - prevPc);
        var signedDiff = rawDiff > 6 ? rawDiff - 12 : rawDiff;
        var modeChanged = nextMode !== prevMode;
        state.tonicPc = nextPc;
        state.modeKey = nextMode;
        state.autoKey = false;
        if (!Array.isArray(mod.chords) && !mod.buildFullSongBlueprint) {
          if (modeChanged) {
            var oldKeyInfo = Theory.analyzeWheelForKey(prevPc, prevMode);
            var newKeyInfo = Theory.analyzeWheelForKey(nextPc, nextMode);
            var preferFlatsMode = Theory.shouldPreferFlats(nextPc, nextMode);
            SECTION_NAMES.forEach(function (sn) {
              var sObj = state.sections[sn];
              if (!sObj || !sObj.chords || sObj.chords.length === 0) return;
              sObj.chords = sObj.chords.map(function (sym) {
                var parsedOld = Theory.parseChord(sym);
                if (!parsedOld) return sym;
                var oldIdx = oldKeyInfo.diatonic.findIndex(function (d) { return d.rootPc === parsedOld.rootPc && d.baseQuality === parsedOld.baseQuality; });
                if (oldIdx !== -1 && newKeyInfo.diatonic[oldIdx]) {
                  return newKeyInfo.diatonic[oldIdx].symbol;
                }
                return Theory.transposeChordSymbol(sym, signedDiff, preferFlatsMode);
              });
              if (sObj.melodyNotes && sObj.melodyNotes.length > 0 && Melody && Melody.snapMelodyToKey) {
                var newObjs = sObj.chords.map(function (c) { return Theory.parseChord(c); }).filter(Boolean);
                var trM = Theory.transposeSectionData({ chords: [], chordBeats: [], melodyNotes: sObj.melodyNotes }, signedDiff, preferFlatsMode);
                sObj.melodyNotes = Melody.snapMelodyToKey(trM.melodyNotes || [], newObjs, newKeyInfo, state.octaveShift, getChordBeatsForSection(sObj));
              }
            });
          } else if (signedDiff !== 0) {
            transposeAllSectionsByDelta(signedDiff, Theory.shouldPreferFlats(state.tonicPc, state.modeKey));
          }
        }
        var modeShort = (Theory.MODES && Theory.MODES[state.modeKey] && Theory.MODES[state.modeKey].shortName) || state.modeKey;
        applied.push('Key: ' + Theory.getNoteName(state.tonicPc, Theory.shouldPreferFlats(state.tonicPc, state.modeKey)) + ' ' + modeShort);
      }
    }

    if (mod.buildFullSongBlueprint && Theory.generateFullSongBlueprint) {
      var bpRes = Theory.generateFullSongBlueprint(mod.buildFullSongBlueprint, state.tonicPc, state.modeKey, state.sections, null);
      var bpAnalysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
      SECTION_NAMES.forEach(function (sn) {
        var gSec = bpRes.sections && bpRes.sections[sn];
        if (!gSec || gSec.preserved) return;
        var dstSec = state.sections[sn] || createEmptySectionObj();
        dstSec.chords = gSec.chords.slice();
        dstSec.chordBeats = gSec.chordBeats.slice();
        dstSec.groove = gSec.groove || '';
        dstSec.playStyle = gSec.playStyle || '';
        dstSec.bassFeel = gSec.bassFeel || '';
        dstSec.barsRepeat = gSec.barsRepeat || 1;
        dstSec.harmonyBoost = gSec.harmonyBoost || 'auto';
        var chObjs = dstSec.chords.map(function (c) { return Theory.parseChord(c); }).filter(Boolean);
        dstSec.melodyNotes = Melody.generateMelody(gSec.melodyStyle || 'hitHook', chObjs, bpAnalysis, state.octaveShift, dstSec.chordBeats);
        dstSec.melodyGrid = 8;
        state.sections[sn] = dstSec;
      });
      state.songBlueprintId = bpRes.id;
      if (Array.isArray(bpRes.arrangement) && bpRes.arrangement.length > 0) state.arrangement = bpRes.arrangement.slice();
      if (bpRes.instrument) state.instrument = bpRes.instrument;
      if (bpRes.bpmHint) state.bpm = Audio.setBpm(bpRes.bpmHint);
      applied.push('Blueprint: ' + bpRes.name);
    }

    if (Array.isArray(mod.arrangement) && mod.arrangement.length > 0) {
      var validArr = mod.arrangement.filter(function (nm) { return SECTION_NAMES.indexOf(nm) !== -1; });
      if (validArr.length > 0) {
        state.arrangement = validArr;
        applied.push('Arrangement (' + validArr.length + ' parts)');
      }
    }

    if (mod.extMode && dom.extModeSelect) {
      for (var eo = 0; eo < dom.extModeSelect.options.length; eo++) {
        if (dom.extModeSelect.options[eo].value === mod.extMode) {
          state.extMode = mod.extMode;
          applied.push('Extensions: ' + mod.extMode);
          break;
        }
      }
    }

    var sec = getActiveSectionData();
    ensureSectionBeats(sec);

    if (Array.isArray(mod.chords) && mod.chords.length > 0) {
      var parsedChords = [];
      for (var ci = 0; ci < mod.chords.length; ci++) {
        var sym = String(mod.chords[ci] || '').trim();
        var cp = Theory.parseChord(sym);
        if (!cp && Theory.parseProgressionInput) {
          var romArr = Theory.parseProgressionInput(sym, state.tonicPc, state.modeKey);
          if (romArr && romArr[0]) cp = Theory.parseChord(romArr[0]);
        }
        if (cp) parsedChords.push(cp.normalizedSymbol);
      }
      if (parsedChords.length > 0) {
        sec.chords = parsedChords.slice(0, 12);
        var rawBeats = Array.isArray(mod.chordBeats) ? mod.chordBeats : [];
        sec.chordBeats = sec.chords.map(function (_, idx) {
          var b = Number(rawBeats[idx] || 4);
          return (b === 2 || b === 4 || b === 8) ? b : 4;
        });
        selectedProgIndex = 0;
        selectedChordObj = Theory.parseChord(sec.chords[0]);
        if (!mod.melodyAction && Array.isArray(sec.melodyNotes) && sec.melodyNotes.length > 0 && Melody.snapMelodyToKey) {
          var snapAnalysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
          sec.melodyNotes = Melody.snapMelodyToKey(sec.melodyNotes, getActiveChordObjects(), snapAnalysis, state.octaveShift, getChordBeatsForSection(sec));
        }
        applied.push('Chords: ' + sec.chords.join(' – '));
      }
    }

    if (typeof mod.bpm === 'number' && Number.isFinite(mod.bpm)) {
      var clampedBpm = Audio.setBpm(Math.max(45, Math.min(200, Math.round(mod.bpm))));
      state.bpm = clampedBpm;
      applied.push(clampedBpm + ' BPM');
    }

    if (typeof mod.reverbMix === 'number' && Number.isFinite(mod.reverbMix)) {
      state.reverbMix = Math.max(0, Math.min(1, mod.reverbMix));
      applied.push('Space ' + Math.round(state.reverbMix * 100) + '%');
    }

    if (typeof mod.activeCapo === 'number' && Number.isFinite(mod.activeCapo)) {
      state.activeCapo = Math.max(0, Math.min(9, Math.round(mod.activeCapo)));
      applied.push('Capo ' + state.activeCapo);
    }

    if (mod.instrument && VALID_INSTRUMENTS.indexOf(mod.instrument) !== -1) {
      state.instrument = mod.instrument;
      if (mod.pinSectionStyle) sec.instrument = mod.instrument;
      else sec.instrument = '';
      applied.push('Inst: ' + mod.instrument);
    }

    if (mod.playStyle && VALID_PLAYSTYLES.indexOf(mod.playStyle) !== -1) {
      state.playStyle = mod.playStyle;
      if (mod.pinSectionStyle) sec.playStyle = mod.playStyle;
      else sec.playStyle = '';
      applied.push('Style: ' + mod.playStyle);
    }

    if (mod.bassFeel && VALID_BASSFEELS.indexOf(mod.bassFeel) !== -1) {
      state.bassFeel = mod.bassFeel;
      if (mod.pinSectionStyle) sec.bassFeel = mod.bassFeel;
      else sec.bassFeel = '';
      applied.push('Bass: ' + mod.bassFeel);
    }

    if (mod.leadTimbre && VALID_LEADS.indexOf(mod.leadTimbre) !== -1) {
      state.leadTimbre = mod.leadTimbre;
      applied.push('Lead: ' + mod.leadTimbre);
    }

    ['muteChords', 'muteBass', 'muteMelody', 'muteDrums'].forEach(function (mk) {
      if (typeof mod[mk] === 'boolean') {
        state[mk] = mod[mk];
        applied.push((mod[mk] ? 'Mute ' : 'Unmute ') + mk.replace('mute', ''));
      }
    });

    if (mod.groove && isValidGrooveKey(mod.groove)) {
      state.groove = mod.groove;
      sec.groove = mod.pinSectionStyle ? mod.groove : '';
      sec.useCustomBeat = false;
      if (mod.groove !== 'custom' && Audio.getGroovePreset) {
        var gp = Audio.getGroovePreset(mod.groove);
        if (gp) {
          state.beatPattern = Audio.encodeBeatPattern(gp.grid);
          if (!mod.drumKit && gp.kit) state.drumKit = gp.kit;
          if (typeof mod.swing !== 'number' && typeof gp.swing === 'number') state.swing = gp.swing;
        }
      }
      applied.push('Groove: ' + mod.groove);
    }

    if (mod.drumKit && VALID_DRUM_KITS.indexOf(mod.drumKit) !== -1) {
      state.drumKit = mod.drumKit;
      if (sec.useCustomBeat || mod.pinSectionStyle) sec.drumKit = mod.drumKit;
      applied.push('Kit: ' + mod.drumKit);
    }

    if (typeof mod.swing === 'number' && Number.isFinite(mod.swing)) {
      state.swing = Math.max(0, Math.min(65, Math.round(mod.swing)));
      if (sec.useCustomBeat || mod.pinSectionStyle) sec.swing = state.swing;
      applied.push('Swing: ' + state.swing + '%');
    }

    if (mod.beatGenStyle && Audio && Audio.BEAT_GEN_STYLES) {
      var validBg = Audio.BEAT_GEN_STYLES.some(function (b) { return b.id === mod.beatGenStyle; });
      if (validBg) state.beatGenStyle = mod.beatGenStyle;
    }

    if (mod.beatAction && Audio) {
      var curGrid = getActiveBeatGrid();
      var nextGrid = curGrid;
      if (mod.beatAction === 'spark' && Audio.generateBeat) {
        var bRes = Audio.generateBeat(state.beatGenStyle || 'smartSection', {
          sectionName: state.activeSection,
          bpm: state.bpm,
          chordBeats: getChordBeatsForSection(sec),
          melodyNotes: sec.melodyNotes || [],
          seed: beatGenSeed++
        });
        nextGrid = bRes.grid;
        if (!mod.drumKit && bRes.kit) state.drumKit = bRes.kit;
        if (typeof mod.swing !== 'number' && typeof bRes.swing === 'number') state.swing = bRes.swing;
        applied.push('Beat: ' + (bRes.label || 'Sparked'));
      } else if (mod.beatAction === 'lockToMelody' && Audio.lockBeatToMelody) {
        nextGrid = Audio.lockBeatToMelody(curGrid, sec.melodyNotes || [], getChordBeatsForSection(sec));
        applied.push('Beat locked to melody');
      } else if (mod.beatAction === 'syncopate' && Audio.syncopateBeat) {
        nextGrid = Audio.syncopateBeat(curGrid, ++beatGenSeed);
        applied.push('Beat syncopated');
      } else if (mod.beatAction === 'halfTime' && Audio.toggleHalfDoubleBeat) {
        nextGrid = Audio.toggleHalfDoubleBeat(curGrid);
        applied.push('Beat Half/Double toggled');
      } else if (mod.beatAction === 'mutate' && Audio.mutateBeat) {
        nextGrid = Audio.mutateBeat(curGrid, ++beatGenSeed);
        applied.push('Beat mutated');
      } else if (mod.beatAction === 'clear') {
        nextGrid = [[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]];
        applied.push('Beat cleared');
      }
      state.beatPattern = Audio.encodeBeatPattern ? Audio.encodeBeatPattern(nextGrid) : state.beatPattern;
      if (!mod.groove) state.groove = 'custom';
      if (sec.useCustomBeat) sec.beatPattern = state.beatPattern;
    }

    if (typeof mod.harmonyVoice === 'boolean') {
      state.harmonyVoice = mod.harmonyVoice;
      applied.push(state.harmonyVoice ? '+3rd Harmony ON' : '+3rd Harmony OFF');
    }

    if (typeof mod.lyrics === 'string' && mod.lyrics.trim()) {
      sec.lyrics = mod.lyrics.trim().slice(0, 4000);
      applied.push('Lyrics updated');
    }

    if (typeof mod.title === 'string' && mod.title.trim()) {
      state.title = mod.title.trim().slice(0, 80);
    }

    if (mod.melodyAction && Melody) {
      state.melodyCollapsed = false;
      var mStyle = mod.melodyStyle || (dom.melodyStyleSelect ? dom.melodyStyleSelect.value : 'hitHook');
      if (mod.melodyStyle && dom.melodyStyleSelect) {
        for (var ms = 0; ms < dom.melodyStyleSelect.options.length; ms++) {
          if (dom.melodyStyleSelect.options[ms].value === mod.melodyStyle) {
            dom.melodyStyleSelect.value = mod.melodyStyle;
            break;
          }
        }
      }
      if (mod.melodyAction === 'generate' || mod.melodyAction === 'fromLyrics') {
        if (!sec.chords || sec.chords.length === 0) {
          var pf = Theory.shouldPreferFlats(state.tonicPc, state.modeKey);
          var cNote = function (off, q) { return Theory.getNoteName(state.tonicPc + off, pf) + (q || ''); };
          var isMinSec = state.modeKey === 'minor' || state.modeKey === 'dorian' || state.modeKey === 'phrygian';
          sec.chords = isMinSec ? [cNote(0, 'm'), cNote(8), cNote(5, 'm'), cNote(7)] : [cNote(0), cNote(7), cNote(9, 'm'), cNote(5)];
          sec.chordBeats = [4, 4, 4, 4];
        }
        var chObjsM = getActiveChordObjects();
        var anM = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
        if (mod.melodyAction === 'fromLyrics' && sec.lyrics && Melody.generateMelodyFromLyrics) {
          sec.melodyNotes = Melody.generateMelodyFromLyrics(sec.lyrics.split(/\r?\n/), chObjsM, anM, state.octaveShift, state.lyricBarsPerLine || 1, getChordBeatsForSection(sec));
        } else {
          sec.melodyNotes = Melody.generateMelody(mStyle, chObjsM, anM, state.octaveShift, getChordBeatsForSection(sec));
        }
        sec.melodyGrid = 8;
        applied.push('Melody: ' + mStyle);
      } else if (mod.melodyAction === 'syncopate') {
        var maxSt = Theory.getChordStepLayout(getActiveChordObjects().length, getChordBeatsForSection(sec)).totalEighthSteps;
        sec.melodyNotes = Melody.syncopateMelody(sec.melodyNotes || [], maxSt);
        applied.push('Melody syncopated');
      } else if (mod.melodyAction === 'echo1to3') {
        sec.melodyNotes = Melody.echoMotifBar1To3(sec.melodyNotes || [], getActiveChordObjects(), Theory.analyzeWheelForKey(state.tonicPc, state.modeKey), state.octaveShift, getChordBeatsForSection(sec));
        applied.push('Melody echoed 1->3');
      } else if (mod.melodyAction === 'snapToKey') {
        sec.melodyNotes = Melody.snapMelodyToKey(sec.melodyNotes || [], getActiveChordObjects(), Theory.analyzeWheelForKey(state.tonicPc, state.modeKey), state.octaveShift, getChordBeatsForSection(sec));
        applied.push('Melody snapped to key');
      } else if (mod.melodyAction === 'mutate') {
        sec.melodyNotes = Melody.mutateMelody(sec.melodyNotes || [], getActiveChordObjects(), Theory.analyzeWheelForKey(state.tonicPc, state.modeKey), state.octaveShift, getChordBeatsForSection(sec));
        applied.push('Melody mutated');
      } else if (mod.melodyAction === 'clear') {
        sec.melodyNotes = [];
        applied.push('Melody cleared');
      } else if (mod.melodyAction === 'octaveUp' || mod.melodyAction === 'octaveDown') {
        var octShift = mod.melodyAction === 'octaveUp' ? 12 : -12;
        sec.melodyNotes = (sec.melodyNotes || []).map(function (n) {
          return { step: n.step, midi: Math.max(48, Math.min(84, n.midi + octShift)), len: n.len, vel: n.vel };
        });
        applied.push(octShift > 0 ? 'Melody +1 Oct' : 'Melody -1 Oct');
      }
    }

    var activeChObjs = getActiveChordObjects();
    selectedProgIndex = activeChObjs.length > 0 ? Math.max(0, Math.min(selectedProgIndex, activeChObjs.length - 1)) : -1;
    selectedChordObj = selectedProgIndex >= 0 ? activeChObjs[selectedProgIndex] : null;

    saveState();
    renderAll();

    if (mod.playback === 'stop') {
      Audio.stopLoop();
    } else if (mod.playback === 'playArrangement') {
      toggleLoopPlayback('arrangement', true);
    } else if (mod.playback === 'playLoop') {
      toggleLoopPlayback('loop', true);
    } else if (!Audio.isPlaying() && selectedChordObj) {
      playChordObject(selectedChordObj);
    }

    var finalSummary = mod.summary || (applied.length ? ('Applied: ' + applied.join(', ')) : 'Updated studio parameters.');
    renderNlDirectorStatus(finalSummary, applied, resMeta);
    return applied;
  }

  function runPlainLanguageModify(rawPrompt, fromModal) {
    if (!Cloud || !Cloud.requestAiModify) return;
    if (Audio && Audio.ensureContext) Audio.ensureContext();
    var trimmed = String(rawPrompt || '').trim();
    if (!trimmed) {
      showToast('Describe how you want to modify the music first (e.g. "darker in D minor at 92 BPM").');
      if (dom.nlDirectorInput && !fromModal) dom.nlDirectorInput.focus();
      return;
    }

    renderNlDirectorStatus('Translating plain-language request into music changes…', [], null);
    if (dom.nlDirectorSubmitBtn) {
      dom.nlDirectorSubmitBtn.disabled = true;
      dom.nlDirectorSubmitBtn.textContent = 'Modifying…';
    }
    if (dom.aiDirectModifyBtn) {
      dom.aiDirectModifyBtn.disabled = true;
      dom.aiDirectModifyBtn.textContent = 'Modifying…';
    }

    Cloud.requestAiModify({
      prompt: trimmed,
      stateSummary: buildStateSummaryForAi()
    }).then(function (res) {
      var mod = res && res.modification;
      if (!mod || typeof mod !== 'object') {
        throw new Error('Could not parse musical modifications.');
      }
      if (dom.nlDirectorInput) dom.nlDirectorInput.value = trimmed;
      applyPlainLanguageModification(mod, res);
      if (fromModal && dom.aiCowriteDialog && dom.aiCowriteDialog.open) {
        closeDialogEl(dom.aiCowriteDialog);
      }
      updateCloudStatusBadge();
      showToast(mod.summary || 'Applied Cloud AI musical modifications!');
    }).catch(function (err) {
      showToast(err && err.message ? err.message : 'Cloud AI modification failed.');
    }).finally(function () {
      if (dom.nlDirectorSubmitBtn) {
        dom.nlDirectorSubmitBtn.disabled = false;
        dom.nlDirectorSubmitBtn.textContent = '✨ Modify';
      }
      if (dom.aiDirectModifyBtn) {
        dom.aiDirectModifyBtn.disabled = false;
        dom.aiDirectModifyBtn.textContent = '⚡ Direct Modify';
      }
    });
  }

  function openAiCoWriteModal() {
    openDialogEl(dom.aiCowriteDialog);
  }

  function renderProjectsList() {
    renderVaultModal();
  }

  function updateMicPitchVisual() {
    if (!dom.playablePiano) return;
    var keys = dom.playablePiano.querySelectorAll('.piano-key');
    for (var i = 0; i < keys.length; i++) {
      var m = Number(keys[i].getAttribute('data-midi'));
      keys[i].classList.toggle('is-mic-pitch', liveMicMidi !== null && m === liveMicMidi);
    }
  }

  function stopMicPitchSession() {
    if (Audio.stopMicPitch) Audio.stopMicPitch();
    liveMicMidi = null;
    lastMicRecMidi = null;
    if (dom.micPitchBtn) {
      dom.micPitchBtn.classList.remove('is-active');
      dom.micPitchBtn.textContent = '🎤 Mic';
    }
    if (dom.micNoteReadout) {
      dom.micNoteReadout.textContent = 'Mic Off';
      dom.micNoteReadout.classList.remove('is-live');
    }
    updateMicPitchVisual();
  }

  function toggleMicPitchSession() {
    if (Audio.isMicActive && Audio.isMicActive()) {
      stopMicPitchSession();
      showToast('Mic Pitch Monitor stopped.');
      return;
    }
    if (!Audio.startMicPitch) {
      showToast('Mic Pitch detection unavailable in this browser.');
      return;
    }
    var onPitchFrame = function (info) {
      var preferFlats = Theory.shouldPreferFlats(state.tonicPc, state.modeKey);
      if (info && typeof info.midi === 'number') {
        liveMicMidi = info.midi;
        var noteName = Theory.getNoteName(Theory.mod12(info.midi), preferFlats) + (Math.floor(info.midi / 12) - 1);
        var centsTxt = info.cents ? (' (' + (info.cents > 0 ? '+' : '') + info.cents + '¢)') : '';
        if (dom.micNoteReadout) {
          dom.micNoteReadout.textContent = noteName + centsTxt;
          dom.micNoteReadout.classList.add('is-live');
        }
        updateMicPitchVisual();
        if (state.melodyRec) {
          var now = Date.now();
          if (info.midi !== lastMicRecMidi || (now - lastMicRecTime > 420)) {
            lastMicRecMidi = info.midi;
            lastMicRecTime = now;
            recordNoteToRoll(info.midi);
          }
        }
      } else {
        liveMicMidi = null;
        if (dom.micNoteReadout) {
          dom.micNoteReadout.textContent = 'Listening…';
          dom.micNoteReadout.classList.add('is-live');
        }
        updateMicPitchVisual();
      }
    };

    try {
      var startRes = Audio.startMicPitch(onPitchFrame);
      Promise.resolve(startRes).then(function (ok) {
        if (ok === false) {
          stopMicPitchSession();
          showToast('Microphone unavailable or permission denied.');
          return;
        }
        if (dom.micPitchBtn) {
          dom.micPitchBtn.classList.add('is-active');
          dom.micPitchBtn.textContent = '■ Stop Mic';
        }
        if (dom.micNoteReadout) {
          dom.micNoteReadout.textContent = 'Listening…';
          dom.micNoteReadout.classList.add('is-live');
        }
        showToast('Mic Pitch Monitor active — hum or sing! Turn ● Rec ON to capture notes.');
      }).catch(function () {
        stopMicPitchSession();
        showToast('Microphone permission denied or unavailable.');
      });
    } catch (err) {
      stopMicPitchSession();
      showToast('Microphone unavailable in this environment.');
    }
  }

  function openRecipesModal() {
    if (!dom.recipesList || !dom.recipesDialog) return;
    dom.recipesList.innerHTML = '';
    var recipes = Theory.PROGRESSION_RECIPES || [];
    for (var i = 0; i < recipes.length; i++) {
      (function (rec) {
        var chords = Theory.realizeRecipe(rec.id, state.tonicPc, state.modeKey);
        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'recipe-card';
        var catSpan = document.createElement('span');
        catSpan.className = 'recipe-cat';
        catSpan.textContent = rec.category;
        var nameSpan = document.createElement('span');
        nameSpan.className = 'recipe-name';
        nameSpan.textContent = rec.name + ' (' + rec.numeralsLabel + ')';
        var chordsSpan = document.createElement('span');
        chordsSpan.className = 'recipe-chords';
        chordsSpan.textContent = chords.join('  →  ');
        card.appendChild(catSpan);
        card.appendChild(nameSpan);
        card.appendChild(chordsSpan);
        card.addEventListener('click', function () {
          pushHistory();
          var sec = getActiveSectionData();
          sec.chords = chords.slice();
          sec.chordBeats = sec.chords.map(function () { return 4; });
          if (rec.modeHint && !state.autoKey) {
            state.modeKey = rec.modeHint === 'minor' ? 'minor' : (rec.modeHint === 'mixolydian' ? 'mixolydian' : 'major');
          }
          syncMelodyToSectionHarmony(sec, state.tonicPc, state.tonicPc);
          selectedProgIndex = 0;
          selectedChordObj = Theory.parseChord(chords[0]);
          if (selectedChordObj) playChordObject(selectedChordObj);
          closeDialogEl(dom.recipesDialog);
          showToast('Loaded "' + rec.name + '"');
          saveState();
          renderAll();
        });
        dom.recipesList.appendChild(card);
      })(recipes[i]);
    }
    openDialogEl(dom.recipesDialog);
  }

  function copyShareUrl() {
    var hash = encodeShareHash();
    try {
      global.history.replaceState(null, '', hash);
    } catch (e) {
      global.location.hash = hash;
    }
    var shareUrl = global.location.href;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareUrl).then(function () {
        showToast('Shareable song link copied to clipboard!');
      }).catch(function () {
        showToast('Song link updated in address bar — copy URL to share!');
      });
    } else {
      showToast('Song link updated in address bar — copy URL to share!');
    }
  }

  function populateStaticSelectors() {
    // Key roots C..B
    dom.keyRootSelect.innerHTML = '';
    for (var pc = 0; pc < 12; pc++) {
      var opt = document.createElement('option');
      opt.value = String(pc);
      var sharpName = Theory.getNoteName(pc, false);
      var flatName = Theory.getNoteName(pc, true);
      opt.textContent = sharpName === flatName ? sharpName : sharpName + ' / ' + flatName;
      dom.keyRootSelect.appendChild(opt);
    }

    // Song genres
    var genres = Songs.getGenres();
    dom.genreFilterSelect.innerHTML = '<option value="ALL">All Genres</option>';
    for (var g = 0; g < genres.length; g++) {
      var gOpt = document.createElement('option');
      gOpt.value = genres[g];
      gOpt.textContent = genres[g];
      dom.genreFilterSelect.appendChild(gOpt);
    }
    dom.genreFilterSelect.value = state.filters.genre || 'ALL';
    dom.eraFilterSelect.value = state.filters.era || 'ALL';
    dom.sortOrderSelect.value = state.filters.sortBy || 'popular';
    dom.songSearchInput.value = state.filters.search || '';

    if (dom.songBlueprintSelect && Theory.SONG_BLUEPRINTS) {
      dom.songBlueprintSelect.innerHTML = '';
      Theory.SONG_BLUEPRINTS.forEach(function (bp) {
        var bOpt = document.createElement('option');
        bOpt.value = bp.id;
        bOpt.textContent = bp.name;
        dom.songBlueprintSelect.appendChild(bOpt);
      });
      dom.songBlueprintSelect.value = state.songBlueprintId || 'pop-anthem';
    }
    if (dom.addArrSectionSelect) {
      dom.addArrSectionSelect.innerHTML = '';
      SECTION_NAMES.forEach(function (sn) {
        var ao = document.createElement('option');
        ao.value = sn;
        ao.textContent = sn;
        dom.addArrSectionSelect.appendChild(ao);
      });
    }

    function mirrorSelectOptions(srcSel, dstSel, prefix) {
      if (!srcSel || !dstSel) return;
      dstSel.innerHTML = '';
      for (var oi = 0; oi < srcSel.options.length; oi++) {
        var srcOpt = srcSel.options[oi];
        var cloneOpt = document.createElement('option');
        cloneOpt.value = srcOpt.value;
        cloneOpt.textContent = prefix ? (prefix + srcOpt.textContent) : srcOpt.textContent;
        dstSel.appendChild(cloneOpt);
      }
      dstSel.value = srcSel.value;
    }
    mirrorSelectOptions(dom.instrumentSelect, dom.mobInstrumentSelect, '');
    mirrorSelectOptions(dom.grooveSelect, dom.mobGrooveSelect, '');
    mirrorSelectOptions(dom.playStyleSelect, dom.tempoPlayStyleSelect, '');
    mirrorSelectOptions(dom.bassFeelSelect, dom.tempoBassFeelSelect, '');
    mirrorSelectOptions(dom.drumKitSelect, dom.tempoDrumKitSelect, '');
    mirrorSelectOptions(dom.leadTimbreSelect, dom.tempoLeadTimbreSelect, '');
    mirrorSelectOptions(dom.keyRootSelect, dom.zenKeySelect, '');
  }

  function bindHoldStepper(btn, deltaFn) {
    if (!btn) return;
    var holdDelay = null;
    var repeatId = null;
    var didHoldRepeat = false;

    function clearTimers() {
      if (holdDelay) { clearTimeout(holdDelay); holdDelay = null; }
      if (repeatId) { clearInterval(repeatId); repeatId = null; }
    }

    btn.addEventListener('pointerdown', function (ev) {
      if (ev.button && ev.button !== 0) return;
      clearTimers();
      didHoldRepeat = false;
      holdDelay = setTimeout(function () {
        didHoldRepeat = true;
        deltaFn();
        repeatId = setInterval(deltaFn, 80);
      }, 380);
    });
    btn.addEventListener('pointerup', clearTimers);
    btn.addEventListener('pointercancel', clearTimers);
    btn.addEventListener('pointerleave', clearTimers);
    btn.addEventListener('blur', clearTimers);
    btn.addEventListener('click', function () {
      if (didHoldRepeat) {
        didHoldRepeat = false;
        return;
      }
      deltaFn();
    });
  }

  function bindEvents() {
    dom.songTitleInput.addEventListener('input', function () {
      state.title = dom.songTitleInput.value;
      saveState();
    });

    dom.keyRootSelect.addEventListener('change', function () {
      pushHistory();
      var prevTonicPc = state.tonicPc;
      state.tonicPc = Number(dom.keyRootSelect.value);
      state.autoKey = false;
      syncAllSectionsMelodies(prevTonicPc, state.tonicPc);
      saveState();
      renderAll();
    });

    dom.keyModeSelect.addEventListener('change', function () {
      pushHistory();
      state.modeKey = dom.keyModeSelect.value;
      state.autoKey = false;
      syncAllSectionsMelodies(state.tonicPc, state.tonicPc);
      saveState();
      renderAll();
    });

    dom.autoKeyBtn.addEventListener('click', function () {
      pushHistory();
      state.autoKey = !state.autoKey;
      var prevTonicPc = state.tonicPc;
      if (state.autoKey && getActiveChordObjects().length > 0) {
        var det = Theory.detectKeyFromChords(getActiveChordObjects());
        state.tonicPc = det.tonicPc;
        state.modeKey = det.modeKey;
      }
      syncAllSectionsMelodies(prevTonicPc, state.tonicPc);
      saveState();
      renderAll();
    });

    dom.instrumentSelect.addEventListener('change', function () {
      state.instrument = dom.instrumentSelect.value;
      Audio.setSettings({ instrument: state.instrument });
      saveState();
      syncHeaderControls();
      if (selectedChordObj) playChordObject(selectedChordObj);
    });

    dom.playStyleSelect.addEventListener('change', function () {
      state.playStyle = dom.playStyleSelect.value;
      var sec = getActiveSectionData();
      if (sec && sec.playStyle) sec.playStyle = '';
      Audio.setSettings({ playStyle: state.playStyle });
      saveState();
      syncHeaderControls();
      renderSectionFlowBar();
      if (selectedChordObj) playChordObject(selectedChordObj);
    });

    dom.grooveSelect.addEventListener('change', function () {
      applyGrooveChoice(dom.grooveSelect.value);
    });

    if (dom.beatStudioBtn) {
      dom.beatStudioBtn.addEventListener('click', function () {
        state.activeIntelTab = 'beats';
        saveState();
        renderIntelTabs();
        renderBeatStudioPanel();
        setMobileView('tools');
        if (dom.panelBeats) {
          safeScrollIntoView(dom.panelBeats, 'nearest');
        }
      });
    }
    if (dom.beatPlayOnlyBtn) {
      dom.beatPlayOnlyBtn.addEventListener('click', toggleDrumsOnlyPlayback);
    }
    if (dom.beatFillNowBtn) {
      dom.beatFillNowBtn.addEventListener('click', function () {
        if (Audio.triggerLiveFill) Audio.triggerLiveFill();
      });
    }
    if (dom.drumKitSelect) {
      dom.drumKitSelect.addEventListener('change', function () {
        state.drumKit = dom.drumKitSelect.value;
        Audio.setSettings({ drumKit: state.drumKit });
        saveState();
        syncHeaderControls();
      });
    }
    if (dom.swingSlider) {
      dom.swingSlider.addEventListener('input', function () {
        state.swing = Math.max(0, Math.min(65, Number(dom.swingSlider.value) || 0));
        if (dom.swingReadout) dom.swingReadout.textContent = state.swing + '%';
        Audio.setSettings({ swing: state.swing });
        saveState();
      });
    }
    if (dom.fillFreqSelect) {
      dom.fillFreqSelect.addEventListener('change', function () {
        state.fillFrequency = dom.fillFreqSelect.value;
        Audio.setSettings({ fillFrequency: state.fillFrequency });
        saveState();
      });
    }
    if (dom.beatBankAllBtn) {
      dom.beatBankAllBtn.addEventListener('click', function () {
        state.beatBank = 'all';
        saveState();
        syncHeaderControls();
        renderBeatStudioPanel();
      });
    }
    if (dom.beatBank1Btn) {
      dom.beatBank1Btn.addEventListener('click', function () {
        state.beatBank = '1-8';
        saveState();
        syncHeaderControls();
        renderBeatStudioPanel();
      });
    }
    if (dom.beatBank2Btn) {
      dom.beatBank2Btn.addEventListener('click', function () {
        state.beatBank = '9-16';
        saveState();
        syncHeaderControls();
        renderBeatStudioPanel();
      });
    }
    if (dom.beatGenStyleSelect) {
      dom.beatGenStyleSelect.addEventListener('change', function () {
        state.beatGenStyle = dom.beatGenStyleSelect.value || 'smartSection';
        saveState();
      });
    }
    if (dom.sparkBeatBtn) {
      dom.sparkBeatBtn.addEventListener('click', function () {
        if (!Audio || !Audio.generateBeat) return;
        pushHistory();
        var sec = getActiveSectionData();
        var styleKey = (dom.beatGenStyleSelect && dom.beatGenStyleSelect.value) || state.beatGenStyle || 'smartSection';
        state.beatGenStyle = styleKey;
        var res = Audio.generateBeat(styleKey, {
          sectionName: state.activeSection,
          bpm: state.bpm,
          chordBeats: getChordBeatsForSection(sec),
          melodyNotes: sec ? sec.melodyNotes : [],
          seed: beatGenSeed++
        });
        if (res.kit) state.drumKit = res.kit;
        if (typeof res.swing === 'number') state.swing = res.swing;
        Audio.setSettings({ drumKit: state.drumKit, swing: state.swing });
        commitBeatGrid(res.grid, { skipHistory: true });
        showToast('Sparked ' + res.label + ' beat!');
      });
    }
    if (dom.beatLockMelodyBtn) {
      dom.beatLockMelodyBtn.addEventListener('click', function () {
        if (!Audio || !Audio.lockBeatToMelody) return;
        var sec = getActiveSectionData();
        var nextGrid = Audio.lockBeatToMelody(getActiveBeatGrid(), sec ? sec.melodyNotes : [], getChordBeatsForSection(sec));
        commitBeatGrid(nextGrid);
        showToast((sec && sec.melodyNotes && sec.melodyNotes.length > 0)
          ? 'Locked kick & percussion accents to your Bar 1 melody!'
          : 'Applied tight tresillo-pop pocket (spark a melody to lock hits dynamically)!');
      });
    }
    if (dom.beatSyncopateBtn) {
      dom.beatSyncopateBtn.addEventListener('click', function () {
        if (!Audio || !Audio.syncopateBeat) return;
        var nextGrid = Audio.syncopateBeat(getActiveBeatGrid(), ++beatGenSeed);
        commitBeatGrid(nextGrid);
        showToast('Syncopated kicks & added open-hat lift!');
      });
    }
    if (dom.beatHalftimeBtn) {
      dom.beatHalftimeBtn.addEventListener('click', function () {
        if (!Audio || !Audio.toggleHalfDoubleBeat) return;
        var nextGrid = Audio.toggleHalfDoubleBeat(getActiveBeatGrid());
        commitBeatGrid(nextGrid);
        var isHalf = nextGrid[1][8] > 0 && nextGrid[1][4] === 0;
        showToast(isHalf ? 'Flipped beat to spacious Half-Time (Beat 3 backbeat)!' : 'Flipped beat to driving 2 & 4 pocket!');
      });
    }
    if (dom.beatLoadPresetBtn) {
      dom.beatLoadPresetBtn.addEventListener('click', function () {
        pushHistory();
        var grv = state.groove === 'custom' || state.groove === 'off' || state.groove === 'chordsOnly' ? 'pop' : state.groove;
        state.groove = grv;
        var activeSec = getActiveSectionData();
        if (activeSec && activeSec.useCustomBeat) {
          activeSec.useCustomBeat = false;
          activeSec.beatPattern = '';
          activeSec.groove = '';
        }
        if (Audio.getGroovePreset) {
          var p = Audio.getGroovePreset(grv);
          state.beatPattern = Audio.encodeBeatPattern(p.grid);
          state.swing = typeof p.swing === 'number' ? p.swing : 0;
          if (p.kit) state.drumKit = p.kit;
        }
        Audio.setSettings({ groove: state.groove, drumKit: state.drumKit, swing: state.swing, beatPattern: state.beatPattern });
        saveState();
        syncHeaderControls();
        renderSectionFlowBar();
        renderBeatStudioPanel();
        showToast('Reloaded "' + grv + '" preset pattern');
      });
    }
    if (dom.beatVariationBtn) {
      dom.beatVariationBtn.addEventListener('click', function () {
        var grid = Audio && Audio.mutateBeat
          ? Audio.mutateBeat(getActiveBeatGrid(), ++beatGenSeed)
          : getActiveBeatGrid();
        commitBeatGrid(grid);
        showToast('Mutated beat with fresh kick, ghost snare, hat & percussion accents!');
      });
    }
    if (dom.beatPinSectionBtn) {
      dom.beatPinSectionBtn.addEventListener('click', function () {
        pushHistory();
        var sec = getActiveSectionData();
        sec.useCustomBeat = true;
        sec.groove = 'custom';
        sec.beatPattern = state.beatPattern || Audio.encodeBeatPattern(getActiveBeatGrid());
        sec.drumKit = state.drumKit || 'studio';
        sec.swing = typeof state.swing === 'number' ? state.swing : 0;
        saveState();
        renderAll();
        showToast('Pinned custom 16-step beat + ' + sec.swing + '% swing to ' + state.activeSection + '!');
      });
    }
    if (dom.beatClearBtn) {
      dom.beatClearBtn.addEventListener('click', function () {
        commitBeatGrid([[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]]);
        showToast('Cleared custom beat grid (Ctrl+Z Undo recovers)');
      });
    }

    dom.bassFeelSelect.addEventListener('change', function () {
      state.bassFeel = dom.bassFeelSelect.value;
      var sec = getActiveSectionData();
      if (sec && sec.bassFeel) sec.bassFeel = '';
      Audio.setSettings({ bassFeel: state.bassFeel });
      saveState();
      syncHeaderControls();
      renderSectionFlowBar();
    });

    if (dom.leadTimbreSelect) {
      dom.leadTimbreSelect.addEventListener('change', function () {
        state.leadTimbre = dom.leadTimbreSelect.value;
        Audio.setSettings({ leadTimbre: state.leadTimbre });
        saveState();
      });
    }

    [
      { el: dom.muteChordsBtn, key: 'muteChords', label: 'Chords' },
      { el: dom.muteBassBtn, key: 'muteBass', label: 'Bass' },
      { el: dom.muteMelodyBtn, key: 'muteMelody', label: 'Lead' },
      { el: dom.muteDrumsBtn, key: 'muteDrums', label: 'Drums' }
    ].forEach(function (stem) {
      if (!stem.el) return;
      stem.el.addEventListener('click', function () {
        state[stem.key] = !state[stem.key];
        saveState();
        syncHeaderControls();
        showToast(stem.label + (state[stem.key] ? ' muted' : ' unmuted'));
      });
    });

    if (dom.projectsBtn) {
      dom.projectsBtn.addEventListener('click', function () {
        openProjectsModal('songs');
      });
    }
    if (dom.quickSaveSongBtn) {
      dom.quickSaveSongBtn.addEventListener('click', handleQuickSaveSong);
    }
    if (dom.cloudStatusBtn) {
      dom.cloudStatusBtn.addEventListener('click', function () {
        openProjectsModal('cloud');
      });
    }
    if (dom.closeProjectsBtn) {
      dom.closeProjectsBtn.addEventListener('click', function () {
        closeDialogEl(dom.projectsDialog);
      });
    }
    if (dom.vaultTabSongs) dom.vaultTabSongs.addEventListener('click', function () { setVaultTab('songs'); renderVaultModal(); });
    if (dom.vaultTabProgs) dom.vaultTabProgs.addEventListener('click', function () { setVaultTab('progs'); renderVaultModal(); });
    if (dom.vaultTabFavs) dom.vaultTabFavs.addEventListener('click', function () { setVaultTab('favs'); renderVaultModal(); });
    if (dom.vaultTabCloud) dom.vaultTabCloud.addEventListener('click', function () { setVaultTab('cloud'); renderVaultModal(); });
    if (dom.vaultSyncNowBtn) {
      dom.vaultSyncNowBtn.addEventListener('click', function () {
        if (!Cloud) return;
        if (dom.vaultWorkspaceInput) Cloud.setWorkspace(dom.vaultWorkspaceInput.value);
        dom.vaultSyncNowBtn.disabled = true;
        dom.vaultSyncNowBtn.textContent = 'Syncing...';
        Cloud.syncVault().then(function () {
          return Cloud.fetchCloudStatus();
        }).then(function () {
          renderVaultModal();
          updateCloudStatusBadge();
          showToast('Synced Vault with workspace "' + Cloud.getWorkspace() + '"!');
        }).catch(function () {
          showToast('Saved locally (cloud API unreachable).');
        }).finally(function () {
          dom.vaultSyncNowBtn.disabled = false;
          dom.vaultSyncNowBtn.textContent = '↻ Sync Cloud';
        });
      });
    }
    if (dom.saveProjectBtn) {
      dom.saveProjectBtn.addEventListener('click', handleQuickSaveSong);
    }
    if (dom.exportJsonBtn) {
      dom.exportJsonBtn.addEventListener('click', function () {
        var jsonStr = JSON.stringify(state, null, 2);
        var blob = new Blob([jsonStr], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var slug = String(state.title || 'orbital-fifths-project').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'orbital-fifths-project';
        var a = document.createElement('a');
        a.href = url;
        a.download = slug + '.orbital.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        showToast('Downloaded JSON project backup!');
      });
    }
    if (dom.importJsonBtn && dom.importJsonInput) {
      dom.importJsonBtn.addEventListener('click', function () {
        dom.importJsonInput.click();
      });
      dom.importJsonInput.addEventListener('change', function () {
        var file = dom.importJsonInput.files && dom.importJsonInput.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          try {
            var parsed = JSON.parse(String(reader.result || '{}'));
            var candidate = parsed && parsed.sections ? parsed : (parsed && parsed.data && parsed.data.sections ? parsed.data : null);
            if (!candidate) {
              showToast('Invalid project JSON file (missing sections).');
              return;
            }
            closeDialogEl(dom.projectsDialog);
            applyLoadedProjectState(candidate, 'Imported "' + (candidate.title || file.name) + '"!');
          } catch (err) {
            showToast('Could not parse JSON project file.');
          } finally {
            dom.importJsonInput.value = '';
          }
        };
        reader.readAsText(file);
      });
    }

    if (dom.tooltipsToggleBtn) {
      dom.tooltipsToggleBtn.addEventListener('click', function () {
        state.tooltipsEnabled = state.tooltipsEnabled === false;
        if (!state.tooltipsEnabled) hideTheoryTooltip();
        saveState();
        syncHeaderControls();
        showToast(state.tooltipsEnabled ? 'Music Theory & Suggestion Tooltips ON' : 'Hover Tooltips paused');
      });
    }
    if (dom.songBuilderBtn) {
      dom.songBuilderBtn.addEventListener('click', function () {
        state.activeIntelTab = 'song';
        saveState();
        renderIntelTabs();
        renderSongBuilderPanel();
        setMobileView('tools');
        if (dom.panelSongBuilder) {
          safeScrollIntoView(dom.panelSongBuilder, 'nearest');
        }
      });
    }
    if (dom.songBlueprintSelect) {
      dom.songBlueprintSelect.addEventListener('change', function () {
        state.songBlueprintId = dom.songBlueprintSelect.value;
        saveState();
      });
    }
    if (dom.applyBlueprintBtn) {
      dom.applyBlueprintBtn.addEventListener('click', function () {
        applySongBlueprint(dom.songBlueprintSelect ? dom.songBlueprintSelect.value : state.songBlueprintId, false);
      });
    }
    if (dom.fillMissingSectionsBtn) {
      dom.fillMissingSectionsBtn.addEventListener('click', function () {
        applySongBlueprint(dom.songBlueprintSelect ? dom.songBlueprintSelect.value : state.songBlueprintId, true);
      });
    }
    if (dom.builderPlaySongBtn) {
      dom.builderPlaySongBtn.addEventListener('click', function () {
        toggleLoopPlayback('arrangement');
      });
    }

    if (dom.fontScaleBtn) {
      dom.fontScaleBtn.addEventListener('click', function () {
        var order = ['md', 'lg', 'xl'];
        var idx = order.indexOf(state.fontScale || 'md');
        state.fontScale = order[(idx + 1) % order.length];
        saveState();
        syncHeaderControls();
        var label = state.fontScale === 'xl' ? 'Extra Large' : state.fontScale === 'lg' ? 'Large' : 'Standard';
        showToast('UI Text Size: ' + label);
      });
    }

    if (dom.audioVisualizer) {
      dom.audioVisualizer.addEventListener('click', function () {
        var vOrder = ['spectrum', 'chroma', 'scope'];
        var vIdx = vOrder.indexOf(state.vizMode || 'spectrum');
        state.vizMode = vOrder[(vIdx + 1) % vOrder.length];
        saveState();
        syncHeaderControls();
        var vLabel = state.vizMode === 'chroma' ? '12-Note Pitch Chroma' : state.vizMode === 'scope' ? 'Studio Oscilloscope' : 'Spectrum + Waveform';
        showToast('Visualizer Mode: ' + vLabel);
      });
      dom.audioVisualizer.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          dom.audioVisualizer.click();
        }
      });
    }

    function handleTapTempoTrigger() {
      var tapped = Audio.tapTempo();
      if (tapped) {
        applyBpmValue(tapped, 'Tap Tempo: ' + tapped + ' BPM');
      } else {
        showToast('Keep tapping in rhythm to set BPM...');
      }
    }

    bindHoldStepper(dom.bpmDownBtn, function () { applyBpmValue((state.bpm || 100) - 2); });
    bindHoldStepper(dom.bpmUpBtn, function () { applyBpmValue((state.bpm || 100) + 2); });
    bindHoldStepper(dom.mobBpmDownBtn, function () { applyBpmValue((state.bpm || 100) - 1); });
    bindHoldStepper(dom.mobBpmUpBtn, function () { applyBpmValue((state.bpm || 100) + 1); });
    bindHoldStepper(dom.tempoMinus5Btn, function () { applyBpmValue((state.bpm || 100) - 5); });
    bindHoldStepper(dom.tempoMinus1Btn, function () { applyBpmValue((state.bpm || 100) - 1); });
    bindHoldStepper(dom.tempoPlus1Btn, function () { applyBpmValue((state.bpm || 100) + 1); });
    bindHoldStepper(dom.tempoPlus5Btn, function () { applyBpmValue((state.bpm || 100) + 5); });

    if (dom.bpmReadout) dom.bpmReadout.addEventListener('click', openTempoDialog);
    if (dom.mobBpmPillBtn) dom.mobBpmPillBtn.addEventListener('click', openTempoDialog);
    if (dom.mobSoundSheetBtn) dom.mobSoundSheetBtn.addEventListener('click', openTempoDialog);
    if (dom.closeTempoDialogBtn) {
      dom.closeTempoDialogBtn.addEventListener('click', function () {
        closeDialogEl(dom.tempoDialog);
      });
    }
    if (dom.mobTapTempoBtn) dom.mobTapTempoBtn.addEventListener('click', handleTapTempoTrigger);
    if (dom.tempoTapPadBtn) dom.tempoTapPadBtn.addEventListener('click', handleTapTempoTrigger);

    if (dom.tempoNumberInput) {
      dom.tempoNumberInput.addEventListener('input', function () {
        var typed = Number(dom.tempoNumberInput.value);
        if (Number.isFinite(typed) && typed >= 45 && typed <= 200) {
          applyBpmValue(typed);
        }
      });
      dom.tempoNumberInput.addEventListener('change', function () {
        var committed = applyBpmValue(dom.tempoNumberInput.value);
        dom.tempoNumberInput.value = String(committed);
      });
      dom.tempoNumberInput.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          var committed = applyBpmValue(dom.tempoNumberInput.value);
          dom.tempoNumberInput.value = String(committed);
          dom.tempoNumberInput.blur();
        }
      });
    }
    if (dom.tempoModalSlider) {
      dom.tempoModalSlider.addEventListener('input', function () {
        applyBpmValue(dom.tempoModalSlider.value);
      });
    }
    if (dom.tempoHalfBtn) {
      dom.tempoHalfBtn.addEventListener('click', function () {
        var halved = applyBpmValue(Math.round((state.bpm || 100) / 2));
        showToast('Half-time tempo: ' + halved + ' BPM');
      });
    }
    if (dom.tempoDoubleBtn) {
      dom.tempoDoubleBtn.addEventListener('click', function () {
        var doubled = applyBpmValue(Math.round((state.bpm || 100) * 2));
        showToast('Double-time tempo: ' + doubled + ' BPM');
      });
    }
    if (dom.tempoPresetsGrid) {
      dom.tempoPresetsGrid.addEventListener('click', function (ev) {
        var chip = ev.target && ev.target.closest ? ev.target.closest('.tempo-preset-chip') : null;
        if (!chip) return;
        var targetBpm = Number(chip.getAttribute('data-bpm'));
        if (Number.isFinite(targetBpm)) {
          applyBpmValue(targetBpm, 'Tempo set to ' + targetBpm + ' BPM');
        }
      });
    }

    if (dom.mobBeatJumpBtn) {
      dom.mobBeatJumpBtn.addEventListener('click', function () {
        state.activeIntelTab = 'beats';
        saveState();
        renderIntelTabs();
        renderBeatStudioPanel();
        setMobileView('tools');
      });
    }
    if (dom.mobInstrumentSelect) {
      dom.mobInstrumentSelect.addEventListener('change', function () {
        state.instrument = dom.mobInstrumentSelect.value;
        saveState();
        syncHeaderControls();
        if (selectedChordObj) playChordObject(selectedChordObj);
      });
    }
    if (dom.mobGrooveSelect) {
      dom.mobGrooveSelect.addEventListener('change', function () {
        applyGrooveChoice(dom.mobGrooveSelect.value);
      });
    }
    if (dom.tempoPlayStyleSelect) {
      dom.tempoPlayStyleSelect.addEventListener('change', function () {
        state.playStyle = dom.tempoPlayStyleSelect.value;
        var sec = getActiveSectionData();
        if (sec && sec.playStyle) sec.playStyle = '';
        saveState();
        syncHeaderControls();
        renderSectionFlowBar();
        zenStageDirty = true;
        if (mobileView === 'zen') renderZenStage();
        if (selectedChordObj) playChordObject(selectedChordObj);
      });
    }
    if (dom.tempoBassFeelSelect) {
      dom.tempoBassFeelSelect.addEventListener('change', function () {
        state.bassFeel = dom.tempoBassFeelSelect.value;
        var sec = getActiveSectionData();
        if (sec && sec.bassFeel) sec.bassFeel = '';
        saveState();
        syncHeaderControls();
        renderSectionFlowBar();
        zenStageDirty = true;
      });
    }
    if (dom.tempoDrumKitSelect) {
      dom.tempoDrumKitSelect.addEventListener('change', function () {
        state.drumKit = dom.tempoDrumKitSelect.value;
        saveState();
        syncHeaderControls();
        zenStageDirty = true;
      });
    }
    if (dom.tempoLeadTimbreSelect) {
      dom.tempoLeadTimbreSelect.addEventListener('change', function () {
        state.leadTimbre = dom.tempoLeadTimbreSelect.value;
        saveState();
        syncHeaderControls();
        zenStageDirty = true;
      });
    }
    if (dom.tempoSwingSlider) {
      dom.tempoSwingSlider.addEventListener('input', function () {
        state.swing = Math.max(0, Math.min(65, Number(dom.tempoSwingSlider.value) || 0));
        saveState();
        syncHeaderControls();
        zenStageDirty = true;
      });
    }
    if (dom.tempoReverbSlider) {
      dom.tempoReverbSlider.addEventListener('input', function () {
        state.reverbMix = Number(dom.tempoReverbSlider.value) / 100;
        saveState();
        syncHeaderControls();
        zenStageDirty = true;
      });
    }
    [
      { el: dom.tempoMuteChordsBtn, key: 'muteChords', label: 'Chords' },
      { el: dom.tempoMuteBassBtn, key: 'muteBass', label: 'Bass' },
      { el: dom.tempoMuteMelodyBtn, key: 'muteMelody', label: 'Lead' },
      { el: dom.tempoMuteDrumsBtn, key: 'muteDrums', label: 'Drums' }
    ].forEach(function (stem) {
      if (!stem.el) return;
      stem.el.addEventListener('click', function () {
        state[stem.key] = !state[stem.key];
        saveState();
        syncHeaderControls();
        zenStageDirty = true;
        showToast(stem.label + (state[stem.key] ? ' muted' : ' unmuted'));
      });
    });

    dom.mobileDrawerBtn.addEventListener('click', function () {
      var open = dom.headerDrawer.classList.toggle('is-open');
      dom.mobileDrawerBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    dom.helpGuideBtn.addEventListener('click', function () {
      openDialogEl(dom.guideDialog);
    });
    dom.closeGuideBtn.addEventListener('click', function () {
      closeDialogEl(dom.guideDialog);
    });

    dom.shareSongBtn.addEventListener('click', copyShareUrl);

    dom.bpmSlider.addEventListener('input', function () {
      applyBpmValue(dom.bpmSlider.value);
    });

    dom.tapTempoBtn.addEventListener('click', handleTapTempoTrigger);

    function applyVolumePercent(pct) {
      var clamped = Math.max(0, Math.min(1, Number(pct) / 100));
      state.volume = Number.isFinite(clamped) ? clamped : 0.85;
      if (Audio && Audio.setVolume) Audio.setVolume(state.volume);
      saveState();
      syncHeaderControls();
    }
    if (dom.volumeSlider) {
      dom.volumeSlider.addEventListener('input', function () {
        applyVolumePercent(dom.volumeSlider.value);
      });
    }
    if (dom.tempoVolumeSlider) {
      dom.tempoVolumeSlider.addEventListener('input', function () {
        applyVolumePercent(dom.tempoVolumeSlider.value);
      });
    }
    if (dom.audioUnlockBtn) {
      dom.audioUnlockBtn.addEventListener('click', function () {
        var didUnmute = false;
        if (state.muteChords) {
          state.muteChords = false;
          didUnmute = true;
        }
        if (typeof state.volume === 'number' && state.volume <= 0.01) {
          state.volume = 0.85;
          if (Audio && Audio.setVolume) Audio.setVolume(0.85);
          didUnmute = true;
        }
        saveState();
        syncHeaderControls();
        if (Audio && Audio.unlockAudio) {
          Audio.unlockAudio().then(function () {
            if (!Audio.isPlaying() && selectedChordObj) playChordObject(selectedChordObj);
            showToast(didUnmute ? 'Audio enabled & Chords unmuted!' : 'Studio audio enabled!');
          });
        }
      });
    }

    if (dom.reverbSlider) {
      dom.reverbSlider.addEventListener('input', function () {
        state.reverbMix = Number(dom.reverbSlider.value) / 100;
        saveState();
        syncHeaderControls();
      });
    }

    dom.modeBuildBtn.addEventListener('click', function () {
      state.buildMode = 'build';
      saveState();
      syncHeaderControls();
    });

    dom.modeAuditionBtn.addEventListener('click', function () {
      state.buildMode = 'audition';
      saveState();
      syncHeaderControls();
    });

    dom.voiceLeadingBtn.addEventListener('click', function () {
      state.smartVoiceLeading = !state.smartVoiceLeading;
      saveState();
      renderAll();
    });

    dom.extModeSelect.addEventListener('change', function () {
      state.extMode = dom.extModeSelect.value;
      saveState();
      renderAll();
    });

    dom.playLoopBtn.addEventListener('click', function () {
      toggleLoopPlayback('loop');
    });

    dom.playArrangementBtn.addEventListener('click', function () {
      toggleLoopPlayback('arrangement');
    });

    dom.suggestSectionBtn.addEventListener('click', function () {
      pushHistory();
      var sec = getActiveSectionData();
      var res = Theory.suggestSectionVariation(state.sections, state.tonicPc, state.modeKey, state.activeSection, sectionVariationCount);
      sectionVariationCount++;
      sec.chords = res.chords.slice();
      sec.chordBeats = (Array.isArray(res.beats) && res.beats.length === sec.chords.length)
        ? res.beats.slice()
        : sec.chords.map(function () { return 4; });
      var newObjs = getActiveChordObjects();
      if (sec.melodyNotes && sec.melodyNotes.length > 0 && Melody && Melody.snapMelodyToKey) {
        sec.melodyNotes = Melody.snapMelodyToKey(sec.melodyNotes, newObjs, Theory.analyzeWheelForKey(state.tonicPc, state.modeKey), state.octaveShift, getChordBeatsForSection(sec));
      }
      selectedProgIndex = 0;
      selectedChordObj = newObjs[0] || Theory.parseChord(sec.chords[0]);
      if (selectedChordObj) playChordObject(selectedChordObj);
      showToast(state.activeSection + ': ' + res.name + ' — ' + res.reason);
      saveState();
      renderAll();
    });

    if (dom.saveProgBtn) {
      dom.saveProgBtn.addEventListener('click', handleSaveProgression);
    }
    if (dom.toggleArcVizBtn) {
      dom.toggleArcVizBtn.addEventListener('click', function () {
        state.showArcViz = state.showArcViz === false;
        saveState();
        syncHeaderControls();
        renderHarmonicArcPanel();
      });
    }
    if (dom.modulateBtn) {
      dom.modulateBtn.addEventListener('click', openModulateModal);
    }
    if (dom.closeModulateBtn) {
      dom.closeModulateBtn.addEventListener('click', function () {
        closeDialogEl(dom.modulateDialog);
      });
    }
    if (dom.copySectionBtn) {
      dom.copySectionBtn.addEventListener('click', openCopySectionModal);
    }
    if (dom.closeCopySectionBtn) {
      dom.closeCopySectionBtn.addEventListener('click', function () {
        closeDialogEl(dom.copySectionDialog);
      });
    }
    if (dom.quickChordApplyBtn) {
      dom.quickChordApplyBtn.addEventListener('click', handleQuickChordLoad);
    }
    if (dom.quickChordInput) {
      dom.quickChordInput.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          handleQuickChordLoad();
        }
      });
    }

    if (dom.quickSearchJumpBtn) {
      dom.quickSearchJumpBtn.addEventListener('click', function () {
        state.activeIntelTab = 'songs';
        renderIntelTabs();
        setMobileView('songs');
        if (dom.songSearchInput) {
          dom.songSearchInput.focus();
          dom.songSearchInput.select();
          safeScrollIntoView(dom.songSearchInput, 'center');
        }
      });
    }

    dom.recipesBtn.addEventListener('click', openRecipesModal);
    dom.closeRecipesBtn.addEventListener('click', function () {
      closeDialogEl(dom.recipesDialog);
    });

    dom.transposeDownBtn.addEventListener('click', function () {
      transposeActiveSection(-1);
    });
    dom.transposeUpBtn.addEventListener('click', function () {
      transposeActiveSection(1);
    });

    dom.undoChordBtn.addEventListener('click', undoAction);
    dom.redoBtn.addEventListener('click', redoAction);

    dom.clearComboBtn.addEventListener('click', clearActiveChords);
    if (dom.clearSectionBtn) {
      dom.clearSectionBtn.addEventListener('click', function () {
        clearSectionByName(state.activeSection);
      });
    }
    if (dom.clearAllBtn) {
      dom.clearAllBtn.addEventListener('click', clearAllSections);
    }
    if (dom.builderClearAllBtn) {
      dom.builderClearAllBtn.addEventListener('click', clearAllSections);
    }
    if (dom.quickChordInput) {
      dom.quickChordInput.addEventListener('input', syncClearButtonStates);
    }
    if (dom.quickChordClearBtn) {
      dom.quickChordClearBtn.addEventListener('click', function () {
        if (dom.quickChordInput) {
          dom.quickChordInput.value = '';
          syncClearButtonStates();
          dom.quickChordInput.focus();
        }
      });
    }
    if (dom.nlDirectorInput) {
      dom.nlDirectorInput.addEventListener('input', syncClearButtonStates);
    }
    if (dom.nlDirectorClearBtn) {
      dom.nlDirectorClearBtn.addEventListener('click', function () {
        if (dom.nlDirectorInput) {
          dom.nlDirectorInput.value = '';
          renderNlDirectorStatus('', [], null);
          syncClearButtonStates();
          dom.nlDirectorInput.focus();
        }
      });
    }
    if (dom.resetSongFiltersBtn) {
      dom.resetSongFiltersBtn.addEventListener('click', resetAllSongFilters);
    }
    if (dom.clearLyricsBtn) {
      dom.clearLyricsBtn.addEventListener('click', function () {
        var sec = getActiveSectionData();
        if (!sec.lyrics || !sec.lyrics.trim()) return;
        pushHistory();
        sec.lyrics = '';
        if (dom.lyricEditor) dom.lyricEditor.value = '';
        saveState();
        renderAll();
        showToast('Cleared lyrics in ' + state.activeSection + ' (Undo restores)');
      });
    }
    if (dom.clearArrBtn) {
      dom.clearArrBtn.addEventListener('click', function () {
        pushHistory();
        state.arrangement = [state.activeSection || 'Verse'];
        saveState();
        renderAll();
        showToast('Reset arrangement timeline to ' + state.arrangement[0] + ' (Undo restores)');
      });
    }
    if (dom.clearMelodyBarBtn) {
      dom.clearMelodyBarBtn.addEventListener('click', function () {
        var sec = getActiveSectionData();
        var chordObjs = getActiveChordObjects();
        var layout = Theory.getChordStepLayout(chordObjs.length, getChordBeatsForSection(sec));
        if (state.melodyBarView === 'all' || !layout.items || layout.items.length === 0) return;
        var bIdx = Math.max(0, Math.min(layout.items.length - 1, Number(state.melodyBarView) || 0));
        var bs = layout.items[bIdx].startEighth;
        var be = bs + layout.items[bIdx].eighthSteps;
        pushHistory();
        var nextNotes = [];
        (sec.melodyNotes || []).forEach(function (n) {
          if (n.step >= bs && n.step < be) return;
          var noteEnd = n.step + Math.max(1, n.len || 1);
          if (n.step < bs && noteEnd > bs) {
            nextNotes.push(Object.assign({}, n, { len: bs - n.step }));
          } else {
            nextNotes.push(n);
          }
        });
        sec.melodyNotes = nextNotes;
        saveState();
        renderMelodyStudio();
        if (state.activeIntelTab === 'lyrics') renderLyricsAndArrangementPanel();
        showToast('Cleared Bar ' + (bIdx + 1) + ' melody notes (Undo restores)');
      });
    }

    if (dom.leftyGuitarBtn) {
      dom.leftyGuitarBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        state.leftHandedGuitar = !state.leftHandedGuitar;
        saveState();
        syncHeaderControls();
        renderVoicingsPanel();
        showToast(state.leftHandedGuitar ? 'Guitar diagrams flipped for Left-Handed play' : 'Guitar diagrams set to Right-Handed');
      });
    }
    if (dom.guitarShapePrevBtn) {
      dom.guitarShapePrevBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        state.guitarShapeIdx = (state.guitarShapeIdx || 0) - 1;
        saveState();
        renderVoicingsPanel();
      });
    }
    if (dom.guitarShapeNextBtn) {
      dom.guitarShapeNextBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        state.guitarShapeIdx = (state.guitarShapeIdx || 0) + 1;
        saveState();
        renderVoicingsPanel();
      });
    }

    if (dom.fretboardModeBtn) {
      dom.fretboardModeBtn.addEventListener('click', function () {
        var order = ['full', 'voicing', 'arpeggio', 'hookBox'];
        var cur = state.fretboardLens || (state.fretboardFullScale === false ? 'hookBox' : 'full');
        var next = order[(order.indexOf(cur) + 1) % order.length];
        state.fretboardLens = next;
        state.fretboardFullScale = (next === 'full');
        stopNeckDemo();
        saveState();
        syncHeaderControls();
        renderVoicingsPanel();
      });
    }
    if (dom.fretboardLabelBtn) {
      dom.fretboardLabelBtn.addEventListener('click', function () {
        state.fretboardLabels = state.fretboardLabels === 'intervals' ? 'notes' : 'intervals';
        saveState();
        syncHeaderControls();
        renderVoicingsPanel();
      });
    }
    [
      { el: dom.lensVoicingBtn, lens: 'voicing' },
      { el: dom.lensArpBtn, lens: 'arpeggio' },
      { el: dom.lensHookBtn, lens: 'hookBox' },
      { el: dom.lensFullBtn, lens: 'full' }
    ].forEach(function (item) {
      if (!item.el) return;
      item.el.addEventListener('click', function () {
        state.fretboardLens = item.lens;
        state.fretboardFullScale = (item.lens === 'full');
        stopNeckDemo();
        saveState();
        syncHeaderControls();
        renderVoicingsPanel();
      });
    });
    if (dom.fretboardPlayArpBtn) {
      dom.fretboardPlayArpBtn.addEventListener('click', function () {
        startNeckDemo('arp');
      });
    }
    if (dom.fretboardPlayHookBtn) {
      dom.fretboardPlayHookBtn.addEventListener('click', function () {
        startNeckDemo('hook');
      });
    }

    // Clickable Voicing Diagrams
    dom.pianoDiagramBox.addEventListener('click', function () {
      var chordObjs = getActiveChordObjects();
      var target = selectedChordObj || (chordObjs.length ? chordObjs[chordObjs.length - 1] : Theory.parseChord('C'));
      if (target) playChordObject(target);
    });
    dom.guitarDiagramBox.addEventListener('click', function () {
      var chordObjs = getActiveChordObjects();
      var target = selectedChordObj || (chordObjs.length ? chordObjs[chordObjs.length - 1] : Theory.parseChord('C'));
      if (!target) return;
      var preferFlats = Theory.shouldPreferFlats(state.tonicPc, state.modeKey);
      var capo = Math.max(0, Number(state.activeCapo || 0));
      var gChord = target;
      if (capo > 0) {
        var sSym = Theory.transposeChordSymbol(target.symbol, -capo, preferFlats);
        var pShape = Theory.parseChord(sSym);
        if (pShape) gChord = pShape;
      }
      var voicings = Theory.getGuitarVoicings ? Theory.getGuitarVoicings(gChord) : [Theory.getGuitarDiagram(gChord)];
      var vLen = Math.max(1, voicings.length);
      var vIdx = (((state.guitarShapeIdx || 0) % vLen) + vLen) % vLen;
      var diag = voicings[vIdx] || Theory.getGuitarDiagram(gChord);
      var OPEN_MIDI = [40, 45, 50, 55, 59, 64];
      var strumMidis = [];
      for (var s = 0; s < 6; s++) {
        if (diag && diag.frets && diag.frets[s] >= 0) {
          strumMidis.push(OPEN_MIDI[s] + diag.frets[s] + capo);
        }
      }
      if (strumMidis.length > 0 && Audio.playGuitarPluck) {
        if (Audio.ensureContext) Audio.ensureContext();
        strumMidis.forEach(function (m, idx) {
          Audio.playGuitarPluck(m, 1.35, 0.72, idx * 0.028);
        });
      } else {
        var voicing = Theory.getVoicingMidi(target, lastVoicingUpper, state.smartVoiceLeading);
        Audio.playChord(voicing.all, { instrument: 'guitar', playStyle: 'strum' });
      }
    });

    if (dom.panelVoicings) {
      dom.panelVoicings.addEventListener('pointerdown', function () {
        isPointerActiveInVoicings = true;
      });
      var clearVoicingPtr = function () { isPointerActiveInVoicings = false; };
      dom.panelVoicings.addEventListener('pointerup', clearVoicingPtr);
      dom.panelVoicings.addEventListener('pointercancel', clearVoicingPtr);
    }

    [dom.pianoDiagramBox, dom.guitarDiagramBox].forEach(function (boxEl) {
      if (!boxEl) return;
      boxEl.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          ev.stopPropagation();
          boxEl.click();
        }
      });
    });

    bindTablistArrowNav(dom.sectionTabs);
    bindTablistArrowNav(dom.intelTabSongs && dom.intelTabSongs.parentElement);
    bindTablistArrowNav(dom.vaultTabSongs && dom.vaultTabSongs.parentElement);

    // Intel Tabs
    dom.intelTabSongs.addEventListener('click', function () {
      state.activeIntelTab = 'songs';
      saveState();
      renderIntelTabs();
      if (global.innerWidth && global.innerWidth <= 860) setMobileView('songs');
    });
    if (dom.intelTabSong) {
      dom.intelTabSong.addEventListener('click', function () {
        state.activeIntelTab = 'song';
        lastMobileToolsTab = 'song';
        saveState();
        renderIntelTabs();
        renderSongBuilderPanel();
        if (global.innerWidth && global.innerWidth <= 860) setMobileView('tools');
      });
    }
    dom.intelTabVoicings.addEventListener('click', function () {
      state.activeIntelTab = 'voicings';
      lastMobileToolsTab = 'voicings';
      saveState();
      renderIntelTabs();
      renderVoicingsPanel();
      if (global.innerWidth && global.innerWidth <= 860) setMobileView('tools');
    });
    dom.intelTabLyrics.addEventListener('click', function () {
      state.activeIntelTab = 'lyrics';
      lastMobileToolsTab = 'lyrics';
      saveState();
      renderIntelTabs();
      renderLyricsAndArrangementPanel();
      if (global.innerWidth && global.innerWidth <= 860) setMobileView('tools');
    });
    if (dom.intelTabBeats) {
      dom.intelTabBeats.addEventListener('click', function () {
        state.activeIntelTab = 'beats';
        lastMobileToolsTab = 'beats';
        saveState();
        renderIntelTabs();
        renderBeatStudioPanel();
        if (global.innerWidth && global.innerWidth <= 860) setMobileView('tools');
      });
    }

    // Song Filters
    dom.matchPatternBtn.addEventListener('click', function () {
      state.filters.exactKeyOnly = false;
      saveState();
      renderAll();
    });
    dom.matchExactBtn.addEventListener('click', function () {
      state.filters.exactKeyOnly = true;
      saveState();
      renderAll();
    });
    dom.posAnyBtn.addEventListener('click', function () {
      state.filters.prefixOnly = false;
      saveState();
      renderAll();
    });
    dom.posStartBtn.addEventListener('click', function () {
      state.filters.prefixOnly = true;
      saveState();
      renderAll();
    });
    dom.genreFilterSelect.addEventListener('change', function () {
      state.filters.genre = dom.genreFilterSelect.value;
      visibleSongLimit = 50;
      saveState();
      renderAll();
    });
    dom.eraFilterSelect.addEventListener('change', function () {
      state.filters.era = dom.eraFilterSelect.value;
      visibleSongLimit = 50;
      saveState();
      renderAll();
    });
    dom.sortOrderSelect.addEventListener('change', function () {
      state.filters.sortBy = dom.sortOrderSelect.value;
      visibleSongLimit = 50;
      saveState();
      renderAll();
    });
    dom.songSearchInput.addEventListener('input', function () {
      state.filters.search = dom.songSearchInput.value;
      visibleSongLimit = 50;
      saveState();
      renderSongsPanel();
    });
    if (dom.songSearchClearBtn) {
      dom.songSearchClearBtn.addEventListener('click', function () {
        dom.songSearchInput.value = '';
        state.filters.search = '';
        visibleSongLimit = 50;
        saveState();
        renderSongsPanel();
        dom.songSearchInput.focus();
      });
    }
    if (dom.searchScopeBtn) {
      dom.searchScopeBtn.addEventListener('click', function () {
        state.filters.searchAllSongs = !state.filters.searchAllSongs;
        visibleSongLimit = 50;
        saveState();
        renderSongsPanel();
      });
    }

    if (dom.starredOnlyBtn) {
      dom.starredOnlyBtn.addEventListener('click', function () {
        state.filters.starredOnly = !state.filters.starredOnly;
        visibleSongLimit = 50;
        saveState();
        syncHeaderControls();
        renderSongsPanel();
      });
    }

    // Lyrics & Arrangement
    dom.lyricEditor.addEventListener('input', function () {
      var sec = getActiveSectionData();
      if (!lyricPushTimer) {
        pushHistory();
      } else {
        clearTimeout(lyricPushTimer);
      }
      lyricPushTimer = setTimeout(function () {
        lyricPushTimer = null;
      }, 900);
      sec.lyrics = dom.lyricEditor.value;
      saveState();
      renderLyricsAndArrangementPanel();
    });
    dom.lyricEditor.addEventListener('keyup', function () {
      renderLyricsAndArrangementPanel();
    });
    dom.lyricEditor.addEventListener('click', function () {
      renderLyricsAndArrangementPanel();
    });
    if (dom.lyricBarsSelect) {
      dom.lyricBarsSelect.addEventListener('change', function () {
        state.lyricBarsPerLine = Number(dom.lyricBarsSelect.value) || 1;
        saveState();
        renderLyricsAndArrangementPanel();
      });
    }
    if (dom.stampChordsBtn) {
      dom.stampChordsBtn.addEventListener('click', function () {
        var sec = getActiveSectionData();
        var chordObjs = getActiveChordObjects();
        if (chordObjs.length === 0) {
          showToast('Add chords first to stamp them onto lyric lines.');
          return;
        }
        pushHistory();
        var lines = (dom.lyricEditor.value || '').split(/\r?\n/);
        var nb = 0;
        var updated = lines.map(function (ln) {
          if (!ln.trim()) return ln;
          var clean = ln.replace(/^\[[^\]]+\]\s*/, '');
          var chSym = chordObjs[(nb * (state.lyricBarsPerLine || 1)) % chordObjs.length].symbol;
          nb++;
          return '[' + chSym + '] ' + clean;
        }).join('\n');
        dom.lyricEditor.value = updated;
        sec.lyrics = updated;
        saveState();
        renderLyricsAndArrangementPanel();
        showToast('Stamped section chords onto lyric lines!');
      });
    }
    if (dom.syncLyricsToMelodyBtn) {
      dom.syncLyricsToMelodyBtn.addEventListener('click', function () {
        pushHistory();
        var sec = getActiveSectionData();
        var lines = (sec.lyrics || '').split(/\r?\n/).filter(function (l) { return l.trim().length > 0; });
        var chordObjs = getActiveChordObjects();
        var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
        sec.melodyNotes = Melody.generateMelodyFromLyrics(lines, chordObjs, analysis, state.octaveShift, state.lyricBarsPerLine || 1, getChordBeatsForSection(sec));
        sec.melodyGrid = 8;
        state.melodyCollapsed = false;
        saveState();
        renderMelodyStudio();
        renderLyricsAndArrangementPanel();
        showToast('Matched 8th-note melody rhythm to your lyric syllables!');
      });
    }
    dom.addArrBtn.addEventListener('click', function () {
      pushHistory();
      state.arrangement.push(dom.addArrSectionSelect.value);
      saveState();
      renderLyricsAndArrangementPanel();
      renderSongBuilderPanel();
    });

    // Melody Studio
    dom.melodyToggleBtn.addEventListener('click', function () {
      state.melodyCollapsed = !state.melodyCollapsed;
      saveState();
      renderMelodyStudio();
    });
    dom.octaveDownBtn.addEventListener('click', function () {
      state.octaveShift = Math.max(-1, state.octaveShift - 1);
      saveState();
      renderMelodyStudio();
    });
    dom.octaveUpBtn.addEventListener('click', function () {
      state.octaveShift = Math.min(1, state.octaveShift + 1);
      saveState();
      renderMelodyStudio();
    });
    dom.pianoSizeBtn.addEventListener('click', function () {
      state.pianoCompact = !state.pianoCompact;
      saveState();
      renderMelodyStudio();
      syncHeaderControls();
    });
    if (dom.melodyStyleSelect) {
      dom.melodyStyleSelect.addEventListener('change', function () {
        melodySparkSeed = 0;
      });
    }
    dom.sparkMelodyBtn.addEventListener('click', function () {
      pushHistory();
      state.melodyCollapsed = false;
      var sec = getActiveSectionData();
      var chordObjs = getActiveChordObjects();
      var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
      sec.melodyNotes = Melody.generateMelody(dom.melodyStyleSelect.value, chordObjs, analysis, state.octaveShift, getChordBeatsForSection(sec), melodySparkSeed++);
      sec.melodyGrid = 8;
      saveState();
      renderMelodyStudio();
      if (state.activeIntelTab === 'lyrics') renderLyricsAndArrangementPanel();
      showToast('Sparked new ' + dom.melodyStyleSelect.options[dom.melodyStyleSelect.selectedIndex].text + ' melody!');
    });
    if (dom.melodyRecBtn) {
      dom.melodyRecBtn.addEventListener('click', function () {
        state.melodyRec = !state.melodyRec;
        saveState();
        syncHeaderControls();
        showToast(state.melodyRec ? 'Record Mode ON: tap piano, hum, or type A–\' to write notes!' : 'Record Mode OFF');
      });
    }
    if (dom.micPitchBtn) {
      dom.micPitchBtn.addEventListener('click', toggleMicPitchSession);
    }
    if (dom.harmonyVoiceBtn) {
      dom.harmonyVoiceBtn.addEventListener('click', function () {
        pushHistory();
        state.harmonyVoice = !state.harmonyVoice;
        saveState();
        syncHeaderControls();
        showToast(state.harmonyVoice ? 'Default +3rd backing harmony ON (for Auto sections)' : 'Default +3rd backing harmony OFF');
      });
    }
    if (dom.sectionHarmonyChip) {
      dom.sectionHarmonyChip.addEventListener('click', function () {
        pushHistory();
        var sec = getActiveSectionData();
        var currentlyOn = (Melody && Melody.isSectionHarmonyEnabled)
          ? Melody.isSectionHarmonyEnabled(sec, state.harmonyVoice)
          : (sec.harmonyBoost === 'on' || (sec.harmonyBoost !== 'off' && Boolean(state.harmonyVoice)));
        sec.harmonyBoost = currentlyOn ? 'off' : 'on';
        saveState();
        syncHeaderControls();
        if (state.activeIntelTab === 'song') renderSongBuilderPanel();
        showToast(state.activeSection + ' backing harmony ' + (currentlyOn ? 'OFF' : 'ON') + ' (this section only)');
      });
    }
    if (dom.syncopateMelodyBtn) {
      dom.syncopateMelodyBtn.addEventListener('click', function () {
        pushHistory();
        var sec = getActiveSectionData();
        var chordObjs = getActiveChordObjects();
        var maxSteps = Theory.getChordStepLayout(chordObjs.length, getChordBeatsForSection(sec)).totalEighthSteps;
        sec.melodyNotes = Melody.syncopateMelody(sec.melodyNotes, maxSteps);
        sec.melodyGrid = 8;
        saveState();
        renderMelodyStudio();
        showToast('Syncopated melody notes ahead of the beat!');
      });
    }
    if (dom.echoMotifBtn) {
      dom.echoMotifBtn.addEventListener('click', function () {
        pushHistory();
        var sec = getActiveSectionData();
        var chordObjs = getActiveChordObjects();
        var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
        sec.melodyNotes = Melody.echoMotifBar1To3(sec.melodyNotes, chordObjs, analysis, state.octaveShift, getChordBeatsForSection(sec));
        sec.melodyGrid = 8;
        saveState();
        renderMelodyStudio();
        showToast('Echoed Bar 1 motif into Bar 3 snapped to Bar 3 chords!');
      });
    }
    if (dom.snapKeyBtn) {
      dom.snapKeyBtn.addEventListener('click', function () {
        pushHistory();
        var sec = getActiveSectionData();
        var chordObjs = getActiveChordObjects();
        var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
        sec.melodyNotes = Melody.snapMelodyToKey(sec.melodyNotes, chordObjs, analysis, state.octaveShift, getChordBeatsForSection(sec));
        sec.melodyGrid = 8;
        saveState();
        renderMelodyStudio();
        showToast('Snapped all melody notes into active key & chord tones!');
      });
    }
    dom.mutateMelodyBtn.addEventListener('click', function () {
      pushHistory();
      var sec = getActiveSectionData();
      var chordObjs = getActiveChordObjects();
      var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
      sec.melodyNotes = Melody.mutateMelody(sec.melodyNotes, chordObjs, analysis, state.octaveShift, getChordBeatsForSection(sec));
      saveState();
      renderMelodyStudio();
    });
    dom.clearMelodyBtn.addEventListener('click', function () {
      pushHistory();
      getActiveSectionData().melodyNotes = [];
      saveState();
      renderMelodyStudio();
      if (state.activeIntelTab === 'lyrics') renderLyricsAndArrangementPanel();
      showToast('Cleared melody notes in ' + state.activeSection + ' (Undo restores)');
    });

    // Mobile Bottom Navigation & Zen Stage
    dom.mobNavWheel.addEventListener('click', function () {
      setMobileView('wheel');
    });
    dom.mobNavSongs.addEventListener('click', function () {
      state.activeIntelTab = 'songs';
      renderIntelTabs();
      setMobileView('songs');
    });
    if (dom.mobNavZen) {
      dom.mobNavZen.addEventListener('click', function () {
        setMobileView('zen');
      });
    }
    if (dom.zenModeBtn) {
      dom.zenModeBtn.addEventListener('click', function () {
        setMobileView(mobileView === 'zen' ? 'wheel' : 'zen');
      });
    }
    if (dom.zenExitBtn) {
      dom.zenExitBtn.addEventListener('click', function () {
        setMobileView('wheel');
        if (dom.zenModeBtn && global.innerWidth && global.innerWidth > 860) {
          dom.zenModeBtn.focus({ preventScroll: true });
        } else if (dom.mobNavWheel) {
          dom.mobNavWheel.focus({ preventScroll: true });
        }
      });
    }
    if (dom.zenKeySelect) {
      dom.zenKeySelect.addEventListener('change', function () {
        pushHistory();
        var prevTonicPc = state.tonicPc;
        state.tonicPc = Number(dom.zenKeySelect.value);
        state.autoKey = false;
        syncAllSectionsMelodies(prevTonicPc, state.tonicPc);
        var keySum = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
        var tonicSym = (keySum && keySum.diatonic && keySum.diatonic[0]) ? keySum.diatonic[0].symbol : Theory.getNoteName(state.tonicPc, false);
        var tChord = Theory.parseChord(tonicSym);
        if (tChord) {
          selectedChordObj = tChord;
          playChordObject(tChord);
        }
        saveState();
        renderAll();
      });
    }
    if (dom.zenModeSelect) {
      dom.zenModeSelect.addEventListener('change', function () {
        pushHistory();
        state.modeKey = dom.zenModeSelect.value;
        state.autoKey = false;
        syncAllSectionsMelodies(state.tonicPc, state.tonicPc);
        var keySum = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
        var tonicSym = (keySum && keySum.diatonic && keySum.diatonic[0]) ? keySum.diatonic[0].symbol : Theory.getNoteName(state.tonicPc, false);
        var tChord = Theory.parseChord(tonicSym);
        if (tChord) {
          selectedChordObj = tChord;
          playChordObject(tChord);
        }
        saveState();
        renderAll();
      });
    }
    bindHoldStepper(dom.zenBpmDownBtn, function () { applyBpmValue((state.bpm || 100) - 5); });
    bindHoldStepper(dom.zenBpmUpBtn, function () { applyBpmValue((state.bpm || 100) + 5); });
    if (dom.zenBpmBtn) {
      dom.zenBpmBtn.addEventListener('click', openTempoDialog);
    }
    if (dom.zenSectionBtn) {
      dom.zenSectionBtn.addEventListener('click', function () {
        var idx = SECTION_NAMES.indexOf(state.activeSection);
        switchZenSection(SECTION_NAMES[(idx + 1) % SECTION_NAMES.length]);
      });
    }
    if (dom.zenSaveSeqBtn) {
      dom.zenSaveSeqBtn.addEventListener('click', function () {
        handleSaveProgression();
      });
    }
    if (dom.zenLoadSeqBtn) {
      dom.zenLoadSeqBtn.addEventListener('click', openZenSeqDialog);
    }
    if (dom.zenSeqSaveNowBtn) {
      dom.zenSeqSaveNowBtn.addEventListener('click', function () {
        handleSaveProgression();
      });
    }
    if (dom.closeZenSeqBtn) {
      dom.closeZenSeqBtn.addEventListener('click', function () {
        closeDialogEl(dom.zenSeqDialog);
      });
    }
    if (dom.zenSeqOpenVaultBtn) {
      dom.zenSeqOpenVaultBtn.addEventListener('click', function () {
        closeDialogEl(dom.zenSeqDialog);
        openProjectsModal('songs');
      });
    }
    if (dom.zenUndoBtn) {
      dom.zenUndoBtn.addEventListener('click', undoAction);
    }
    if (dom.zenClearBtn) {
      dom.zenClearBtn.addEventListener('click', function () {
        if (Audio.isPlaying() && (!activeLoopSectionName || activeLoopSectionName === state.activeSection)) {
          Audio.stopLoop();
        }
        var curSec = getActiveSectionData();
        archiveSequenceToRecent(curSec, state.activeSection);
        pushHistory();
        curSec.chords = [];
        curSec.chordBeats = [];
        curSec.melodyNotes = [];
        selectedChordObj = null;
        selectedProgIndex = -1;
        saveState();
        renderAll();
        showToast('Cleared ' + state.activeSection + ' loop (Undo restores)');
      });
    }
    if (dom.zenPiano) {
      var zenGliding = false;
      var lastGlideMidi = null;
      var lastTouchPt = { t: 0, x: -999, y: -999 };
      var clearActiveZenKeys = function () {
        var rKeys = dom.zenPiano.querySelectorAll('.zen-piano-key.is-active');
        for (var rk = 0; rk < rKeys.length; rk++) rKeys[rk].classList.remove('is-active');
      };
      var triggerZenKeyAtPoint = function (x, y, fallbackTarget) {
        var el = document.elementFromPoint(x, y);
        var keyEl = el && el.closest ? el.closest('.zen-piano-key') : null;
        if (!keyEl && fallbackTarget && fallbackTarget.closest) {
          keyEl = fallbackTarget.closest('.zen-piano-key');
        }
        if (!keyEl || !dom.zenPiano.contains(keyEl)) return;
        var midi = Number(keyEl.getAttribute('data-midi'));
        if (!Number.isFinite(midi) || midi === lastGlideMidi) return;
        lastGlideMidi = midi;
        lastZenPianoMidi = midi;
        clearActiveZenKeys();
        keyEl.classList.add('is-active');
        if (Audio && Audio.ensureContext) Audio.ensureContext();
        Audio.playMelodyNote(midi, 0.46);
        if (state.melodyRec) recordNoteToRoll(midi);
      };
      dom.zenPiano.addEventListener('pointerdown', function (ev) {
        if (ev.button && ev.button !== 0) return;
        if (ev.pointerType !== 'mouse') {
          if (ev.cancelable) ev.preventDefault();
          lastZenPianoPointerAt = Date.now();
          lastTouchPt = { t: lastZenPianoPointerAt, x: ev.clientX, y: ev.clientY };
        } else if (Date.now() - lastTouchPt.t < 450 && Math.abs(ev.clientX - lastTouchPt.x) < 14 && Math.abs(ev.clientY - lastTouchPt.y) < 14) {
          return;
        }
        zenGliding = true;
        lastGlideMidi = null;
        if (dom.zenPiano.setPointerCapture) {
          try { dom.zenPiano.setPointerCapture(ev.pointerId); } catch (e) {}
        }
        triggerZenKeyAtPoint(ev.clientX, ev.clientY, ev.target);
      });
      dom.zenPiano.addEventListener('pointermove', function (ev) {
        if (!zenGliding) return;
        triggerZenKeyAtPoint(ev.clientX, ev.clientY, ev.target);
      });
      var endZenPianoGlide = function (ev) {
        if (!zenGliding) return;
        zenGliding = false;
        lastGlideMidi = null;
        clearActiveZenKeys();
        if (ev && ev.pointerType !== 'mouse') {
          lastZenPianoPointerAt = Date.now();
          lastTouchPt = { t: lastZenPianoPointerAt, x: ev.clientX, y: ev.clientY };
        }
        if (ev && dom.zenPiano.releasePointerCapture) {
          try { dom.zenPiano.releasePointerCapture(ev.pointerId); } catch (e) {}
        }
      };
      dom.zenPiano.addEventListener('pointerup', endZenPianoGlide);
      dom.zenPiano.addEventListener('pointercancel', endZenPianoGlide);
      dom.zenPiano.addEventListener('lostpointercapture', endZenPianoGlide);
    }
    if (dom.zenZoomBtn) {
      dom.zenZoomBtn.addEventListener('click', toggleZenWheelZoom);
    }
    if (dom.zenMelodySparkBtn) {
      dom.zenMelodySparkBtn.addEventListener('click', function () {
        if (Audio && Audio.ensureContext) Audio.ensureContext();
        var sec = getActiveSectionData();
        var chordObjs = getActiveChordObjects();
        if (chordObjs.length === 0) {
          sparkZenIdea();
          return;
        }
        pushHistory();
        var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
        var styleVal = (dom.melodyStyleSelect && dom.melodyStyleSelect.value) || 'hitHook';
        sec.melodyNotes = Melody.generateMelody(styleVal, chordObjs, analysis, state.octaveShift, getChordBeatsForSection(sec), melodySparkSeed++);
        sec.melodyGrid = 8;
        saveState();
        renderAll();
        if (!Audio.isPlaying() && sec.melodyNotes && sec.melodyNotes[0]) {
          Audio.playMelodyNote(sec.melodyNotes[0].midi, 0.42);
        }
        showToast('✦ Sparked consonant melody over ' + sec.chords.join('–') + '!');
      });
    }
    if (dom.zenMelodyRecBtn) {
      dom.zenMelodyRecBtn.addEventListener('click', function () {
        state.melodyRec = !state.melodyRec;
        studioPanelsDirty = true;
        saveState();
        syncHeaderControls();
        renderZenMelodyBar();
        showToast(state.melodyRec ? 'Record Mode ON: tap keyboard keys to record notes!' : 'Record Mode OFF');
      });
    }
    if (dom.zenMelodyClearBtn) {
      dom.zenMelodyClearBtn.addEventListener('click', function () {
        pushHistory();
        getActiveSectionData().melodyNotes = [];
        saveState();
        renderAll();
        showToast('Cleared melody notes in ' + state.activeSection + ' (Undo restores)');
      });
    }
    if (dom.zenOctDownBtn) {
      dom.zenOctDownBtn.addEventListener('click', function () {
        state.octaveShift = Math.max(-1, (state.octaveShift || 0) - 1);
        saveState();
        renderMelodyStudio();
        renderZenStage();
      });
    }
    if (dom.zenOctUpBtn) {
      dom.zenOctUpBtn.addEventListener('click', function () {
        state.octaveShift = Math.min(1, (state.octaveShift || 0) + 1);
        saveState();
        renderMelodyStudio();
        renderZenStage();
      });
    }
    global.addEventListener('resize', function () {
      var nowWide = Boolean(global.innerWidth && global.innerWidth > 860);
      if (mobileView === 'zen' && nowWide !== lastZenIsWideViewport) {
        renderZenPiano();
      }
      lastZenIsWideViewport = nowWide;
    });
    if (dom.zenPlayBtn) {
      dom.zenPlayBtn.addEventListener('click', function () {
        if (Audio && Audio.ensureContext) Audio.ensureContext();
        if (Audio.isPlaying()) {
          Audio.stopLoop();
          return;
        }
        var sec = getActiveSectionData();
        var hasAnyChords = SECTION_NAMES.some(function (sn) {
          return state.sections[sn] && state.sections[sn].chords && state.sections[sn].chords.length > 0;
        });
        if ((!sec.chords || sec.chords.length === 0) && !hasAnyChords) {
          sparkZenIdea();
          return;
        }
        togglePrimaryTransport();
      });
    }
    if (dom.zenSparkBtn) {
      dom.zenSparkBtn.addEventListener('click', sparkZenIdea);
    }
    if (dom.zenPadModeBtn) {
      dom.zenPadModeBtn.addEventListener('click', function () {
        state.buildMode = state.buildMode === 'audition' ? 'build' : 'audition';
        saveState();
        syncHeaderControls();
        renderZenStage();
        showToast(state.buildMode === 'audition' ? '🎹 Jam Mode: play pads freely without editing loop' : '+ Build Mode: tap pads to build loop');
      });
    }
    if (dom.zen7thsBtn) {
      dom.zen7thsBtn.addEventListener('click', function () {
        pushHistory();
        state.extMode = (state.extMode === 'triad') ? 'diatonic7' : 'triad';
        var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
        var sec = getActiveSectionData();
        if (sec && sec.chords && sec.chords.length > 0) {
          sec.chords = sec.chords.map(function (sym) {
            var p = Theory.parseChord(sym);
            if (!p) return sym;
            var conv = Theory.applyExtension(p.rootPc, p.baseQuality, state.extMode, analysis);
            return conv ? conv.normalizedSymbol : sym;
          });
          syncMelodyToSectionHarmony(sec, state.tonicPc, state.tonicPc);
          if (selectedProgIndex >= 0 && sec.chords[selectedProgIndex]) {
            selectedChordObj = Theory.parseChord(sec.chords[selectedProgIndex]);
          }
        }
        if (Audio && Audio.ensureContext) Audio.ensureContext();
        if (!Audio.isPlaying() && selectedChordObj) playChordObject(selectedChordObj);
        saveState();
        renderAll();
        showToast(state.extMode === 'diatonic7' ? '7ths ON: Lush 7th chords active' : '7ths OFF: Crisp triads active');
      });
    }
    if (dom.zenGrooveBtn) {
      dom.zenGrooveBtn.addEventListener('click', function () {
        var curIdx = -1;
        for (var i = 0; i < ZEN_GROOVE_CYCLE.length; i++) {
          if (ZEN_GROOVE_CYCLE[i].id === state.groove) { curIdx = i; break; }
        }
        var nextItem = ZEN_GROOVE_CYCLE[(curIdx + 1) % ZEN_GROOVE_CYCLE.length];
        applyGrooveChoice(nextItem.id);
        renderZenStage();
        showToast('Groove: ' + nextItem.label.replace(/^[^\s]+\s*/, ''));
      });
    }
    if (dom.zenSoundBtn) {
      dom.zenSoundBtn.addEventListener('click', function () {
        if (Audio && Audio.ensureContext) Audio.ensureContext();
        var curIdx = -1;
        for (var i = 0; i < ZEN_SOUND_CYCLE.length; i++) {
          if (ZEN_SOUND_CYCLE[i].id === state.instrument) { curIdx = i; break; }
        }
        var nextItem = ZEN_SOUND_CYCLE[(curIdx + 1) % ZEN_SOUND_CYCLE.length];
        state.instrument = nextItem.id;
        Audio.setSettings({ instrument: state.instrument });
        saveState();
        syncHeaderControls();
        renderZenStage();
        if (!Audio.isPlaying() && selectedChordObj) playChordObject(selectedChordObj);
        showToast('Sound: ' + nextItem.label.replace(/^[^\s]+\s*/, ''));
      });
    }
    dom.mobPlayBtn.addEventListener('click', function () {
      togglePrimaryTransport();
    });
    dom.mobNavMelody.addEventListener('click', function () {
      state.melodyCollapsed = false;
      setMobileView('melody');
      renderMelodyStudio();
    });
    dom.mobNavTools.addEventListener('click', function () {
      var order = ['voicings', 'song', 'beats', 'lyrics'];
      if (mobileView === 'tools') {
        var idx = order.indexOf(state.activeIntelTab);
        state.activeIntelTab = order[(idx + 1) % order.length];
      } else {
        state.activeIntelTab = order.indexOf(lastMobileToolsTab) !== -1 ? lastMobileToolsTab : 'voicings';
      }
      if (order.indexOf(state.activeIntelTab) !== -1) lastMobileToolsTab = state.activeIntelTab;
      saveState();
      renderIntelTabs();
      renderSongBuilderPanel();
      renderBeatStudioPanel();
      renderVoicingsPanel();
      renderLyricsAndArrangementPanel();
      setMobileView('tools');
    });
    if (dom.mobNavVault) {
      dom.mobNavVault.addEventListener('click', function () {
        openProjectsModal('songs');
      });
    }

    // Export Suite Hub & AI Co-Producer
    if (dom.exportHubBtn) {
      dom.exportHubBtn.addEventListener('click', openExportHubModal);
    }
    if (dom.closeExportHubBtn) {
      dom.closeExportHubBtn.addEventListener('click', function () {
        closeDialogEl(dom.exportHubDialog);
      });
    }
    if (dom.exportScopeSelect) {
      dom.exportScopeSelect.addEventListener('change', function () {
        updateExportHubPreview(currentExportPreviewFormat);
      });
    }
    if (dom.copyExportPreviewBtn) {
      dom.copyExportPreviewBtn.addEventListener('click', function () {
        if (navigator.clipboard && navigator.clipboard.writeText && dom.exportPreviewPre) {
          navigator.clipboard.writeText(dom.exportPreviewPre.textContent).then(function () {
            showToast('Copied export preview to clipboard!');
          });
        }
      });
    }

    function getHubScopeOpts() {
      return { scope: dom.exportScopeSelect ? dom.exportScopeSelect.value : 'arrangement' };
    }

    if (dom.hubExpMidiBtn) {
      dom.hubExpMidiBtn.addEventListener('click', function () {
        updateExportHubPreview('midi');
        var payload = buildExportPayload();
        if (payload.timelineSections.every(function (s) { return !s.chords || s.chords.length === 0; })) {
          showToast('Add at least one chord before exporting MIDI.');
          return;
        }
        Export.exportMidiFile(payload, getHubScopeOpts());
        showToast('Exported 6-Track Studio MIDI (.mid)!');
      });
    }
    if (dom.hubExpWavBtn) {
      dom.hubExpWavBtn.addEventListener('click', function () {
        updateExportHubPreview('wav');
        var payload = buildExportPayload();
        dom.hubExpWavBtn.disabled = true;
        Export.exportWavFile(payload, getHubScopeOpts()).then(function () {
          showToast('Rendered Stereo Master (.wav)!');
        }).catch(function (err) {
          showToast(err && err.message ? err.message : 'WAV export failed.');
        }).finally(function () {
          dom.hubExpWavBtn.disabled = false;
        });
      });
    }
    if (dom.hubExpStemsBtn) {
      dom.hubExpStemsBtn.addEventListener('click', function () {
        updateExportHubPreview('stems');
        var payload = buildExportPayload();
        dom.hubExpStemsBtn.disabled = true;
        Export.exportWavStems(payload, getHubScopeOpts()).then(function (res) {
          showToast('Rendered ' + res.count + ' isolated WAV stems!');
        }).catch(function (err) {
          showToast(err && err.message ? err.message : 'WAV stems export failed.');
        }).finally(function () {
          dom.hubExpStemsBtn.disabled = false;
        });
      });
    }
    if (dom.hubExpChordproBtn) {
      dom.hubExpChordproBtn.addEventListener('click', function () {
        updateExportHubPreview('chordpro');
        Export.exportChordProFile(buildExportPayload(), getHubScopeOpts());
        showToast('Exported ChordPro chart (.cho)!');
      });
    }
    if (dom.hubExpAbcBtn) {
      dom.hubExpAbcBtn.addEventListener('click', function () {
        updateExportHubPreview('abc');
        Export.exportAbcFile(buildExportPayload(), getHubScopeOpts());
        showToast('Exported ABC Music Notation (.abc)!');
      });
    }
    if (dom.hubExpXmlBtn) {
      dom.hubExpXmlBtn.addEventListener('click', function () {
        updateExportHubPreview('musicxml');
        Export.exportMusicXmlFile(buildExportPayload(), getHubScopeOpts());
        showToast('Exported MusicXML 4.0 score (.musicxml)!');
      });
    }
    if (dom.hubExpTabBtn) {
      dom.hubExpTabBtn.addEventListener('click', function () {
        updateExportHubPreview('tab');
        Export.exportGuitarTabFile(buildExportPayload(), getHubScopeOpts());
        showToast('Exported 6-string Guitar Tab (.tab.txt)!');
      });
    }
    if (dom.hubExpLeadsheetBtn) {
      dom.hubExpLeadsheetBtn.addEventListener('click', function () {
        updateExportHubPreview('leadsheet');
        global.print();
      });
    }
    if (dom.hubExpMdBtn) {
      dom.hubExpMdBtn.addEventListener('click', function () {
        updateExportHubPreview('markdown');
        Export.exportMarkdownFile(buildExportPayload(), getHubScopeOpts());
        showToast('Exported Markdown session sheet (.md)!');
      });
    }
    if (dom.hubExpJsonBtn) {
      dom.hubExpJsonBtn.addEventListener('click', function () {
        updateExportHubPreview('json');
        if (dom.exportJsonBtn) dom.exportJsonBtn.click();
      });
    }

    if (dom.aiCowriteBtn) {
      dom.aiCowriteBtn.addEventListener('click', openAiCoWriteModal);
    }
    if (dom.closeAiCowriteBtn) {
      dom.closeAiCowriteBtn.addEventListener('click', function () {
        closeDialogEl(dom.aiCowriteDialog);
      });
    }
    var presetBtns = document.querySelectorAll('.ai-preset-chip');
    for (var pb = 0; pb < presetBtns.length; pb++) {
      (function (btnEl) {
        btnEl.addEventListener('click', function () {
          if (dom.aiPromptInput) dom.aiPromptInput.value = btnEl.getAttribute('data-prompt') || btnEl.textContent;
        });
      })(presetBtns[pb]);
    }
    if (dom.aiGenerateBtn) {
      dom.aiGenerateBtn.addEventListener('click', function () {
        if (!Cloud) return;
        if (Audio && Audio.ensureContext) Audio.ensureContext();
        var preferFlats = Theory.shouldPreferFlats(state.tonicPc, state.modeKey);
        var keyName = Theory.getNoteName(state.tonicPc, preferFlats);
        var promptVal = (dom.aiPromptInput && dom.aiPromptInput.value.trim()) || 'Catchy modern chorus with emotional harmonic lift';
        dom.aiGenerateBtn.disabled = true;
        dom.aiGenerateBtn.textContent = 'Generating...';
        if (dom.aiApplyBtn) dom.aiApplyBtn.disabled = true;
        Cloud.requestAiCoWrite({
          prompt: promptVal,
          tonicPc: state.tonicPc,
          modeKey: state.modeKey,
          keyName: keyName,
          sectionName: state.activeSection,
          currentChords: getActiveSectionData().chords,
          bpm: state.bpm
        }).then(function (res) {
          var sug = res && res.suggestion;
          if (!sug || !Array.isArray(sug.chords) || sug.chords.length === 0) {
            throw new Error('No chords returned');
          }
          latestAiSuggestion = sug;
          if (dom.aiResultBox) {
            dom.aiResultBox.innerHTML = '';
            var head = document.createElement('div');
            head.className = 'voicing-box-title';
            var hLeft = document.createElement('span');
            var hStrong = document.createElement('strong');
            hStrong.textContent = sug.title || 'Co-Write Idea';
            hLeft.appendChild(hStrong);
            var hBadge = document.createElement('span');
            hBadge.className = 'song-badge is-pattern';
            hBadge.textContent = res.source === 'vertex-ai' ? ('Vertex AI • ' + res.model) : 'Theory Co-Writer';
            head.appendChild(hLeft);
            head.appendChild(hBadge);
            var chLine = document.createElement('div');
            chLine.className = 'recipe-chords';
            chLine.textContent = 'Chords: ' + sug.chords.join(' → ') + (sug.melodyStyle ? ('  •  Lead Style: ' + sug.melodyStyle) : '');
            var noteLine = document.createElement('div');
            noteLine.className = 'song-insight';
            noteLine.textContent = sug.coachNote || '';
            var lyrLine = document.createElement('pre');
            lyrLine.className = 'lead-sheet-pre';
            lyrLine.style.maxHeight = '120px';
            lyrLine.textContent = sug.lyrics || '';
            dom.aiResultBox.appendChild(head);
            dom.aiResultBox.appendChild(chLine);
            dom.aiResultBox.appendChild(noteLine);
            dom.aiResultBox.appendChild(lyrLine);
          }
          if (dom.aiApplyBtn) dom.aiApplyBtn.disabled = false;
          updateCloudStatusBadge();
        }).catch(function (err) {
          showToast(err && err.message ? err.message : 'Co-Write request failed.');
        }).finally(function () {
          dom.aiGenerateBtn.disabled = false;
          dom.aiGenerateBtn.textContent = 'Generate';
        });
      });
    }
    if (dom.aiApplyBtn) {
      dom.aiApplyBtn.addEventListener('click', function () {
        if (!latestAiSuggestion || !Array.isArray(latestAiSuggestion.chords)) return;
        pushHistory();
        var sec = getActiveSectionData();
        var cleanChords = latestAiSuggestion.chords.map(function (sym) {
          var p = Theory.parseChord(sym);
          return p ? p.normalizedSymbol : null;
        }).filter(Boolean);
        if (cleanChords.length === 0) return;

        sec.chords = cleanChords;
        var rawBeats = Array.isArray(latestAiSuggestion.chordBeats) ? latestAiSuggestion.chordBeats : [];
        sec.chordBeats = cleanChords.map(function (_, idx) {
          var b = Number(rawBeats[idx] || 4);
          return (b === 2 || b === 4 || b === 8) ? b : 4;
        });
        if (latestAiSuggestion.lyrics) {
          sec.lyrics = latestAiSuggestion.lyrics;
        }
        if (latestAiSuggestion.title && (!state.title || state.title === 'Untitled Song Sketch')) {
          state.title = latestAiSuggestion.title;
        }
        if (latestAiSuggestion.melodyStyle && dom.melodyStyleSelect) {
          for (var mo = 0; mo < dom.melodyStyleSelect.options.length; mo++) {
            if (dom.melodyStyleSelect.options[mo].value === latestAiSuggestion.melodyStyle) {
              dom.melodyStyleSelect.value = latestAiSuggestion.melodyStyle;
              break;
            }
          }
        }
        var chordObjs = getActiveChordObjects();
        var analysis = Theory.analyzeWheelForKey(state.tonicPc, state.modeKey);
        sec.melodyNotes = Melody.generateMelody(dom.melodyStyleSelect ? dom.melodyStyleSelect.value : 'hitHook', chordObjs, analysis, state.octaveShift, getChordBeatsForSection(sec));
        sec.melodyGrid = 8;
        selectedProgIndex = 0;
        selectedChordObj = chordObjs[0] || null;
        if (selectedChordObj) playChordObject(selectedChordObj);
        closeDialogEl(dom.aiCowriteDialog);
        saveState();
        renderAll();
        showToast('Applied Co-Write chords, lyrics & melody to ' + state.activeSection + '!');
      });
    }

    // Plain-Language Cloud AI Music Director
    if (dom.nlDirectorSubmitBtn) {
      dom.nlDirectorSubmitBtn.addEventListener('click', function () {
        runPlainLanguageModify(dom.nlDirectorInput ? dom.nlDirectorInput.value : '', false);
      });
    }
    if (dom.nlDirectorInput) {
      dom.nlDirectorInput.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          runPlainLanguageModify(dom.nlDirectorInput.value, false);
        }
      });
    }
    if (dom.nlDirectorUndoBtn) {
      dom.nlDirectorUndoBtn.addEventListener('click', function () {
        if (historyStack.length === 0) return;
        undoAction();
        renderNlDirectorStatus('Reverted last musical modification.', [], null);
        showToast('Undid last musical modification');
      });
    }
    if (dom.aiDirectModifyBtn) {
      dom.aiDirectModifyBtn.addEventListener('click', function () {
        runPlainLanguageModify(dom.aiPromptInput ? dom.aiPromptInput.value : '', true);
      });
    }
    var nlChips = document.querySelectorAll('.nl-example-chip');
    for (var nc = 0; nc < nlChips.length; nc++) {
      (function (chipBtn) {
        chipBtn.addEventListener('click', function () {
          var pText = chipBtn.getAttribute('data-nl-prompt') || chipBtn.textContent;
          if (dom.nlDirectorInput) dom.nlDirectorInput.value = pText;
          runPlainLanguageModify(pText, false);
        });
      })(nlChips[nc]);
    }

    // Exports & Reset
    dom.exportMidiBtn.addEventListener('click', function () {
      var payload = buildExportPayload();
      if (payload.timelineSections.every(function (s) { return !s.chords || s.chords.length === 0; })) {
        showToast('Add at least one chord before exporting MIDI.');
        return;
      }
      Export.exportMidiFile(payload);
      showToast('Exported MIDI file!');
    });

    dom.exportWavBtn.addEventListener('click', function () {
      var payload = buildExportPayload();
      dom.exportWavBtn.disabled = true;
      dom.exportWavBtn.textContent = 'Rendering...';
      Export.exportWavFile(payload).then(function () {
        showToast('Rendered & downloaded studio WAV!');
      }).catch(function (err) {
        showToast(err && err.message ? err.message : 'WAV export failed.');
      }).finally(function () {
        dom.exportWavBtn.disabled = false;
        dom.exportWavBtn.textContent = 'WAV';
      });
    });

    dom.leadSheetBtn.addEventListener('click', function () {
      dom.leadSheetPre.textContent = Export.renderLeadSheetText(buildExportPayload());
      openDialogEl(dom.leadSheetDialog);
    });
    dom.copyLeadSheetBtn.addEventListener('click', function () {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(dom.leadSheetPre.textContent).then(function () {
          showToast('Lead sheet copied to clipboard!');
        });
      }
    });
    dom.printLeadSheetBtn.addEventListener('click', function () {
      global.print();
    });
    dom.closeLeadSheetBtn.addEventListener('click', function () {
      closeDialogEl(dom.leadSheetDialog);
    });

    dom.resetSongBtn.addEventListener('click', function () {
      Audio.stopLoop();
      stopMicPitchSession();
      pushHistory();
      state = createDefaultState();
      selectedChordObj = null;
      selectedProgIndex = -1;
      try {
        if (global.location.hash) global.history.replaceState(null, '', global.location.pathname + global.location.search);
      } catch (e) {}
      saveState();
      populateStaticSelectors();
      renderAll();
      showToast('Started fresh song — press Undo to restore previous.');
    });

    // Close popover when clicking outside (exempt spice buttons so same button toggles cleanly)
    document.addEventListener('pointerdown', function (ev) {
      if (!dom.reharmPopover.classList.contains('is-open')) return;
      if (dom.reharmPopover.contains(ev.target)) return;
      if (ev.target && ev.target.closest && ev.target.closest('.prog-mini-btn')) return;
      closeReharmPopover();
    });

    // Backdrop click-to-close on all studio modals (using bounding rect so inner padding never false-closes)
    [
      dom.recipesDialog, dom.projectsDialog, dom.exportHubDialog, dom.aiCowriteDialog,
      dom.modulateDialog, dom.copySectionDialog, dom.guideDialog, dom.leadSheetDialog, dom.tempoDialog,
      dom.zenSeqDialog
    ].forEach(function (dlg) {
      if (!dlg) return;
      dlg.addEventListener('click', function (ev) {
        if (ev.target !== dlg || (ev.clientX === 0 && ev.clientY === 0)) return;
        var r = dlg.getBoundingClientRect();
        if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) {
          closeDialogEl(dlg);
        }
      });
    });

    // Global keyboard shortcuts (disabled inside text fields and open modals)
    document.addEventListener('keydown', function (ev) {
      var activeEl = document.activeElement;
      var tag = activeEl ? activeEl.tagName.toLowerCase() : '';
      var role = activeEl && activeEl.getAttribute ? (activeEl.getAttribute('role') || '').toLowerCase() : '';
      var inDialog = Boolean(document.querySelector('dialog[open]'));

      if (ev.key === 'Escape') {
        if (ev.defaultPrevented) return;
        var openDlgs = document.querySelectorAll('dialog[open]');
        if (openDlgs && openDlgs.length > 0) {
          closeDialogEl(openDlgs[openDlgs.length - 1]);
          return;
        }
        if (dom.reharmPopover.classList.contains('is-open')) {
          closeReharmPopover(true);
          return;
        }
        hideTheoryTooltip();
        if (mobileView === 'zen') {
          setMobileView('wheel');
          if (dom.zenModeBtn && global.innerWidth && global.innerWidth > 860) {
            dom.zenModeBtn.focus({ preventScroll: true });
          } else if (dom.mobNavWheel) {
            dom.mobNavWheel.focus({ preventScroll: true });
          }
        }
        return;
      }

      if (inDialog || tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
        ev.preventDefault();
        if (dom.quickSearchJumpBtn) dom.quickSearchJumpBtn.click();
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
        ev.preventDefault();
        if (ev.shiftKey) redoAction();
        else undoAction();
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') {
        ev.preventDefault();
        redoAction();
        return;
      }
      if (ev.code === 'Space') {
        if (tag === 'button' || tag === 'a' || role === 'button' || role === 'tab' || role === 'checkbox' || role === 'switch' || role === 'radio' || role === 'gridcell') return;
        ev.preventDefault();
        togglePrimaryTransport();
        return;
      }

      if (tag === 'button' || tag === 'a' || role === 'button' || role === 'tab' || role === 'checkbox' || role === 'switch' || role === 'radio' || role === 'gridcell') return;

      if (ev.key === '/' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        ev.preventDefault();
        if (dom.quickSearchJumpBtn) dom.quickSearchJumpBtn.click();
        return;
      }

      if (ev.key === 'Backspace') {
        ev.preventDefault();
        undoAction();
        return;
      }

      var allowPianoKeys = (activeEl === document.body || activeEl === dom.mainWorkbench || (dom.melodyBody && dom.melodyBody.contains(activeEl)) || (dom.zenStage && dom.zenStage.contains(activeEl)));
      if (allowPianoKeys && !ev.repeat && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        var midi = Melody.getMidiForKeyboardKey(ev.key, state.octaveShift);
        if (midi !== null) {
          Audio.playMelodyNote(midi, 0.45);
          if (state.melodyRec) recordNoteToRoll(midi);
          var keyBtn = dom.playablePiano.querySelector('[data-midi="' + midi + '"]');
          if (keyBtn) {
            keyBtn.classList.add('is-active');
            setTimeout(function () { keyBtn.classList.remove('is-active'); }, 220);
          }
          if (dom.zenPiano) {
            var zKeyBtn = dom.zenPiano.querySelector('.zen-piano-key[data-midi="' + midi + '"]');
            if (zKeyBtn) {
              zKeyBtn.classList.add('is-active');
              setTimeout(function () { zKeyBtn.classList.remove('is-active'); }, 220);
            }
          }
        }
      }
    });
  }

  function cacheDom() {
    var ids = [
      'studio-app', 'main-workbench', 'song-title-input', 'key-root-select', 'key-mode-select', 'auto-key-btn',
      'audio-unlock-btn', 'zen-mode-btn', 'tooltips-toggle-btn', 'font-scale-btn', 'cloud-status-btn', 'mobile-drawer-btn', 'help-guide-btn',
      'mobile-quick-strip', 'mob-bpm-down-btn', 'mob-bpm-pill-btn', 'mob-bpm-up-btn', 'mob-tap-tempo-btn',
      'mob-beat-jump-btn', 'mob-instrument-select', 'mob-groove-select', 'mob-sound-sheet-btn', 'header-drawer',
      'tempo-dialog', 'close-tempo-dialog-btn', 'tempo-minus5-btn', 'tempo-minus1-btn', 'tempo-number-input',
      'tempo-plus1-btn', 'tempo-plus5-btn', 'tempo-modal-slider', 'tempo-tap-pad-btn', 'tempo-half-btn',
      'tempo-double-btn', 'tempo-presets-grid', 'tempo-play-style-select', 'tempo-bass-feel-select',
      'tempo-drum-kit-select', 'tempo-lead-timbre-select', 'tempo-volume-slider', 'tempo-volume-val', 'tempo-swing-slider', 'tempo-swing-val',
      'tempo-reverb-slider', 'tempo-reverb-val', 'tempo-mute-chords-btn', 'tempo-mute-bass-btn',
      'tempo-mute-melody-btn', 'tempo-mute-drums-btn',
      'instrument-select', 'play-style-select', 'bass-feel-select', 'groove-select', 'beat-studio-btn', 'lead-timbre-select',
      'mute-chords-btn', 'mute-bass-btn', 'mute-melody-btn', 'mute-drums-btn',
      'bpm-down-btn', 'bpm-slider', 'bpm-up-btn', 'bpm-readout', 'tap-tempo-btn', 'volume-slider', 'reverb-slider', 'audio-visualizer', 'viz-mode-label',
      'ai-cowrite-btn', 'quick-save-song-btn', 'projects-btn', 'vault-count-badge', 'share-song-btn', 'export-hub-btn', 'export-midi-btn', 'export-wav-btn', 'lead-sheet-btn', 'reset-song-btn',
      'mode-build-btn', 'mode-audition-btn', 'recipes-btn', 'modulate-btn', 'voice-leading-btn', 'quick-search-jump-btn', 'ext-mode-select',
      'cof-wheel-container', 'section-tabs', 'play-loop-btn', 'play-arrangement-btn', 'song-builder-btn', 'section-flow-bar',
      'suggest-section-btn', 'save-prog-btn', 'copy-section-btn', 'mobile-prog-bar', 'quick-chord-input', 'quick-chord-clear-btn', 'quick-chord-apply-btn',
      'nl-director-bar', 'nl-director-label', 'nl-director-source-pill', 'nl-director-input', 'nl-director-clear-btn', 'nl-director-submit-btn', 'nl-director-undo-btn', 'nl-director-status',
      'progression-strip', 'hit-coach-bar', 'compact-match-bar',
      'transpose-down-btn', 'transpose-up-btn', 'undo-chord-btn', 'redo-btn', 'clear-combo-btn', 'clear-section-btn', 'clear-all-btn', 'toggle-arc-viz-btn',
      'prog-summary-text', 'harmonic-arc-box', 'harmonic-arc-viz', 'intel-tab-songs', 'intel-tab-song', 'intel-tab-voicings', 'intel-tab-lyrics', 'intel-tab-beats',
      'panel-songs', 'panel-song-builder', 'song-blueprint-select', 'blueprint-keep-active-chk', 'apply-blueprint-btn', 'fill-missing-sections-btn',
      'builder-energy-viz', 'builder-arrangement-bar', 'builder-transition-coach', 'builder-play-song-btn', 'builder-clear-all-btn', 'song-parts-grid',
      'panel-voicings', 'panel-lyrics', 'panel-beats', 'beat-active-badge', 'beat-symbol-legend', 'beat-step-status',
      'beat-gen-style-select', 'spark-beat-btn', 'beat-lock-melody-btn', 'beat-syncopate-btn', 'beat-halftime-btn',
      'beat-play-only-btn', 'beat-fill-now-btn', 'drum-kit-select', 'swing-slider', 'swing-readout', 'fill-freq-select',
      'beat-bank-all-btn', 'beat-bank-1-btn', 'beat-bank-2-btn', 'beat-load-preset-btn', 'beat-variation-btn', 'beat-pin-section-btn', 'beat-clear-btn', 'beat-step-grid', 'narrowing-title',
      'narrowing-count-badge', 'originality-badge', 'narrowing-bar-fill', 'era-sparkline', 'next-chords-bar',
      'match-pattern-btn', 'match-exact-btn', 'pos-any-btn', 'pos-start-btn',
      'genre-filter-select', 'era-filter-select', 'sort-order-select', 'starred-only-btn', 'reset-song-filters-btn', 'song-search-input', 'song-search-clear-btn', 'search-scope-btn', 'song-list', 'voicing-chord-title',
      'piano-diagram-box', 'guitar-diagram-box', 'lefty-guitar-btn',
      'guitar-shape-prev-btn', 'guitar-shape-label', 'guitar-shape-next-btn', 'active-capo-banner',
      'fretboard-play-arp-btn', 'fretboard-play-hook-btn', 'fretboard-label-btn', 'fretboard-mode-btn',
      'lens-voicing-btn', 'lens-arp-btn', 'lens-hook-btn', 'lens-full-btn', 'fretboard-viz', 'capo-advisor-list', 'scale-notes-bar',
      'lyric-section-label', 'rhyme-scheme-badge', 'lyric-bars-select', 'stamp-chords-btn', 'sync-lyrics-to-melody-btn', 'clear-lyrics-btn',
      'lyric-editor', 'syllable-meter-list', 'rhyme-helper-bar',
      'arrangement-chain', 'add-arr-section-select', 'add-arr-btn', 'clear-arr-btn',
      'melody-toggle-btn', 'section-harmony-chip', 'melody-body', 'octave-down-btn', 'octave-up-btn',
      'octave-readout', 'piano-size-btn', 'melody-style-select', 'spark-melody-btn',
      'melody-rec-btn', 'mic-pitch-btn', 'mic-note-readout', 'harmony-voice-btn', 'syncopate-melody-btn', 'echo-motif-btn', 'snap-key-btn',
      'mutate-melody-btn', 'clear-melody-btn', 'hook-dna-bar', 'melody-bar-strip', 'melody-bar-tabs', 'clear-melody-bar-btn', 'melody-roll', 'playable-piano',
      'mobile-bottom-nav', 'mob-nav-wheel', 'mob-nav-songs', 'mob-songs-count', 'mob-nav-zen',
      'mob-play-btn', 'mob-nav-melody', 'mob-nav-tools', 'mob-nav-vault',
      'zen-stage', 'zen-key-select', 'zen-mode-select', 'zen-bpm-down-btn', 'zen-bpm-btn', 'zen-bpm-up-btn', 'zen-exit-btn',
      'zen-section-tabs', 'zen-section-btn', 'zen-save-seq-btn', 'zen-load-seq-btn', 'zen-saved-count',
      'zen-prog-strip', 'zen-undo-btn', 'zen-clear-btn',
      'zen-seq-dialog', 'zen-seq-save-now-btn', 'close-zen-seq-btn', 'zen-seq-target-label',
      'zen-seq-saved-list', 'zen-seq-recent-list', 'zen-seq-open-vault-btn',
      'zen-wheel-stage', 'zen-wheel-container', 'zen-zoom-btn', 'zen-pad-mode-btn', 'zen-7ths-btn', 'zen-groove-btn', 'zen-sound-btn',
      'zen-melody-bar', 'zen-play-btn', 'zen-spark-btn', 'zen-melody-spark-btn', 'zen-melody-rec-btn', 'zen-melody-clear-btn', 'zen-melody-steps',
      'zen-keyboard-box', 'zen-oct-down-btn', 'zen-oct-label', 'zen-oct-up-btn', 'zen-piano',
      'reharm-popover', 'recipes-dialog', 'recipes-list', 'close-recipes-btn',
      'projects-dialog', 'save-project-btn', 'export-json-btn', 'import-json-btn', 'import-json-input',
      'vault-workspace-input', 'vault-sync-now-btn',
      'vault-tab-songs', 'vault-tab-progs', 'vault-tab-favs', 'vault-tab-cloud',
      'vault-panel-songs', 'vault-panel-progs', 'vault-panel-favs', 'vault-panel-cloud',
      'projects-list', 'saved-progs-list', 'starred-songs-list', 'cloud-billing-panel', 'close-projects-btn',
      'export-hub-dialog', 'export-scope-select', 'close-export-hub-btn',
      'hub-exp-midi-btn', 'hub-exp-wav-btn', 'hub-exp-stems-btn', 'hub-exp-chordpro-btn',
      'hub-exp-abc-btn', 'hub-exp-xml-btn', 'hub-exp-tab-btn', 'hub-exp-leadsheet-btn',
      'hub-exp-md-btn', 'hub-exp-json-btn', 'export-preview-pre', 'copy-export-preview-btn',
      'ai-cowrite-dialog', 'close-ai-cowrite-btn', 'ai-prompt-input', 'ai-generate-btn', 'ai-direct-modify-btn', 'ai-result-box', 'ai-apply-btn',
      'modulate-dialog', 'modulate-list', 'close-modulate-btn',
      'copy-section-dialog', 'copy-lift-octave-chk', 'copy-target-list', 'close-copy-section-btn',
      'guide-dialog', 'close-guide-btn',
      'lead-sheet-dialog', 'lead-sheet-pre',
      'copy-lead-sheet-btn', 'print-lead-sheet-btn', 'close-lead-sheet-btn',
      'toast-banner', 'theory-tooltip'
    ];

    function camelCase(id) {
      return id.replace(/-([a-z0-9])/g, function (_, ch) { return ch.toUpperCase(); });
    }

    for (var i = 0; i < ids.length; i++) {
      dom[camelCase(ids[i])] = document.getElementById(ids[i]);
    }
  }

  function init() {
    var loadedFromShareHash = Boolean(global.location && global.location.hash && global.location.hash.indexOf('#s=') === 0);
    var priorLocalBackup = null;
    if (loadedFromShareHash) {
      try {
        var priorRaw = global.localStorage.getItem(STORAGE_KEY);
        if (priorRaw) {
          var priorParsed = JSON.parse(priorRaw);
          if (priorParsed && priorParsed.sections) {
            var hasData = SECTION_NAMES.some(function (sn) {
              var sec = priorParsed.sections[sn];
              return sec && ((sec.chords && sec.chords.length > 0) || (sec.lyrics && sec.lyrics.trim()));
            });
            if (hasData) priorLocalBackup = normalizeLoadedState(priorParsed);
          }
        }
      } catch (e) {}
    }

    for (var s = 0; s < SECTION_NAMES.length; s++) {
      if (state.sections && state.sections[SECTION_NAMES[s]]) {
        ensureSectionBeats(state.sections[SECTION_NAMES[s]]);
        Melody.normalizeSectionMelody(state.sections[SECTION_NAMES[s]]);
      }
    }
    cacheDom();
    initTheoryTooltips();
    populateStaticSelectors();
    wheelController = Wheel.createWheel(dom.cofWheelContainer, handleWedgeActivate, handleBezelSelect);
    if (dom.zenWheelContainer) {
      zenWheelController = Wheel.createWheel(dom.zenWheelContainer, handleZenWedgeActivate, handleBezelSelect, {
        isZen: true,
        onHubKeyClick: toggleZenWheelZoom,
        onWedgeTouchPreview: previewZenWedgeAudio
      });
    }
    if (Visuals && Visuals.initStudioVisualizer) {
      Visuals.initStudioVisualizer(dom.audioVisualizer, function () {
        return state.vizMode || 'spectrum';
      });
    } else {
      Wheel.initVisualizer(dom.audioVisualizer);
    }
    bindEvents();
    if (Audio && Audio.onAudioStateChange) {
      Audio.onAudioStateChange(syncAudioUnlockPill);
    }
    setMobileView('zen');
    renderAll();
    if (global.addEventListener) {
      var onUnloadFlush = function () { flushSaveState(false); };
      global.addEventListener('pagehide', onUnloadFlush);
      global.addEventListener('beforeunload', onUnloadFlush);
    }
    updateCloudStatusBadge();
    if (Cloud && Cloud.initCloud) {
      Cloud.initCloud(function (st, counts) {
        updateCloudStatusBadge(st, counts);
        updateZenSavedCount();
        if (dom.projectsDialog && dom.projectsDialog.open) renderVaultModal();
        if (dom.zenSeqDialog && dom.zenSeqDialog.open) renderZenSeqDialog();
      });
      if (priorLocalBackup && Cloud.saveSong) {
        Cloud.saveSong(priorLocalBackup, (priorLocalBackup.title || 'Previous Sketch') + ' (Auto-Backup)');
      }
    }
    if (loadedFromShareHash) {
      saveState();
      try {
        if (global.history && global.history.replaceState) {
          global.history.replaceState(null, '', global.location.pathname + global.location.search);
        }
      } catch (e) {}
      showToast('Loaded shared song "' + state.title + '"!' + (priorLocalBackup ? ' (Previous local song backed up to Vault)' : ''));
    }
  }

  document.addEventListener('DOMContentLoaded', init);

  NS.App = {
    getState: function () { return state; },
    renderAll: renderAll,
    showTooltipForElement: showTooltipForElement,
    hideTooltip: hideTheoryTooltip,
    toggleLoopPlayback: toggleLoopPlayback
  };
})(window);
