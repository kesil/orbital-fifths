(function (global) {
  'use strict';

  var NS = (global.OrbitalFifths = global.OrbitalFifths || {});

  var VAULT_STORAGE_PREFIX = 'orbital_fifths_vault_v7_';
  var VAULT_KEYS_STORAGE_KEY = 'orbital_fifths_vault_keys_v7';
  var MIGRATED_FLAG_KEY = 'orbital_fifths_migrated_v7';
  var LEGACY_VAULT_KEY = 'orbital_fifths_vault_v5';
  var LEGACY_PROJECTS_KEY = 'orbital_fifths_saved_projects_v1';
  var WORKSPACE_STORAGE_KEY = 'orbital_fifths_workspace_v5';
  var PROD_API_ORIGIN = 'https://orbital-fifths-etg6xnbqga-uc.a.run.app';

  function randomHex(byteLen) {
    var out = '';
    try {
      if (global.crypto && global.crypto.getRandomValues) {
        var bytes = new Uint8Array(byteLen);
        global.crypto.getRandomValues(bytes);
        for (var i = 0; i < bytes.length; i++) {
          out += ('0' + bytes[i].toString(16)).slice(-2);
        }
        return out;
      }
    } catch (e) {}
    for (var j = 0; j < byteLen * 2; j++) {
      out += Math.floor(Math.random() * 16).toString(16);
    }
    return out;
  }

  function isFileProtocol() {
    try {
      return Boolean(global.location && global.location.protocol === 'file:');
    } catch (e) {
      return false;
    }
  }

  function readKeysMap() {
    try {
      var raw = global.localStorage.getItem(VAULT_KEYS_STORAGE_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function writeKeysMap(map) {
    try {
      global.localStorage.setItem(VAULT_KEYS_STORAGE_KEY, JSON.stringify(map || {}));
    } catch (e) {}
  }

  function getApiBase() {
    try {
      var loc = global.location;
      if (!loc || loc.protocol === 'file:') return PROD_API_ORIGIN;
      if (loc.hostname && loc.hostname.indexOf('github.io') !== -1) return PROD_API_ORIGIN;
      return '';
    } catch (e) {
      return PROD_API_ORIGIN;
    }
  }

  function sanitizeWorkspace(ws) {
    var base = String(ws || '').split('#')[0];
    var cleaned = base.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40);
    return cleaned || 'default';
  }

  function getWorkspace() {
    try {
      var saved = global.localStorage.getItem(WORKSPACE_STORAGE_KEY);
      if (saved && saved.trim()) {
        return sanitizeWorkspace(saved);
      }
      var fresh = 'ws_' + randomHex(6);
      global.localStorage.setItem(WORKSPACE_STORAGE_KEY, fresh);
      var keys = readKeysMap();
      keys[fresh] = 'vk_' + randomHex(16);
      writeKeysMap(keys);
      return fresh;
    } catch (e) {
      return 'default';
    }
  }

  function getWorkspaceKey(ws) {
    var clean = sanitizeWorkspace(ws || getWorkspace());
    var keys = readKeysMap();
    if (clean !== 'default' && !keys[clean]) {
      keys[clean] = 'vk_' + randomHex(16);
      writeKeysMap(keys);
    }
    return keys[clean] || '';
  }

  function getShareableWorkspaceToken() {
    var ws = getWorkspace();
    var k = getWorkspaceKey(ws);
    return k ? (ws + '#' + k) : ws;
  }

  function setWorkspace(rawInput) {
    var str = String(rawInput || '').trim();
    var hashIdx = str.indexOf('#');
    var wsPart = hashIdx !== -1 ? str.slice(0, hashIdx) : str;
    var keyPart = hashIdx !== -1 ? str.slice(hashIdx + 1).trim() : '';
    var clean = sanitizeWorkspace(wsPart);
    try {
      global.localStorage.setItem(WORKSPACE_STORAGE_KEY, clean);
      if (keyPart) {
        var keys = readKeysMap();
        keys[clean] = keyPart.slice(0, 96);
        writeKeysMap(keys);
      } else if (clean !== 'default') {
        getWorkspaceKey(clean);
      }
    } catch (e) {}
    return clean;
  }

  function vaultStorageKeyFor(ws) {
    return VAULT_STORAGE_PREFIX + sanitizeWorkspace(ws || getWorkspace());
  }

  function defaultVault(ws) {
    var activeWs = sanitizeWorkspace(ws || getWorkspace());
    return {
      workspace: activeWs,
      songs: [],
      progressions: [],
      favorites: [],
      deletedIds: [],
      updatedAt: Date.now()
    };
  }

  function readLocalVault() {
    var ws = getWorkspace();
    var vault = defaultVault(ws);
    try {
      var raw = global.localStorage.getItem(vaultStorageKeyFor(ws));
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          vault.songs = Array.isArray(parsed.songs) ? parsed.songs : [];
          vault.progressions = Array.isArray(parsed.progressions) ? parsed.progressions : [];
          vault.favorites = Array.isArray(parsed.favorites) ? parsed.favorites : [];
          vault.deletedIds = Array.isArray(parsed.deletedIds) ? parsed.deletedIds.slice(-400) : [];
          vault.updatedAt = parsed.updatedAt || Date.now();
        }
      }
      // Migrate legacy v4/v5 snapshots once into the user's initial workspace
      if (!global.localStorage.getItem(MIGRATED_FLAG_KEY)) {
        var migrated = false;
        var existingSongIds = {};
        vault.songs.forEach(function (s) { if (s && s.id) existingSongIds[s.id] = true; });
        var v5Raw = global.localStorage.getItem(LEGACY_VAULT_KEY);
        if (v5Raw) {
          var v5Obj = JSON.parse(v5Raw);
          if (v5Obj && typeof v5Obj === 'object') {
            ['songs', 'progressions', 'favorites'].forEach(function (lk) {
              if (Array.isArray(v5Obj[lk]) && v5Obj[lk].length > 0) {
                var seen = {};
                vault[lk].forEach(function (x) { if (x && x.id) seen[x.id] = true; });
                v5Obj[lk].forEach(function (x) {
                  if (x && x.id && !seen[x.id]) {
                    vault[lk].push(x);
                    seen[x.id] = true;
                    migrated = true;
                  }
                });
              }
            });
          }
        }
        var legacyRaw = global.localStorage.getItem(LEGACY_PROJECTS_KEY);
        if (legacyRaw) {
          var legacyList = JSON.parse(legacyRaw);
          if (Array.isArray(legacyList) && legacyList.length > 0) {
            legacyList.forEach(function (item) {
              if (item && item.id && !existingSongIds[item.id]) {
                vault.songs.push(item);
                existingSongIds[item.id] = true;
                migrated = true;
              }
            });
          }
        }
        if (migrated) writeLocalVault(vault);
        global.localStorage.setItem(MIGRATED_FLAG_KEY, '1');
      }
    } catch (e) {}
    return vault;
  }

  function writeLocalVault(vault) {
    var ws = getWorkspace();
    try {
      var delSet = {};
      var delIds = Array.isArray(vault.deletedIds) ? vault.deletedIds.slice(-400) : [];
      delIds.forEach(function (id) { if (id) delSet[String(id)] = true; });
      var clean = {
        workspace: ws,
        songs: (Array.isArray(vault.songs) ? vault.songs : []).filter(function (x) { return x && x.id && !delSet[String(x.id)]; }).slice(0, 200),
        progressions: (Array.isArray(vault.progressions) ? vault.progressions : []).filter(function (x) { return x && x.id && !delSet[String(x.id)]; }).slice(0, 200),
        favorites: (Array.isArray(vault.favorites) ? vault.favorites : []).filter(function (x) { return x && x.id && !delSet[String(x.id)]; }).slice(0, 200),
        deletedIds: delIds,
        updatedAt: Date.now()
      };
      global.localStorage.setItem(vaultStorageKeyFor(ws), JSON.stringify(clean));
      return clean;
    } catch (e) {
      return vault;
    }
  }

  var statusListener = null;
  var lastCloudStatus = {
    ok: false,
    mode: 'local',
    projectId: 'orbital-fifths-3590',
    region: 'us-central1',
    bucket: 'orbital-fifths-3590-vault',
    billingEnabled: true,
    billingAccountMasked: '••••-0EC81B',
    workspace: 'default',
    counts: { songs: 0, progressions: 0, favorites: 0 },
    storageBytes: 0,
    telemetry: {
      vaultReads: 0,
      vaultWrites: 0,
      aiCalls: 0,
      promptTokens: 0,
      candidatesTokens: 0,
      estimatedCostUsd: 0
    },
    budgetCapUsd: 5.0
  };

  function getVault() {
    return readLocalVault();
  }

  function getCounts() {
    var v = readLocalVault();
    return {
      songs: v.songs.length,
      progressions: v.progressions.length,
      favorites: v.favorites.length
    };
  }

  function notifyStatus(nextStatus) {
    if (nextStatus && typeof nextStatus === 'object') {
      lastCloudStatus = Object.assign({}, lastCloudStatus, nextStatus);
    }
    if (typeof statusListener === 'function') {
      try {
        statusListener(lastCloudStatus, getCounts());
      } catch (e) {}
    }
  }

  function buildVaultHeaders(extra) {
    var ws = getWorkspace();
    var h = Object.assign({ 'X-Vault-Workspace': ws }, extra || {});
    var key = getWorkspaceKey(ws);
    if (key) h['X-Vault-Key'] = key;
    return h;
  }

  function apiFetch(path, opts) {
    var url = getApiBase() + path;
    var nextOpts = Object.assign({}, opts || {});
    nextOpts.headers = buildVaultHeaders(nextOpts.headers);
    return global.fetch(url, nextOpts).then(function (resp) {
      return resp.json().catch(function () { return {}; }).then(function (data) {
        if (!resp.ok) {
          var err = new Error((data && data.error) || ('HTTP ' + resp.status));
          err.status = resp.status;
          throw err;
        }
        return data;
      });
    });
  }

  function fetchCloudStatus() {
    var ws = getWorkspace();
    return apiFetch('/api/cloud/status?workspace=' + encodeURIComponent(ws), { method: 'GET' })
      .then(function (data) {
        notifyStatus(data);
        return data;
      })
      .catch(function () {
        notifyStatus({ ok: false, workspace: ws, counts: getCounts() });
        return lastCloudStatus;
      });
  }

  function upsertLocal(listKey, item) {
    var v = readLocalVault();
    var arr = v[listKey].filter(function (x) { return x && x.id !== item.id; });
    arr.unshift(item);
    v[listKey] = arr.slice(0, 200);
    v.deletedIds = (v.deletedIds || []).filter(function (d) { return String(d) !== String(item.id); });
    return writeLocalVault(v);
  }

  function deleteLocal(listKey, id) {
    var v = readLocalVault();
    var sid = String(id);
    v[listKey] = v[listKey].filter(function (x) { return x && String(x.id) !== sid; });
    var dels = Array.isArray(v.deletedIds) ? v.deletedIds.filter(function (d) { return String(d) !== sid; }) : [];
    dels.push(sid);
    v.deletedIds = dels.slice(-400);
    return writeLocalVault(v);
  }

  function remoteUpsert(kind, item) {
    var ws = getWorkspace();
    return apiFetch('/api/vault/item', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspace: ws, kind: kind, item: item })
    }).then(function (res) {
      if (res && res.telemetry) {
        notifyStatus({
          ok: true,
          mode: res.mode || lastCloudStatus.mode,
          counts: res.counts || getCounts(),
          telemetry: res.telemetry
        });
      }
      return res;
    }).catch(function () {
      notifyStatus({ counts: getCounts() });
      return { ok: false, offline: true };
    });
  }

  function saveSong(stateObj, customTitle) {
    var Theory = NS.Theory;
    var preferFlats = Theory.shouldPreferFlats(stateObj.tonicPc || 0, stateObj.modeKey || 'major');
    var modeName = (Theory.MODES[stateObj.modeKey] && Theory.MODES[stateObj.modeKey].shortName) || 'Major';
    var keyLabel = Theory.getNoteName(stateObj.tonicPc || 0, preferFlats) + ' ' + modeName;
    var item = {
      id: 'song_' + Date.now() + '_' + Math.random().toString(16).slice(2, 6),
      title: (customTitle || stateObj.title || 'Untitled Song Sketch').trim(),
      keyLabel: keyLabel,
      bpm: stateObj.bpm || 100,
      savedAt: Date.now(),
      data: JSON.parse(JSON.stringify(stateObj))
    };
    upsertLocal('songs', item);
    notifyStatus({ counts: getCounts() });
    return remoteUpsert('song', item).then(function (res) {
      return { item: item, remote: res };
    });
  }

  function saveProgression(progObj) {
    var item = Object.assign({
      id: 'prog_' + Date.now() + '_' + Math.random().toString(16).slice(2, 6),
      savedAt: Date.now()
    }, progObj);
    upsertLocal('progressions', item);
    notifyStatus({ counts: getCounts() });
    return remoteUpsert('progression', item).then(function (res) {
      return { item: item, remote: res };
    });
  }

  function isFavoriteSong(songId) {
    var v = readLocalVault();
    for (var i = 0; i < v.favorites.length; i++) {
      if (String(v.favorites[i].songId || v.favorites[i].id) === String(songId)) {
        return true;
      }
    }
    return false;
  }

  function toggleFavoriteSong(songObj) {
    var sid = String(songObj.id || (songObj.title + '_' + songObj.artist));
    var favId = 'fav_' + sid;
    if (isFavoriteSong(sid)) {
      deleteLocal('favorites', favId);
      // Also check legacy id == sid
      deleteLocal('favorites', sid);
      notifyStatus({ counts: getCounts() });
      var wsDel = getWorkspace();
      return apiFetch('/api/vault/item?workspace=' + encodeURIComponent(wsDel) + '&kind=favorite&id=' + encodeURIComponent(favId), {
        method: 'DELETE'
      }).then(function () {
        return { starred: false };
      }).catch(function () {
        return { starred: false };
      });
    }

    var favItem = {
      id: favId,
      songId: sid,
      title: songObj.title,
      artist: songObj.artist,
      year: songObj.year,
      genre: songObj.genre,
      bpm: songObj.bpm,
      chords: (songObj.chords || []).slice(),
      originalKey: songObj.originalKey || '',
      savedAt: Date.now()
    };
    upsertLocal('favorites', favItem);
    notifyStatus({ counts: getCounts() });
    return remoteUpsert('favorite', favItem).then(function () {
      return { starred: true, item: favItem };
    });
  }

  function deleteItem(kind, id) {
    var map = { song: 'songs', progression: 'progressions', favorite: 'favorites' };
    var listKey = map[kind];
    if (listKey) deleteLocal(listKey, id);
    notifyStatus({ counts: getCounts() });
    var ws = getWorkspace();
    return apiFetch('/api/vault/item?workspace=' + encodeURIComponent(ws) + '&kind=' + encodeURIComponent(kind) + '&id=' + encodeURIComponent(id), {
      method: 'DELETE'
    }).then(function (res) {
      if (res && res.counts) notifyStatus({ ok: true, mode: res.mode, counts: res.counts });
      return res;
    }).catch(function () {
      return { ok: false, offline: true };
    });
  }

  function buildClientTheoryFallback(payload) {
    var Theory = NS.Theory;
    var p = payload || {};
    var promptTxt = String(p.prompt || '').toLowerCase();
    var tonicPc = typeof p.tonicPc === 'number' ? Theory.mod12(p.tonicPc) : 0;
    var modeKey = String(p.modeKey || 'major').toLowerCase();
    var secName = String(p.sectionName || 'Chorus');
    var preferFlats = Theory.shouldPreferFlats(tonicPc, modeKey);
    var ch = function (offset, ext) {
      var note = Theory.getNoteName(tonicPc + offset, preferFlats);
      return note + (ext || '');
    };
    var isMinor = modeKey === 'minor' || modeKey === 'dorian' || modeKey === 'phrygian';

    if (promptTxt.indexOf('jazz') !== -1 || promptTxt.indexOf('soul') !== -1 || promptTxt.indexOf('neo') !== -1) {
      return {
        title: 'Velvet Late Night',
        chords: isMinor ? [ch(0, 'm7'), ch(5, 'm9'), ch(10, '7'), ch(3, 'maj7')] : [ch(2, 'm9'), ch(7, '13'), ch(0, 'maj9'), ch(9, 'm7')],
        chordBeats: [4, 4, 4, 4],
        melodyStyle: 'soul',
        lyrics: 'Neon streetlights soften in the rain\nEvery chord remembers your name\nHold the pocket slow till morning comes\nSpinning golden tape inside the hum',
        coachNote: 'Client Theory Fallback: 9th and 13th tensions with smooth ii–V–I–vi voice leading.'
      };
    }
    if (promptTxt.indexOf('dark') !== -1 || promptTxt.indexOf('moody') !== -1 || promptTxt.indexOf('cinematic') !== -1 || isMinor) {
      return {
        title: 'Midnight Skyline',
        chords: [ch(0, 'm'), ch(8, 'maj7'), ch(5, 'm'), ch(7, '7')],
        chordBeats: [4, 4, 2, 2],
        melodyStyle: 'lyrical',
        lyrics: 'Shadows stretch across the boulevard\nEvery promise echoes in the dark\nStill we climb above the static glow\nFinding sparks where silver rivers flow',
        coachNote: 'Client Theory Fallback: minor progression splitting the final cadence for forward pull.'
      };
    }
    if (promptTxt.indexOf('anthem') !== -1 || promptTxt.indexOf('lift') !== -1 || promptTxt.indexOf('chorus') !== -1 || promptTxt.indexOf('pop') !== -1) {
      return {
        title: 'Horizon Lights',
        chords: [ch(0), ch(7) + '/' + Theory.getNoteName(tonicPc + 11, preferFlats), ch(9, 'm'), ch(5)],
        chordBeats: [4, 4, 4, 4],
        melodyStyle: secName === 'Chorus' ? 'chorusLift' : 'hitHook',
        lyrics: 'Turn it louder till the ceiling shakes\nEvery heartbeat wide awake\nGolden lightning running through our veins\nDancing right through the summer rain',
        coachNote: 'Client Theory Fallback: inverted I–V/7–vi–IV bass walkdown with anthem lift.'
      };
    }
    if (promptTxt.indexOf('indie') !== -1 || promptTxt.indexOf('nostalg') !== -1 || promptTxt.indexOf('heartbreak') !== -1) {
      return {
        title: 'Polaroid Static',
        chords: [ch(0), ch(5, 'maj7'), ch(5, 'm'), ch(0)],
        chordBeats: [4, 4, 4, 4],
        melodyStyle: 'arpeggio',
        lyrics: 'Faded speakers buzzing in the hall\nPolaroids still hanging on the wall\nBorrowing a minor sigh of blue\nEverything turns gold when near to you',
        coachNote: 'Client Theory Fallback: nostalgic IVmaj7 → iv borrowed minor sigh cadence.'
      };
    }
    return {
      title: 'Orbit Sketch',
      chords: [ch(0), ch(7), ch(9, 'm7'), ch(5, 'maj7')],
      chordBeats: [4, 4, 4, 4],
      melodyStyle: 'tresillo',
      lyrics: 'Catch the rhythm spinning round the wheel\nSaying everything we used to feel\nKeep the groove alive until dawn breaks\nEvery melody is ours to make',
      coachNote: 'Client Theory Fallback: tonic anchor paired with a 3-3-2 tresillo groove.'
    };
  }

  function syncVault() {
    var ws = getWorkspace();
    var local = readLocalVault();
    return apiFetch('/api/vault/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        workspace: ws,
        songs: local.songs,
        progressions: local.progressions,
        favorites: local.favorites,
        deletedIds: local.deletedIds || []
      })
    }).then(function (merged) {
      writeLocalVault(merged);
      notifyStatus({
        ok: true,
        mode: merged.mode || lastCloudStatus.mode,
        workspace: merged.workspace || ws,
        counts: merged.counts || getCounts(),
        telemetry: merged.telemetry || lastCloudStatus.telemetry
      });
      return merged;
    });
  }

  function requestAiCoWrite(payload) {
    return apiFetch('/api/ai/co-write', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {})
    }).then(function (res) {
      if (res && res.telemetry) {
        notifyStatus({
          ok: true,
          mode: res.mode || lastCloudStatus.mode,
          telemetry: res.telemetry
        });
      }
      return res;
    }).catch(function () {
      return {
        ok: true,
        mode: 'offline',
        source: 'client-theory-engine',
        model: 'local-theory',
        suggestion: buildClientTheoryFallback(payload),
        telemetry: lastCloudStatus.telemetry
      };
    });
  }

  function buildClientModifyFallback(payload) {
    var Theory = NS.Theory;
    var p = payload || {};
    var promptTxt = String(p.prompt || '').toLowerCase();
    var st = (p.stateSummary && typeof p.stateSummary === 'object') ? p.stateSummary : {};
    var curPc = typeof st.tonicPc === 'number' ? Theory.mod12(st.tonicPc) : 0;
    var curMode = String(st.modeKey || 'major').toLowerCase();
    var curBpm = Number(st.bpm) || 100;
    var mod = {};
    var notes = [];

    var bpmMatch = /\b(\d{2,3})\s*bpm\b/.exec(promptTxt);
    if (bpmMatch) {
      mod.bpm = Math.max(45, Math.min(200, Number(bpmMatch[1])));
      notes.push(mod.bpm + ' BPM');
    } else if (promptTxt.indexOf('faster') !== -1 || promptTxt.indexOf('speed up') !== -1) {
      mod.bpm = Math.max(45, Math.min(200, curBpm + 16));
      notes.push(mod.bpm + ' BPM');
    } else if (promptTxt.indexOf('slower') !== -1 || promptTxt.indexOf('slow down') !== -1 || promptTxt.indexOf('chill') !== -1) {
      mod.bpm = Math.max(45, Math.min(200, curBpm - 14));
      notes.push(mod.bpm + ' BPM');
    }

    var keyM = /\b(?:in|to|key\s+of)\s+([a-g][#b♯♭]?)(?:\s+(major|minor|dorian|mixolydian|lydian|phrygian|maj|min))?\b/i.exec(String(p.prompt || ''));
    if (keyM && Theory.parseNoteName) {
      var parsedNote = Theory.parseNoteName(keyM[1].replace('♯', '#').replace('♭', 'b'));
      if (parsedNote && typeof parsedNote.pc === 'number') {
        mod.tonicPc = parsedNote.pc;
        curPc = parsedNote.pc;
        if (keyM[2]) {
          var mk = keyM[2].toLowerCase();
          mod.modeKey = mk === 'min' ? 'minor' : (mk === 'maj' ? 'major' : mk);
          curMode = mod.modeKey;
        }
        notes.push('key ' + Theory.getNoteName(curPc, true) + ' ' + curMode);
      }
    }
    if (!mod.modeKey) {
      if (promptTxt.indexOf('dark') !== -1 || promptTxt.indexOf('minor') !== -1 || promptTxt.indexOf('moody') !== -1 || promptTxt.indexOf('sad') !== -1) {
        mod.modeKey = 'minor';
        curMode = 'minor';
        notes.push('minor mode');
      } else if (promptTxt.indexOf('bright') !== -1 || promptTxt.indexOf('happy') !== -1 || promptTxt.indexOf('uplift') !== -1) {
        mod.modeKey = 'major';
        curMode = 'major';
        notes.push('major mode');
      }
    }

    if (promptTxt.indexOf('rhodes') !== -1) { mod.instrument = 'rhodes'; notes.push('Rhodes EP'); }
    else if (promptTxt.indexOf('guitar') !== -1 || promptTxt.indexOf('acoustic') !== -1) { mod.instrument = 'guitar'; notes.push('Acoustic Guitar'); }
    else if (promptTxt.indexOf('synth') !== -1 || promptTxt.indexOf('pad') !== -1) { mod.instrument = 'synthPad'; notes.push('Warm Synth'); }

    if (promptTxt.indexOf('trap') !== -1 || promptTxt.indexOf('808') !== -1) {
      mod.groove = 'trap'; mod.drumKit = 'tr808'; mod.beatAction = 'spark'; mod.beatGenStyle = 'trap808'; notes.push('Trap 808 beat');
    } else if (promptTxt.indexOf('boom-bap') !== -1 || promptTxt.indexOf('boom bap') !== -1 || promptTxt.indexOf('lo-fi') !== -1) {
      mod.groove = 'boomBap'; mod.drumKit = 'vintage'; mod.swing = 32; mod.beatAction = 'spark'; mod.beatGenStyle = 'boomBap'; notes.push('Boom-Bap swing');
    } else if (promptTxt.indexOf('4-on-the-floor') !== -1 || promptTxt.indexOf('four on the floor') !== -1 || promptTxt.indexOf('house') !== -1) {
      mod.groove = 'fourFloor'; mod.beatAction = 'spark'; mod.beatGenStyle = 'fourFloor'; notes.push('4-On-Floor groove');
    }
    if (/\b(?:no|without|remove)\s+(?:harmony|\+?3rd)\b/.test(promptTxt)) {
      mod.harmonyVoice = false; notes.push('harmony off');
    } else if (promptTxt.indexOf('harmony') !== -1 || promptTxt.indexOf('+3rd') !== -1) {
      mod.harmonyVoice = true; notes.push('+3rd harmony');
    }
    if (/\b(?:no|clear|remove|delete)\s+(?:melody|hook|topline|lead)\b/.test(promptTxt)) {
      mod.melodyAction = 'clear'; notes.push('clear melody');
    } else if (promptTxt.indexOf('melody') !== -1 || promptTxt.indexOf('hook') !== -1 || promptTxt.indexOf('soulful') !== -1) {
      mod.melodyAction = 'generate';
      mod.melodyStyle = promptTxt.indexOf('soul') !== -1 ? 'soul' : 'hitHook';
      notes.push('melody');
    }
    if (/\bunmute\s+(?:all|everything|chords?)\b/.test(promptTxt)) {
      mod.muteChords = false; mod.muteBass = false; mod.muteMelody = false; mod.muteDrums = false; notes.push('unmute stems');
    } else if (/\b(?:no|mute)\s+chords?\b/.test(promptTxt)) {
      mod.muteChords = true; notes.push('chords muted');
    }
    var preferFlats = Theory.shouldPreferFlats(curPc, curMode);
    var ch = function (off, ext) { return Theory.getNoteName(curPc + off, preferFlats) + (ext || ''); };
    if (promptTxt.indexOf('jazz') !== -1 || promptTxt.indexOf('9th') !== -1 || promptTxt.indexOf('7th') !== -1) {
      mod.chords = [ch(2, 'm9'), ch(7, '13'), ch(0, 'maj9'), ch(9, 'm7')];
      mod.chordBeats = [4, 4, 4, 4];
      notes.push('lush 9th chords');
    } else if (promptTxt.indexOf('dark') !== -1 || promptTxt.indexOf('trap') !== -1) {
      mod.chords = [ch(0, 'm'), ch(8, 'maj7'), ch(5, 'm'), ch(7, '7')];
      mod.chordBeats = [4, 4, 4, 4];
      notes.push('dark minor chords');
    }
    if (notes.length === 0) {
      mod.chords = [ch(0), ch(7), ch(9, 'm7'), ch(5, 'maj7')];
      mod.chordBeats = [4, 4, 4, 4];
      mod.beatAction = 'spark';
      mod.beatGenStyle = 'smartSection';
      notes.push('chord & beat refresh');
    }
    mod.summary = 'Client Theory Fallback: ' + notes.join(', ') + '.';
    return mod;
  }

  function requestAiModify(payload) {
    return apiFetch('/api/ai/modify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {})
    }).then(function (res) {
      if (res && res.telemetry) {
        notifyStatus({
          ok: true,
          mode: res.mode || lastCloudStatus.mode,
          telemetry: res.telemetry
        });
      }
      return res;
    }).catch(function (err) {
      if (err && (err.status === 400 || err.status === 429)) {
        throw err;
      }
      return {
        ok: true,
        mode: 'offline',
        source: 'client-theory-engine',
        model: 'local-theory',
        modification: buildClientModifyFallback(payload),
        telemetry: lastCloudStatus.telemetry
      };
    });
  }

  function initCloud(onStatusChange, manualSync) {
    statusListener = onStatusChange;
    notifyStatus({ workspace: getWorkspace(), counts: getCounts() });
    if (isFileProtocol() && !manualSync) {
      notifyStatus({ ok: false, mode: 'offline', workspace: getWorkspace(), counts: getCounts() });
      return Promise.resolve(lastCloudStatus);
    }
    return syncVault().then(function () {
      return fetchCloudStatus();
    }).catch(function () {
      return fetchCloudStatus();
    });
  }

  NS.Cloud = {
    initCloud: initCloud,
    getWorkspace: getWorkspace,
    getShareableWorkspaceToken: getShareableWorkspaceToken,
    setWorkspace: setWorkspace,
    getVault: getVault,
    getCounts: getCounts,
    getLastStatus: function () { return lastCloudStatus; },
    saveSong: saveSong,
    saveProgression: saveProgression,
    toggleFavoriteSong: toggleFavoriteSong,
    isFavoriteSong: isFavoriteSong,
    deleteItem: deleteItem,
    syncVault: syncVault,
    fetchCloudStatus: fetchCloudStatus,
    requestAiCoWrite: requestAiCoWrite,
    requestAiModify: requestAiModify
  };
})(window);
