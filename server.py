#!/usr/bin/env python3
"""Local and Cloud Run HTTP server for Orbital Fifths (Static + Cloud Vault, Billing & Vertex AI API)."""

import functools
import gzip
import hashlib
import hmac
import http.server
import json
import os
import re
import socketserver
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
import webbrowser
from collections import OrderedDict

_GZIP_EXTENSIONS = (".html", ".css", ".js", ".svg", ".json")
_GZIP_CACHE = {}
_CACHE_LOCK = threading.Lock()

MAX_ITEM_BODY_BYTES = 131072  # 128 KB cap for /api/vault/item and /api/ai/co-write
MAX_SYNC_BODY_BYTES = 524288  # 512 KB cap for batch sync and vault.json
MAX_LIST_ITEMS = 200
MAX_DELETED_IDS = 400
MAX_TRACKED_IPS = 2048
AI_RATE_LIMIT_MAX = 25
AI_RATE_LIMIT_WINDOW_SEC = 60.0
VAULT_RATE_LIMIT_MAX = 60
VAULT_RATE_LIMIT_WINDOW_SEC = 60.0
VAULT_READ_RATE_LIMIT_MAX = 180
VAULT_READ_RATE_LIMIT_WINDOW_SEC = 60.0

ALLOWED_ORIGINS = {
    "https://orbital-fifths-etg6xnbqga-uc.a.run.app",
    "https://orbital-fifths-710006479814.us-central1.run.app",
    "https://kesil.github.io",
}
LOCAL_ORIGIN_RE = re.compile(r"^http://(127\.0\.0\.1|localhost)(:\d+)?$", re.I)
STATIC_SUBASSET_RE = re.compile(r"^/(?:css|js)/[A-Za-z0-9_.-]+\.(?:css|js)$")
CSP_POLICY = (
    "default-src 'self'; "
    "script-src 'self'; "
    "style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data:; "
    "media-src 'self' data: blob:; "
    "connect-src 'self' https://orbital-fifths-etg6xnbqga-uc.a.run.app https://orbital-fifths-710006479814.us-central1.run.app; "
    "frame-ancestors 'none'; "
    "base-uri 'self'; "
    "form-action 'self'"
)


class VaultAuthError(PermissionError):
    """Raised when a protected workspace receives a missing or invalid X-Vault-Key."""


class RateLimitError(RuntimeError):
    """Raised when an IP exceeds an API rate limit."""


def _hash_key(raw_key):
    s = str(raw_key or "").strip()
    if not s:
        return ""
    return hashlib.sha256(s.encode("utf-8")).hexdigest()


def _sanitize_workspace(ws):
    cleaned = re.sub(r"[^a-z0-9_-]", "", str(ws or "default").lower())[:40]
    return cleaned or "default"


def _mask_billing_id(raw_id):
    s = str(raw_id or "").strip()
    if "/" in s:
        s = s.split("/")[-1]
    tail = s[-6:] if len(s) >= 6 else s
    return ("••••-" + tail) if tail else "••••-0EC81B"


def _note_names_for_pc(pc):
    names = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]
    return names[pc % 12]


_NOTE_TO_PC = {
    "C": 0, "B#": 0,
    "C#": 1, "DB": 1,
    "D": 2,
    "D#": 3, "EB": 3,
    "E": 4, "FB": 4,
    "F": 5, "E#": 5,
    "F#": 6, "GB": 6,
    "G": 7,
    "G#": 8, "AB": 8,
    "A": 9,
    "A#": 10, "BB": 10,
    "B": 11, "CB": 11,
}
_VALID_SECTIONS = {"Intro", "Verse", "Pre-Chorus", "Chorus", "Bridge", "Outro"}
_VALID_MODES = {"major", "minor", "dorian", "mixolydian", "lydian", "phrygian"}
_VALID_INSTRUMENTS = {
    "feltPiano", "grandPiano", "uprightPiano", "rhodes", "wurlitzer", "clavinet",
    "vibraphone", "celesta", "guitar", "guitar12String", "nylonGuitar", "cleanElectric",
    "chorusGuitar", "concertHarp", "strings", "chamberChoir", "organ", "synthPad",
    "synthPluck", "brassSynth",
}
_VALID_PLAYSTYLES = {"strum", "block", "pad", "arpUp", "arpDown", "arp", "pulse8", "tresillo", "offbeat"}
_VALID_BASSFEELS = {"root", "octave", "fifth", "walking", "syncopated", "pedal", "subDrop"}
_VALID_GROOVES = {
    "pop", "fourFloor", "acoustic", "halfTime", "boomBap", "lofi", "indie",
    "ballad", "shuffle", "bossa", "trap", "reggaeton", "afrobeats", "discoFunk",
    "house", "dnb", "motown", "countryTrain", "synthwave", "click", "chordsOnly", "off",
}
_VALID_DRUM_KITS = {"studio", "neoSoul", "tr808", "vintage", "linn80s", "brush"}
_VALID_BEAT_ACTIONS = {"spark", "syncopate", "halfTime", "lockToMelody", "mutate", "clear"}
_VALID_BEAT_GEN_STYLES = {
    "smartSection", "popAnthem", "fourFloor", "trap808", "boomBap",
    "dembowAfro", "funkGhost", "indieDrive", "acousticWarm", "euclidean",
}
_VALID_LEADS = {
    "vocalLead", "soloViolin", "soloCello", "altoSax", "mutedTrumpet", "fluteLead",
    "whistle", "electricLead", "bellPluck", "kalimba", "marimba", "sawLead",
    "subPluck", "chiptuneLead",
}
_VALID_MELODY_ACTIONS = {
    "generate", "syncopate", "echo1to3", "snapToKey", "mutate",
    "fromLyrics", "clear", "octaveUp", "octaveDown",
}
_VALID_MELODY_STYLES = {
    "hitHook", "tresillo", "pedalAnthem", "callResponse",
    "chorusLift", "lyrical", "soul", "arpeggio",
}
_VALID_EXT_MODES = {"triad", "diatonic7", "maj7", "m7", "7", "sus2", "sus4", "add9", "9", "6"}
_VALID_BLUEPRINTS = {
    "pop-anthem", "indie-story", "synth-dance",
    "neosoul-pocket", "stadium-rock", "classic-soul",
}
_VALID_PLAYBACK = {"playLoop", "playArrangement", "stop"}


def _parse_tonic_pc(raw_name=None, raw_pc=None):
    if raw_name is not None:
        cleaned = str(raw_name).strip().replace("♯", "#").replace("♭", "b").upper()
        if cleaned in _NOTE_TO_PC:
            return _NOTE_TO_PC[cleaned]
    if raw_pc is not None and raw_pc != "":
        try:
            return int(raw_pc) % 12
        except Exception:
            pass
    return None


def _sanitize_ai_modification(raw_mod):
    if not isinstance(raw_mod, dict):
        return {}, False
    clean = {}

    if isinstance(raw_mod.get("summary"), str) and raw_mod["summary"].strip():
        clean["summary"] = raw_mod["summary"].strip()[:240]

    sec = raw_mod.get("targetSection")
    if isinstance(sec, str) and sec.strip() in _VALID_SECTIONS:
        clean["targetSection"] = sec.strip()

    pc = _parse_tonic_pc(raw_mod.get("tonicName"), raw_mod.get("tonicPc"))
    if pc is not None:
        clean["tonicPc"] = pc
        clean["tonicName"] = _note_names_for_pc(pc)

    mode = raw_mod.get("modeKey")
    if isinstance(mode, str) and mode.strip() in _VALID_MODES:
        clean["modeKey"] = mode.strip()

    if raw_mod.get("transposeSemitones") is not None:
        try:
            tr = max(-11, min(11, int(raw_mod["transposeSemitones"])))
            if tr != 0:
                clean["transposeSemitones"] = tr
        except Exception:
            pass

    if raw_mod.get("bpm") is not None:
        try:
            clean["bpm"] = max(45, min(200, int(round(float(raw_mod["bpm"])))))
        except Exception:
            pass

    raw_chords = raw_mod.get("chords")
    if isinstance(raw_chords, list) and raw_chords:
        cleaned_chords = []
        for item in raw_chords[:12]:
            sym = str(item or "").strip()
            if 1 <= len(sym) <= 20:
                cleaned_chords.append(sym)
        if cleaned_chords:
            clean["chords"] = cleaned_chords
            raw_beats = raw_mod.get("chordBeats")
            if isinstance(raw_beats, list) and len(raw_beats) == len(cleaned_chords):
                beats_out = []
                for b in raw_beats:
                    try:
                        bi = int(b)
                        beats_out.append(bi if bi in (2, 4, 8) else 4)
                    except Exception:
                        beats_out.append(4)
                clean["chordBeats"] = beats_out

    enum_fields = (
        ("extMode", _VALID_EXT_MODES),
        ("instrument", _VALID_INSTRUMENTS),
        ("playStyle", _VALID_PLAYSTYLES),
        ("bassFeel", _VALID_BASSFEELS),
        ("groove", _VALID_GROOVES),
        ("drumKit", _VALID_DRUM_KITS),
        ("beatAction", _VALID_BEAT_ACTIONS),
        ("beatGenStyle", _VALID_BEAT_GEN_STYLES),
        ("leadTimbre", _VALID_LEADS),
        ("melodyAction", _VALID_MELODY_ACTIONS),
        ("melodyStyle", _VALID_MELODY_STYLES),
        ("buildFullSongBlueprint", _VALID_BLUEPRINTS),
        ("playback", _VALID_PLAYBACK),
    )
    for field_name, allowed in enum_fields:
        val = raw_mod.get(field_name)
        if isinstance(val, str) and val.strip() in allowed:
            clean[field_name] = val.strip()

    if raw_mod.get("swing") is not None:
        try:
            clean["swing"] = max(0, min(65, int(round(float(raw_mod["swing"])))))
        except Exception:
            pass

    if raw_mod.get("reverbMix") is not None:
        try:
            rv = float(raw_mod["reverbMix"])
            if rv > 1.0:
                rv /= 100.0
            clean["reverbMix"] = round(max(0.0, min(1.0, rv)), 3)
        except Exception:
            pass

    if raw_mod.get("activeCapo") is not None:
        try:
            clean["activeCapo"] = max(0, min(9, int(raw_mod["activeCapo"])))
        except Exception:
            pass

    for bool_field in ("smartVoiceLeading", "harmonyVoice", "muteChords", "muteBass", "muteMelody", "muteDrums", "pinSectionStyle"):
        if isinstance(raw_mod.get(bool_field), bool):
            clean[bool_field] = raw_mod[bool_field]

    raw_arr = raw_mod.get("arrangement")
    if isinstance(raw_arr, list) and raw_arr:
        arr_clean = [str(s).strip() for s in raw_arr[:16] if str(s).strip() in _VALID_SECTIONS]
        if arr_clean:
            clean["arrangement"] = arr_clean

    if isinstance(raw_mod.get("lyrics"), str) and raw_mod["lyrics"].strip():
        clean["lyrics"] = raw_mod["lyrics"].strip()[:2000]

    if isinstance(raw_mod.get("title"), str) and raw_mod["title"].strip():
        clean["title"] = raw_mod["title"].strip()[:80]

    action_keys = [k for k in clean.keys() if k != "summary"]
    return clean, len(action_keys) > 0


def _build_theory_fallback_modification(payload):
    raw_prompt = str(payload.get("prompt") or "").strip()
    prompt = raw_prompt.lower()
    st = payload.get("stateSummary") if isinstance(payload.get("stateSummary"), dict) else {}
    cur_pc = int(st.get("tonicPc") or 0) % 12
    cur_mode = str(st.get("modeKey") or "major").lower()
    if cur_mode not in _VALID_MODES:
        cur_mode = "major"
    cur_bpm = int(st.get("bpm") or 100)
    mod = {}
    notes = []

    # 1. Section target
    for sec in ("Pre-Chorus", "Intro", "Verse", "Chorus", "Bridge", "Outro"):
        sec_pat = r"\bchorus\b(?!\s+(?:guitar|electric)\b)" if sec == "Chorus" else rf"\b{re.escape(sec.lower())}\b"
        if re.search(sec_pat, prompt):
            mod["targetSection"] = sec
            notes.append(f"section -> {sec}")
            break

    # 2. BPM explicit or relative
    bpm_m = re.search(r"\b(\d{2,3})\s*bpm\b", prompt)
    if bpm_m:
        mod["bpm"] = max(45, min(200, int(bpm_m.group(1))))
        notes.append(f"{mod['bpm']} BPM")
    elif any(w in prompt for w in ("faster", "speed up", "double time", "upbeat", "energetic")):
        mod["bpm"] = max(45, min(200, cur_bpm + 16))
        notes.append(f"{mod['bpm']} BPM")
    elif any(w in prompt for w in ("slower", "slow down", "chill", "relaxed", "laid back")):
        mod["bpm"] = max(45, min(200, cur_bpm - 14))
        notes.append(f"{mod['bpm']} BPM")

    # 3. Transposition
    tr_m = re.search(r"transpose(?:\s+(?:it|the\s+song|up|down|by))*\s*([+-]?\d+)", prompt)
    if tr_m:
        tr_val = int(tr_m.group(1))
        if "down" in prompt and tr_val > 0:
            tr_val = -tr_val
        tr_val = max(-11, min(11, tr_val))
        if tr_val != 0:
            mod["transposeSemitones"] = tr_val
            notes.append(f"transpose {tr_val:+d} st")
    elif "half step up" in prompt:
        mod["transposeSemitones"] = 1
        notes.append("transpose +1 st")
    elif "half step down" in prompt:
        mod["transposeSemitones"] = -1
        notes.append("transpose -1 st")
    elif "whole step up" in prompt:
        mod["transposeSemitones"] = 2
        notes.append("transpose +2 st")
    elif "whole step down" in prompt:
        mod["transposeSemitones"] = -2
        notes.append("transpose -2 st")

    # 4. Key & Mode detection
    target_pc = cur_pc
    target_mode = cur_mode
    key_m = re.search(
        r"\b(?:in|to|key\s+of|key)\s+([a-g][#b♯♭]?)(?:\s+(major|minor|dorian|mixolydian|lydian|phrygian|maj|min|m))?\b",
        raw_prompt,
        re.I,
    )
    if key_m:
        parsed_pc = _parse_tonic_pc(key_m.group(1))
        if parsed_pc is not None:
            target_pc = parsed_pc
            mod["tonicPc"] = parsed_pc
            mod["tonicName"] = _note_names_for_pc(parsed_pc)
            if key_m.group(2):
                mk = key_m.group(2).lower()
                mod["modeKey"] = "minor" if mk in ("min", "m") else ("major" if mk == "maj" else mk)
                target_mode = mod["modeKey"]
            notes.append(f"key {mod['tonicName']} {mod.get('modeKey', cur_mode)}")

    if "modeKey" not in mod:
        for mk in ("dorian", "mixolydian", "lydian", "phrygian"):
            if mk in prompt:
                mod["modeKey"] = mk
                target_mode = mk
                notes.append(f"mode {mk}")
                break
        else:
            if any(w in prompt for w in ("darker", "dark", "minor key", "moody", "sad", "melanchol")):
                mod["modeKey"] = "minor"
                target_mode = "minor"
                notes.append("minor mode")
            elif any(w in prompt for w in ("brighter", "bright", "happy", "major key", "uplift", "euphor")):
                mod["modeKey"] = "major"
                target_mode = "major"
                notes.append("major mode")

    # 5. Full-song blueprint
    if any(w in prompt for w in ("full song", "whole song", "entire song", "all sections", "blueprint")):
        if "synth" in prompt or "dance" in prompt:
            mod["buildFullSongBlueprint"] = "synth-dance"
        elif "soul" in prompt or "r&b" in prompt or "rhodes" in prompt:
            mod["buildFullSongBlueprint"] = "neosoul-pocket"
        elif "indie" in prompt or "acoustic" in prompt:
            mod["buildFullSongBlueprint"] = "indie-story"
        elif "rock" in prompt:
            mod["buildFullSongBlueprint"] = "stadium-rock"
        elif "motown" in prompt or "60s" in prompt or "50s" in prompt:
            mod["buildFullSongBlueprint"] = "classic-soul"
        else:
            mod["buildFullSongBlueprint"] = "pop-anthem"
        notes.append(f"blueprint {mod['buildFullSongBlueprint']}")

    # 6. Instruments & Play Style
    if "wurlitzer" in prompt or "wurli" in prompt:
        mod["instrument"] = "wurlitzer"
        notes.append("Wurlitzer EP")
    elif "rhodes" in prompt or "electric piano" in prompt:
        mod["instrument"] = "rhodes"
        notes.append("Rhodes EP")
    elif "clavinet" in prompt or re.search(r"\bclav\b", prompt):
        mod["instrument"] = "clavinet"
        notes.append("Funk Clavinet")
    elif re.search(r"\b(?:vibraphone|vibraharp)\b", prompt):
        mod["instrument"] = "vibraphone"
        notes.append("Jazz Vibraphone")
    elif "celesta" in prompt or "music box" in prompt:
        mod["instrument"] = "celesta"
        notes.append("Celesta Bells")
    elif "upright" in prompt or "honky" in prompt:
        mod["instrument"] = "uprightPiano"
        notes.append("Upright Piano")
    elif "grand piano" in prompt:
        mod["instrument"] = "grandPiano"
        notes.append("Grand Piano")
    elif "felt piano" in prompt or re.search(r"(?<!thumb )\bpiano\b", prompt):
        mod["instrument"] = "feltPiano"
        notes.append("Felt Piano")
    elif "12-string" in prompt or "12 string" in prompt:
        mod["instrument"] = "guitar12String"
        notes.append("12-String Guitar")
    elif "chorus guitar" in prompt or "chorus electric" in prompt or "dream pop" in prompt or "jc-120" in prompt:
        mod["instrument"] = "chorusGuitar"
        notes.append("Chorus Electric")
    elif "nylon" in prompt:
        mod["instrument"] = "nylonGuitar"
        notes.append("Nylon Guitar")
    elif "clean electric" in prompt or "electric guitar" in prompt:
        mod["instrument"] = "cleanElectric"
        notes.append("Clean Electric Guitar")
    elif "guitar" in prompt or re.search(r"\bacoustic\b(?!\s+(?:kit|drum|drums|beat|piano|warm)\b)", prompt):
        mod["instrument"] = "guitar"
        notes.append("Acoustic Guitar")
    elif re.search(r"\bharp\b", prompt):
        mod["instrument"] = "concertHarp"
        notes.append("Concert Harp")
    elif "choir" in prompt or "choral" in prompt:
        mod["instrument"] = "chamberChoir"
        notes.append("Cathedral Choir")
    elif "string" in prompt or "orchestr" in prompt:
        mod["instrument"] = "strings"
        notes.append("Warm Strings")
    elif "organ" in prompt:
        mod["instrument"] = "organ"
        notes.append("Warm Organ")
    elif "pluck" in prompt:
        mod["instrument"] = "synthPluck"
        notes.append("80s Synth Pluck")
    elif "brass" in prompt:
        mod["instrument"] = "brassSynth"
        notes.append("Brass Poly")
    elif re.search(r"\bsynth\b(?!wave\b)", prompt) or "pad" in prompt:
        mod["instrument"] = "synthPad"
        notes.append("Warm Synth Pad")

    # Lead timbre keywords
    if "violin" in prompt or "fiddle" in prompt:
        mod["leadTimbre"] = "soloViolin"
        notes.append("Solo Violin lead")
    elif "cello" in prompt:
        mod["leadTimbre"] = "soloCello"
        notes.append("Warm Cello lead")
    elif "sax" in prompt:
        mod["leadTimbre"] = "altoSax"
        notes.append("Soul Saxophone lead")
    elif "muted trumpet" in prompt or "trumpet" in prompt or "miles" in prompt:
        mod["leadTimbre"] = "mutedTrumpet"
        notes.append("Muted Trumpet lead")
    elif "kalimba" in prompt or "thumb piano" in prompt:
        mod["leadTimbre"] = "kalimba"
        notes.append("Thumb Kalimba lead")
    elif "8-bit" in prompt or "8 bit" in prompt or "chiptune" in prompt:
        mod["leadTimbre"] = "chiptuneLead"
        notes.append("8-Bit Pulse lead")
    elif "flute" in prompt:
        mod["leadTimbre"] = "fluteLead"
        notes.append("Airy Flute lead")
    elif "marimba" in prompt:
        mod["leadTimbre"] = "marimba"
        notes.append("Wood Marimba lead")

    if re.search(r"\b(?:arpeggio|fingerpick|arp)\b", prompt):
        mod["playStyle"] = "arpUp"
        notes.append("arpeggio feel")
    elif "tresillo" in prompt:
        mod["playStyle"] = "tresillo"
    elif "sustained" in prompt or " lush pad" in prompt:
        mod["playStyle"] = "pad"
    elif "block" in prompt:
        mod["playStyle"] = "block"
    elif "strum" in prompt:
        mod["playStyle"] = "strum"

    # 7. Bass feel & octave shifts
    if "walking bass" in prompt:
        mod["bassFeel"] = "walking"
        notes.append("walking bass")
    elif "octave bass" in prompt:
        mod["bassFeel"] = "octave"
        notes.append("octave bass")
    elif "sub bass" in prompt or "808 bass" in prompt or "sub drop" in prompt:
        mod["bassFeel"] = "subDrop"
        notes.append("808 sub bass")
    elif "syncopated bass" in prompt:
        mod["bassFeel"] = "syncopated"
    elif "pedal bass" in prompt:
        mod["bassFeel"] = "pedal"

    if re.search(r"\boctave\s*(?:up|higher|\+1)\b", prompt) or re.search(r"\b(?:up|higher|raise)\s+(?:an\s+)?octave\b", prompt):
        mod["melodyAction"] = "octaveUp"
        notes.append("melody octave up")
    elif re.search(r"\boctave\s*(?:down|lower|-1)\b", prompt) or re.search(r"\b(?:down|lower|drop)\s+(?:an\s+)?octave\b", prompt):
        mod["melodyAction"] = "octaveDown"
        notes.append("melody octave down")

    # 8. Groove, Drum Kit & Beat Studio actions
    if "trap" in prompt or "808" in prompt:
        mod["groove"] = "trap"
        mod["drumKit"] = "tr808"
        mod["beatAction"] = "spark"
        mod["beatGenStyle"] = "trap808"
        if "bassFeel" not in mod:
            mod["bassFeel"] = "subDrop"
        notes.append("Trap / 808 beat")
    elif "boom-bap" in prompt or "boom bap" in prompt or "lo-fi" in prompt or "lofi" in prompt:
        mod["groove"] = "boomBap"
        mod["drumKit"] = "vintage"
        mod["swing"] = 32
        mod["beatAction"] = "spark"
        mod["beatGenStyle"] = "boomBap"
        notes.append("Boom-Bap swing beat")
    elif "4-on-the-floor" in prompt or "four on the floor" in prompt or "four-on-the-floor" in prompt or "disco" in prompt:
        mod["groove"] = "fourFloor"
        mod["beatAction"] = "spark"
        mod["beatGenStyle"] = "fourFloor"
        notes.append("4-On-Floor groove")
    elif "house" in prompt or "edm" in prompt or "dance" in prompt:
        mod["groove"] = "house"
        mod["drumKit"] = "tr808"
        mod["beatAction"] = "spark"
        mod["beatGenStyle"] = "fourFloor"
        notes.append("House beat")
    elif "reggaeton" in prompt or "dembow" in prompt:
        mod["groove"] = "reggaeton"
        mod["drumKit"] = "tr808"
        mod["beatAction"] = "spark"
        mod["beatGenStyle"] = "dembowAfro"
        notes.append("Reggaeton Dembow beat")
    elif "afrobeat" in prompt:
        mod["groove"] = "afrobeats"
        mod["beatAction"] = "spark"
        mod["beatGenStyle"] = "dembowAfro"
        notes.append("Afrobeats groove")
    elif "bossa" in prompt or "latin" in prompt:
        mod["groove"] = "bossa"
        mod["drumKit"] = "brush"
        mod["beatAction"] = "spark"
        mod["beatGenStyle"] = "acousticWarm"
        notes.append("Bossa Nova beat")
    elif "funk" in prompt:
        mod["groove"] = "discoFunk"
        mod["beatAction"] = "spark"
        mod["beatGenStyle"] = "funkGhost"
        notes.append("Funk pocket")
    elif "synthwave" in prompt or (re.search(r"\b80s\b", prompt) and not re.search(r"\b80s\s+(?:gated|drum|drums|kit|synth\s+pluck)\b", prompt)):
        mod["groove"] = "synthwave"
        mod["drumKit"] = "tr808"
        mod["beatAction"] = "spark"
        mod["beatGenStyle"] = "indieDrive"
        notes.append("80s Synthwave beat")
    elif "half-time" in prompt or "halftime" in prompt or "half time" in prompt:
        mod["groove"] = "halfTime"
        mod["beatAction"] = "halfTime"
        notes.append("Half-time pocket")
    elif "euclidean" in prompt:
        mod["beatAction"] = "spark"
        mod["beatGenStyle"] = "euclidean"
        notes.append("Euclidean beat")

    if "neo-soul" in prompt or "neo soul" in prompt or "neosoul" in prompt:
        mod["drumKit"] = "neoSoul"
        notes.append("Neo-Soul Pocket kit")
    elif re.search(r"\b(?:80s\s+(?:gated|drum|drums|kit)|gated\s+(?:snare|drum|drums|kit)|linndrum|linn)\b", prompt):
        mod["drumKit"] = "linn80s"
        notes.append("80s Gated kit")

    if "lock" in prompt and ("beat" in prompt or "drum" in prompt):
        mod["beatAction"] = "lockToMelody"
        notes.append("lock beat to melody")
    elif "syncopate" in prompt and ("beat" in prompt or "drum" in prompt):
        mod["beatAction"] = "syncopate"
        notes.append("syncopated drums")

    # 9. Chords & Harmonic Color
    def ch(offset, ext=""):
        return _note_names_for_pc(target_pc + offset) + ext

    has_chorus_word = bool(re.search(r"\bchorus\b(?!\s+(?:guitar|electric)\b)", prompt))
    has_neosoul_chords = (
        re.search(r"\bneo[- ]?soul\b", prompt)
        and not re.search(r"\bneo[- ]?soul\s+(?:pocket|drum|drums|kit|beat)\b", prompt)
    )
    if any(w in prompt for w in ("jazz", "jazzy", "9th", "13th", "7th", "lush")) or has_neosoul_chords:
        is_min = target_mode in ("minor", "dorian", "phrygian")
        mod["chords"] = [ch(0, "m7"), ch(5, "m9"), ch(10, "7"), ch(3, "maj7")] if is_min else [ch(2, "m9"), ch(7, "13"), ch(0, "maj9"), ch(9, "m7")]
        mod["chordBeats"] = [4, 4, 4, 4]
        mod["extMode"] = "maj7" if not is_min else "m7"
        notes.append("lush 7th/9th harmony")
    elif "minor iv" in prompt or "borrowed" in prompt or "nostalg" in prompt or "bittersweet" in prompt or "heartbreak" in prompt:
        mod["chords"] = [ch(0), ch(5, "maj7"), ch(5, "m"), ch(0)]
        mod["chordBeats"] = [4, 4, 4, 4]
        notes.append("borrowed iv minor nostalgia")
    elif any(w in prompt for w in ("dark", "darker", "moody", "cinematic", "sad", "trap")):
        mod["chords"] = [ch(0, "m"), ch(8, "maj7"), ch(5, "m"), ch(7, "7")]
        mod["chordBeats"] = [4, 4, 4, 4]
        notes.append("cinematic dark minor progression")
    elif has_chorus_word or any(w in prompt for w in ("lift", "anthem", "bright", "happy", "uplift")):
        mod["chords"] = [ch(0), ch(7, "/" + _note_names_for_pc(target_pc + 11)), ch(9, "m"), ch(5)]
        mod["chordBeats"] = [4, 4, 4, 4]
        notes.append("I - V/7 - vi - IV chorus lift")

    # 10. Melody & Vocal Harmony (negations checked BEFORE positive substring matches)
    if re.search(r"\b(?:no|without|remove|clear|mute)\s+(?:harmony|\+?3rd)\b", prompt):
        mod["harmonyVoice"] = False
        notes.append("harmony off")
    elif "harmony" in prompt or "+3rd" in prompt or "3rd" in prompt:
        mod["harmonyVoice"] = True
        notes.append("+3rd vocal harmony")

    if re.search(r"\b(?:no|without|clear|remove|delete)\s+(?:melody|topline|hook|riff|lead\s*line|lead)\b", prompt):
        mod["melodyAction"] = "clear"
        notes.append("clear melody")
    elif any(w in prompt for w in ("melody", "topline", "hook", "riff", "lead line", "soulful")):
        mod["melodyAction"] = "generate"
        if "soul" in prompt or "jazz" in prompt or "rhodes" in prompt:
            mod["melodyStyle"] = "soul"
        elif has_chorus_word or "lift" in prompt or "anthem" in prompt:
            mod["melodyStyle"] = "chorusLift"
        elif re.search(r"\b(?:arpeggio|arp)\b", prompt) or "indie" in prompt:
            mod["melodyStyle"] = "arpeggio"
        else:
            mod["melodyStyle"] = "hitHook"
        notes.append(f"{mod['melodyStyle']} melody")
    elif "syncopate" in prompt and "melody" in prompt:
        mod["melodyAction"] = "syncopate"
        notes.append("syncopated melody")

    # 11. Stem mutes, Capo & Reverb
    if re.search(r"\bunmute\s+(?:all|everything|stems)\b", prompt):
        mod["muteChords"] = False
        mod["muteBass"] = False
        mod["muteMelody"] = False
        mod["muteDrums"] = False
        notes.append("unmuted all stems")
    if re.search(r"\b(?:no|mute)\s+chords?\b", prompt):
        mod["muteChords"] = True
        notes.append("chords muted")
    elif re.search(r"\bunmute\s+chords?\b", prompt):
        mod["muteChords"] = False
    if re.search(r"\b(?:no|mute)\s+(?:lead|melody)\b", prompt) and "clear" not in prompt:
        mod["muteMelody"] = True
    elif re.search(r"\bunmute\s+(?:lead|melody)\b", prompt):
        mod["muteMelody"] = False
    if "no drum" in prompt or "mute drum" in prompt:
        mod["muteDrums"] = True
        notes.append("drums muted")
    elif "unmute drum" in prompt or "with drum" in prompt:
        mod["muteDrums"] = False
    if "no bass" in prompt or "mute bass" in prompt:
        mod["muteBass"] = True
    elif "unmute bass" in prompt:
        mod["muteBass"] = False
    if "spacious" in prompt or "dreamy" in prompt or "more reverb" in prompt:
        mod["reverbMix"] = 0.52
        notes.append("spacious reverb")
    elif "dry" in prompt:
        mod["reverbMix"] = 0.08
        notes.append("dry mix")

    capo_m = re.search(r"\bcapo\s*(\d)\b", prompt)
    if capo_m:
        mod["activeCapo"] = max(0, min(9, int(capo_m.group(1))))
        notes.append(f"Capo {mod['activeCapo']}")

    clean_mod, has_action = _sanitize_ai_modification(mod)
    if not has_action:
        clean_mod = {
            "chords": [ch(0), ch(7), ch(9, "m7"), ch(5, "maj7")],
            "chordBeats": [4, 4, 4, 4],
            "melodyAction": "generate",
            "melodyStyle": "hitHook",
            "beatAction": "spark",
            "beatGenStyle": "smartSection",
        }
        notes.append("fresh chord, beat & melody variation")

    clean_mod["summary"] = f"Applied {', '.join(notes[:6])}."
    return clean_mod


def _sanitize_cowrite_suggestion(raw_sug):
    if not isinstance(raw_sug, dict):
        return None
    raw_chords = raw_sug.get("chords")
    if not isinstance(raw_chords, list) or not raw_chords:
        return None
    clean_chords = []
    for ch in raw_chords[:12]:
        s = str(ch or "").strip()
        if 1 <= len(s) <= 20:
            clean_chords.append(s)
    if not clean_chords:
        return None
    raw_beats = raw_sug.get("chordBeats")
    clean_beats = []
    if isinstance(raw_beats, list) and len(raw_beats) == len(clean_chords):
        for b in raw_beats:
            try:
                bi = int(b)
                clean_beats.append(bi if bi in (2, 4, 8) else 4)
            except Exception:
                clean_beats.append(4)
    else:
        clean_beats = [4] * len(clean_chords)
    m_style = str(raw_sug.get("melodyStyle") or "hitHook").strip()
    if m_style not in _VALID_MELODY_STYLES:
        m_style = "hitHook"
    return {
        "title": str(raw_sug.get("title") or "Cloud AI Hook")[:80],
        "chords": clean_chords,
        "chordBeats": clean_beats,
        "melodyStyle": m_style,
        "lyrics": str(raw_sug.get("lyrics") or "")[:2000],
        "coachNote": str(raw_sug.get("coachNote") or "")[:280],
    }


def _build_theory_fallback_suggestion(payload):
    prompt = str(payload.get("prompt") or "").lower()
    key_pc = int(payload.get("tonicPc") or 0) % 12
    mode_key = str(payload.get("modeKey") or "major").lower()
    section_name = str(payload.get("sectionName") or "Chorus")

    def ch(offset, q=""):
        return _note_names_for_pc(key_pc + offset) + q

    is_minor = mode_key in ("minor", "dorian", "phrygian")
    if "jazz" in prompt or "soul" in prompt or "neo" in prompt or "r&b" in prompt:
        chords = [ch(2, "m9"), ch(7, "13"), ch(0, "maj9"), ch(9, "m7")] if not is_minor else [ch(0, "m7"), ch(5, "m9"), ch(10, "7"), ch(3, "maj7")]
        beats = [4, 4, 4, 4]
        m_style = "soul"
        title = "Velvet Late Night"
        lyrics = "Neon streetlights soften in the rain\nEvery chord remembers your name\nHold the pocket slow till morning comes\nSpinning golden tape inside the hum"
        note = "Built rich 9th and 13th extensions with smooth ii-V-I-vi harmonic color."
    elif "dark" in prompt or "cinematic" in prompt or "moody" in prompt or "sad" in prompt or is_minor:
        chords = [ch(0, "m"), ch(8, "maj7"), ch(5, "m"), ch(7, "7")]
        beats = [4, 4, 2, 2]
        m_style = "lyrical"
        title = "Midnight Skyline"
        lyrics = "Shadows stretch across the boulevard\nEvery promise echoes in the dark\nStill we climb above the static glow\nFinding sparks where silver rivers flow"
        note = "Used a cinematic minor descent splitting the last two chords for urgent cadence tension."
    elif "anthem" in prompt or "lift" in prompt or "chorus" in prompt or "pop" in prompt or "bright" in prompt:
        chords = [ch(0), ch(7, "/" + _note_names_for_pc(key_pc + 11)), ch(9, "m"), ch(5)]
        beats = [4, 4, 4, 4]
        m_style = "chorusLift" if section_name == "Chorus" else "hitHook"
        title = "Horizon Lights"
        lyrics = "Turn it louder till the ceiling shakes\nEvery heartbeat wide awake\nGolden lightning running through our veins\nDancing right through the summer rain"
        note = "Used an inverted I - V/7 - vi - IV stepwise bass walkdown paired with a chorus topline lift."
    elif "indie" in prompt or "drive" in prompt or "rock" in prompt or "nostalg" in prompt:
        chords = [ch(0), ch(5, "maj7"), ch(5, "m"), ch(0)]
        beats = [4, 4, 4, 4]
        m_style = "arpeggio"
        title = "Polaroid Static"
        lyrics = "Faded speakers buzzing in the hall\nPolaroids still hanging on the wall\nBorrowing a minor sigh of blue\nEverything turns gold when near to you"
        note = "Featured a nostalgic IVmaj7 -> iv borrowed minor sigh for bittersweet lift."
    else:
        chords = [ch(0), ch(7), ch(9, "m7"), ch(5, "maj7")]
        beats = [4, 4, 4, 4]
        m_style = "tresillo"
        title = "Orbit Sketch"
        lyrics = "Catch the rhythm spinning round the wheel\nSaying everything we used to feel\nKeep the groove alive until dawn breaks\nEvery melody is ours to make"
        note = "Balanced tonic anchor with a modern 3-3-2 tresillo topline groove."

    return {
        "title": title,
        "chords": chords,
        "chordBeats": beats,
        "melodyStyle": m_style,
        "lyrics": lyrics,
        "coachNote": note,
    }


class CloudVaultStore:
    """Manages GCP auth, Cloud Storage vault persistence, Billing status, Telemetry, and Vertex AI."""

    def __init__(self, root_dir):
        self.root_dir = root_dir
        self.local_dir = os.path.join(root_dir, ".vault_data")
        self.project_id = os.environ.get("GCP_PROJECT_ID", "orbital-fifths-3590").strip()
        self.region = os.environ.get("GCP_REGION", "us-central1").strip()
        self.bucket = os.environ.get("GCS_VAULT_BUCKET", "orbital-fifths-3590-vault").strip()
        self.billing_hint = os.environ.get("BILLING_ACCOUNT_HINT", "01D306-20A912-0EC81B").strip()
        try:
            self.budget_cap_usd = float(os.environ.get("BUDGET_CAP_USD", "5.0"))
        except ValueError:
            self.budget_cap_usd = 5.0

        self._lock = threading.RLock()
        self._token = None
        self._token_expiry = 0.0
        self._billing_cache = None
        self._billing_expiry = 0.0
        self._ip_requests = OrderedDict()
        self._vault_ip_requests = OrderedDict()
        self._vault_read_ip_requests = OrderedDict()
        self._pending_reads = 0

    def _get_gcp_token(self):
        env_tok = os.environ.get("GOOGLE_OAUTH_ACCESS_TOKEN", "").strip()
        if env_tok:
            return env_tok

        if not (os.environ.get("K_SERVICE") or os.environ.get("FORCE_GCP_METADATA")):
            return None

        now = time.time()
        with self._lock:
            if self._token and now < self._token_expiry:
                return self._token

        req = urllib.request.Request(
            "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
            headers={"Metadata-Flavor": "Google"},
        )
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        try:
            with opener.open(req, timeout=1.2) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                tok = data.get("access_token")
                expires_in = float(data.get("expires_in") or 300)
                if tok:
                    with self._lock:
                        self._token = tok
                        self._token_expiry = time.time() + max(30.0, expires_in - 60.0)
                    return tok
        except Exception:
            return None
        return None

    def get_mode(self):
        return "gcp" if self._get_gcp_token() else "local"

    def _local_path(self, rel_obj):
        safe_rel = rel_obj.replace("/", os.sep)
        full = os.path.realpath(os.path.join(self.local_dir, safe_rel))
        base = os.path.realpath(self.local_dir)
        if not (full == base or full.startswith(base + os.sep)):
            raise ValueError("Invalid vault object path")
        return full

    def _read_json_obj_with_gen(self, rel_obj, default_val):
        token = self._get_gcp_token()
        if token:
            quoted = urllib.parse.quote(rel_obj, safe="")
            url = f"https://storage.googleapis.com/storage/v1/b/{self.bucket}/o/{quoted}?alt=media"
            req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
            try:
                with urllib.request.urlopen(req, timeout=5.0) as resp:
                    raw = resp.read().decode("utf-8")
                    gen = resp.headers.get("X-Goog-Generation")
                    parsed = json.loads(raw) if raw.strip() else default_val
                    return parsed, gen
            except urllib.error.HTTPError as exc:
                if exc.code == 404:
                    return default_val, "0"
                raise
        fpath = self._local_path(rel_obj)
        if not os.path.exists(fpath):
            return default_val, None
        try:
            with open(fpath, "r", encoding="utf-8") as fh:
                return json.load(fh), None
        except Exception:
            return default_val, None

    def _read_json_obj(self, rel_obj, default_val):
        data, _ = self._read_json_obj_with_gen(rel_obj, default_val)
        return data

    def _write_json_obj(self, rel_obj, data, if_generation_match=None):
        payload_bytes = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        if len(payload_bytes) > MAX_SYNC_BODY_BYTES:
            raise ValueError(f"Serialized object exceeds {MAX_SYNC_BODY_BYTES} byte limit")
        token = self._get_gcp_token()
        if token:
            quoted = urllib.parse.quote(rel_obj, safe="")
            url = f"https://storage.googleapis.com/upload/storage/v1/b/{self.bucket}/o?uploadType=media&name={quoted}"
            if if_generation_match is not None:
                url += f"&ifGenerationMatch={urllib.parse.quote(str(if_generation_match))}"
            req = urllib.request.Request(
                url,
                data=payload_bytes,
                method="POST",
                headers={
                    "Authorization": f"Bearer {token}",
                    "Content-Type": "application/json",
                },
            )
            with urllib.request.urlopen(req, timeout=6.0) as resp:
                resp.read()
            return len(payload_bytes)
        fpath = self._local_path(rel_obj)
        os.makedirs(os.path.dirname(fpath), exist_ok=True)
        with open(fpath, "wb") as fh:
            fh.write(payload_bytes)
        return len(payload_bytes)

    def _default_telemetry(self):
        return {
            "vaultReads": 0,
            "vaultWrites": 0,
            "aiCalls": 0,
            "promptTokens": 0,
            "candidatesTokens": 0,
            "estimatedCostUsd": 0.0,
        }

    def _compute_cost_usd(self, tel):
        cost = (
            tel.get("vaultReads", 0) * 0.0000004
            + tel.get("vaultWrites", 0) * 0.000005
            + tel.get("promptTokens", 0) * 0.0000003
            + tel.get("candidatesTokens", 0) * 0.0000025
        )
        return round(cost, 6)

    def _bump_telemetry(self, reads=0, writes=0, ai_calls=0, prompt_tokens=0, candidates_tokens=0):
        tel = self._read_json_obj("telemetry/_telemetry.json", self._default_telemetry())
        for k, dv in self._default_telemetry().items():
            if k not in tel:
                tel[k] = dv
        flushed_reads = reads + self._pending_reads
        self._pending_reads = 0
        tel["vaultReads"] += flushed_reads
        tel["vaultWrites"] += writes
        tel["aiCalls"] += ai_calls
        tel["promptTokens"] += prompt_tokens
        tel["candidatesTokens"] += candidates_tokens
        tel["estimatedCostUsd"] = self._compute_cost_usd(tel)
        try:
            self._write_json_obj("telemetry/_telemetry.json", tel)
        except Exception:
            pass
        return tel

    def get_telemetry(self):
        with self._lock:
            tel = self._read_json_obj("telemetry/_telemetry.json", self._default_telemetry())
            tel["vaultReads"] = int(tel.get("vaultReads") or 0) + self._pending_reads
            tel["estimatedCostUsd"] = self._compute_cost_usd(tel)
            return tel

    def get_billing_info(self):
        token = self._get_gcp_token()
        if not token:
            return {
                "billingEnabled": bool(self.billing_hint),
                "billingAccountMasked": _mask_billing_id(self.billing_hint),
            }
        now = time.time()
        with self._lock:
            if self._billing_cache and now < self._billing_expiry:
                return self._billing_cache

        url = f"https://cloudbilling.googleapis.com/v1/projects/{urllib.parse.quote(self.project_id)}/billingInfo"
        req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
        info = {
            "billingEnabled": True,
            "billingAccountMasked": _mask_billing_id(self.billing_hint),
        }
        try:
            with urllib.request.urlopen(req, timeout=3.0) as resp:
                parsed = json.loads(resp.read().decode("utf-8"))
                info = {
                    "billingEnabled": bool(parsed.get("billingEnabled", True)),
                    "billingAccountMasked": _mask_billing_id(parsed.get("billingAccountName") or self.billing_hint),
                }
        except Exception:
            pass

        with self._lock:
            self._billing_cache = info
            self._billing_expiry = time.time() + 600.0
        return info

    def _empty_vault(self, workspace):
        return {
            "workspace": workspace,
            "songs": [],
            "progressions": [],
            "favorites": [],
            "deletedIds": [],
            "updatedAt": int(time.time() * 1000),
        }

    def _verify_or_bind_key(self, vault, raw_key, bind_on_empty=False):
        stored_hash = str(vault.get("keyHash") or "")
        given_hash = _hash_key(raw_key)
        is_populated = bool(vault.get("songs") or vault.get("progressions") or vault.get("favorites"))
        if stored_hash:
            if not given_hash or not hmac.compare_digest(stored_hash, given_hash):
                raise VaultAuthError("Invalid or missing X-Vault-Key for protected workspace.")
        elif bind_on_empty and given_hash and not is_populated:
            vault["keyHash"] = given_hash

    def _public_vault_view(self, vault, ws):
        return {
            "workspace": ws,
            "songs": vault.get("songs", []),
            "progressions": vault.get("progressions", []),
            "favorites": vault.get("favorites", []),
            "deletedIds": vault.get("deletedIds", [])[:MAX_DELETED_IDS],
            "updatedAt": vault.get("updatedAt", int(time.time() * 1000)),
        }

    def read_vault(self, workspace, track_read=True, vault_key=""):
        ws = _sanitize_workspace(workspace)
        with self._lock:
            vault = self._read_json_obj(f"workspaces/{ws}/vault.json", self._empty_vault(ws))
            self._verify_or_bind_key(vault, vault_key, bind_on_empty=False)
            for k in ("songs", "progressions", "favorites", "deletedIds"):
                if not isinstance(vault.get(k), list):
                    vault[k] = []
            vault["workspace"] = ws
            vault.setdefault("updatedAt", int(time.time() * 1000))
            if track_read:
                self._pending_reads += 1
            return self._public_vault_view(vault, ws)

    def _vault_counts(self, vault):
        return {
            "songs": len(vault.get("songs", [])),
            "progressions": len(vault.get("progressions", [])),
            "favorites": len(vault.get("favorites", [])),
        }

    def _clamp_saved_at(self, raw_ts, now_ms):
        try:
            ts = int(raw_ts or now_ms)
        except Exception:
            ts = now_ms
        return min(max(0, ts), now_ms + 5000)

    def _check_rate_limit(self, bucket_odict, client_ip, max_req, window_sec):
        now = time.time()
        ip_key = str(client_ip or "unknown")[:64]
        with self._lock:
            hist = [t for t in bucket_odict.get(ip_key, []) if now - t < window_sec]
            if len(hist) >= max_req:
                bucket_odict[ip_key] = hist
                bucket_odict.move_to_end(ip_key)
                return False
            hist.append(now)
            bucket_odict[ip_key] = hist
            bucket_odict.move_to_end(ip_key)
            while len(bucket_odict) > MAX_TRACKED_IPS:
                bucket_odict.popitem(last=False)
            return True

    def check_vault_rate_limit(self, client_ip):
        return self._check_rate_limit(
            self._vault_ip_requests, client_ip, VAULT_RATE_LIMIT_MAX, VAULT_RATE_LIMIT_WINDOW_SEC
        )

    def check_vault_read_rate_limit(self, client_ip):
        return self._check_rate_limit(
            self._vault_read_ip_requests, client_ip, VAULT_READ_RATE_LIMIT_MAX, VAULT_READ_RATE_LIMIT_WINDOW_SEC
        )

    def check_ai_rate_limit(self, client_ip):
        return self._check_rate_limit(
            self._ip_requests, client_ip, AI_RATE_LIMIT_MAX, AI_RATE_LIMIT_WINDOW_SEC
        )

    def upsert_item(self, workspace, kind, item, vault_key="", client_ip="unknown"):
        if not self.check_vault_rate_limit(client_ip):
            raise RateLimitError("Vault rate limit exceeded (60 writes/min).")
        kind_map = {
            "song": "songs",
            "progression": "progressions",
            "favorite": "favorites",
        }
        if kind not in kind_map or not isinstance(item, dict):
            raise ValueError("Invalid kind or item payload")
        list_key = kind_map[kind]
        ws = _sanitize_workspace(workspace)

        now_ms = int(time.time() * 1000)
        clean_item = dict(item)
        if not clean_item.get("id"):
            clean_item["id"] = f"{kind}_{now_ms}_{uuid.uuid4().hex[:6]}"
        clean_item["id"] = str(clean_item["id"])[:80]
        if "title" in clean_item:
            clean_item["title"] = str(clean_item.get("title") or "")[:160]
        clean_item["savedAt"] = self._clamp_saved_at(clean_item.get("savedAt"), now_ms)

        with self._lock:
            for attempt in range(2):
                vault, gen = self._read_json_obj_with_gen(f"workspaces/{ws}/vault.json", self._empty_vault(ws))
                self._verify_or_bind_key(vault, vault_key, bind_on_empty=True)
                items = [x for x in vault.get(list_key, []) if isinstance(x, dict) and str(x.get("id")) != clean_item["id"]]
                items.insert(0, clean_item)
                vault[list_key] = items[:MAX_LIST_ITEMS]
                del_ids = [str(d) for d in (vault.get("deletedIds") or []) if d and str(d) != clean_item["id"]]
                vault["deletedIds"] = del_ids[-MAX_DELETED_IDS:]
                vault["workspace"] = ws
                vault["updatedAt"] = int(time.time() * 1000)
                try:
                    self._write_json_obj(f"workspaces/{ws}/vault.json", vault, if_generation_match=gen)
                    break
                except urllib.error.HTTPError as exc:
                    if exc.code == 412 and attempt == 0:
                        continue
                    raise
            tel = self._bump_telemetry(reads=1, writes=1)
            return clean_item, self._vault_counts(vault), tel

    def delete_item(self, workspace, kind, item_id, vault_key="", client_ip="unknown"):
        if not self.check_vault_rate_limit(client_ip):
            raise RateLimitError("Vault rate limit exceeded (60 writes/min).")
        kind_map = {
            "song": "songs",
            "progression": "progressions",
            "favorite": "favorites",
        }
        if kind not in kind_map or not item_id:
            raise ValueError("Invalid kind or item id")
        list_key = kind_map[kind]
        ws = _sanitize_workspace(workspace)
        sid = str(item_id)[:80]

        with self._lock:
            for attempt in range(2):
                vault, gen = self._read_json_obj_with_gen(f"workspaces/{ws}/vault.json", self._empty_vault(ws))
                self._verify_or_bind_key(vault, vault_key, bind_on_empty=True)
                vault[list_key] = [x for x in vault.get(list_key, []) if isinstance(x, dict) and str(x.get("id")) != sid]
                del_ids = [str(d) for d in (vault.get("deletedIds") or []) if d and str(d) != sid]
                del_ids.append(sid)
                vault["deletedIds"] = del_ids[-MAX_DELETED_IDS:]
                vault["workspace"] = ws
                vault["updatedAt"] = int(time.time() * 1000)
                try:
                    self._write_json_obj(f"workspaces/{ws}/vault.json", vault, if_generation_match=gen)
                    break
                except urllib.error.HTTPError as exc:
                    if exc.code == 412 and attempt == 0:
                        continue
                    raise
            tel = self._bump_telemetry(reads=1, writes=1)
            return self._vault_counts(vault), tel

    def sync_vault(self, workspace, client_payload, vault_key="", client_ip="unknown"):
        if not self.check_vault_rate_limit(client_ip):
            raise RateLimitError("Vault rate limit exceeded (60 writes/min).")
        ws = _sanitize_workspace(workspace)
        now_ms = int(time.time() * 1000)
        client_deleted = [str(d)[:80] for d in (client_payload.get("deletedIds") or [])[:MAX_DELETED_IDS] if d]

        with self._lock:
            for attempt in range(2):
                server_vault, gen = self._read_json_obj_with_gen(f"workspaces/{ws}/vault.json", self._empty_vault(ws))
                self._verify_or_bind_key(server_vault, vault_key, bind_on_empty=True)

                merged_del_order = []
                merged_del_set = set()
                for d in list(server_vault.get("deletedIds") or []) + client_deleted:
                    sd = str(d)[:80]
                    if sd and sd not in merged_del_set:
                        merged_del_set.add(sd)
                        merged_del_order.append(sd)
                server_vault["deletedIds"] = merged_del_order[-MAX_DELETED_IDS:]

                for list_key in ("songs", "progressions", "favorites"):
                    merged_map = {}
                    for src in (server_vault.get(list_key, []), client_payload.get(list_key, [])):
                        if not isinstance(src, list):
                            continue
                        for entry in src:
                            if not isinstance(entry, dict) or not entry.get("id"):
                                continue
                            eid = str(entry["id"])[:80]
                            if eid in merged_del_set:
                                continue
                            clean_entry = dict(entry)
                            clean_entry["id"] = eid
                            if "title" in clean_entry:
                                clean_entry["title"] = str(clean_entry.get("title") or "")[:160]
                            clean_entry["savedAt"] = self._clamp_saved_at(clean_entry.get("savedAt"), now_ms)
                            prev = merged_map.get(eid)
                            if not prev or clean_entry["savedAt"] >= int(prev.get("savedAt") or 0):
                                merged_map[eid] = clean_entry
                    merged_list = sorted(merged_map.values(), key=lambda x: int(x.get("savedAt") or 0), reverse=True)
                    server_vault[list_key] = merged_list[:MAX_LIST_ITEMS]

                server_vault["workspace"] = ws
                server_vault["updatedAt"] = int(time.time() * 1000)
                try:
                    self._write_json_obj(f"workspaces/{ws}/vault.json", server_vault, if_generation_match=gen)
                    break
                except urllib.error.HTTPError as exc:
                    if exc.code == 412 and attempt == 0:
                        continue
                    raise
            tel = self._bump_telemetry(reads=1, writes=1)
            return self._public_vault_view(server_vault, ws), self._vault_counts(server_vault), tel

    def get_status(self, workspace, vault_key=""):
        ws = _sanitize_workspace(workspace)
        vault = self.read_vault(ws, track_read=False, vault_key=vault_key)
        tel = self.get_telemetry()
        billing = self.get_billing_info()
        storage_bytes = len(json.dumps(vault, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
        return {
            "ok": True,
            "mode": self.get_mode(),
            "projectId": self.project_id,
            "region": self.region,
            "bucket": self.bucket,
            "billingEnabled": billing["billingEnabled"],
            "billingAccountMasked": billing["billingAccountMasked"],
            "workspace": ws,
            "counts": self._vault_counts(vault),
            "storageBytes": storage_bytes,
            "telemetry": tel,
            "budgetCapUsd": self.budget_cap_usd,
        }

    def call_ai_cowrite(self, payload, client_ip):
        if not self.check_ai_rate_limit(client_ip):
            return 429, {"ok": False, "error": "Rate limit exceeded (15 Co-Write requests per minute)."}

        tel = self.get_telemetry()
        if tel.get("estimatedCostUsd", 0.0) >= self.budget_cap_usd:
            return 429, {"ok": False, "error": f"Monthly Vertex AI budget guardrail (${self.budget_cap_usd:.2f}) reached."}

        token = self._get_gcp_token()
        mode = "gcp" if token else "local"
        if not token:
            fallback = _build_theory_fallback_suggestion(payload)
            with self._lock:
                tel = self._bump_telemetry(ai_calls=1)
            return 200, {
                "ok": True,
                "mode": mode,
                "source": "theory-engine",
                "model": "theory-fallback",
                "suggestion": fallback,
                "telemetry": tel,
            }

        prompt_txt = str(payload.get("prompt") or "Catchy modern chorus with emotional lift").strip()[:300]
        key_name = str(payload.get("keyName") or "C")[:12]
        mode_key = str(payload.get("modeKey") or "major")[:20]
        section_name = str(payload.get("sectionName") or "Chorus")[:24]
        current_chords = [str(c)[:16] for c in (payload.get("currentChords") or [])[:16]]
        try:
            bpm = max(40, min(240, int(payload.get("bpm") or 100)))
        except Exception:
            bpm = 100

        sys_prompt = (
            "You are an expert hit songwriter & music producer inside Orbital Fifths Studio. "
            "Respond strictly with valid JSON containing keys: "
            '"title" (short song title), '
            '"chords" (array of 4-6 standard chord symbols like C, G/B, Am7, Fmaj7, Fm), '
            '"chordBeats" (array same length of integers 2, 4, or 8), '
            '"melodyStyle" (one of hitHook, tresillo, pedalAnthem, callResponse, chorusLift, lyrical, soul, arpeggio), '
            '"lyrics" (4 evocative rhyming lines separated by \\n), '
            '"coachNote" (1 short sentence explaining why these chords work musically).'
        )
        user_msg = (
            f"Create a {section_name} progression in {key_name} {mode_key} around {bpm} BPM. "
            f"Vibe / goal: {prompt_txt}. Current section chords: {', '.join(current_chords) if current_chords else 'none'}."
        )

        body = json.dumps({
            "systemInstruction": {"parts": [{"text": sys_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_msg}]}],
            "generationConfig": {
                "temperature": 0.75,
                "maxOutputTokens": 2048,
                "responseMimeType": "application/json",
            },
        }).encode("utf-8")

        models_raw = os.environ.get("VERTEX_MODELS", "gemini-3.5-flash-lite,gemini-3.8-flash")
        model_candidates = [m.strip() for m in models_raw.split(",") if m.strip()] or ["gemini-3.5-flash-lite", "gemini-3.8-flash"]

        for model_id in model_candidates:
            url = (
                f"https://aiplatform.googleapis.com/v1/projects/{self.project_id}"
                f"/locations/global/publishers/google/models/{model_id}:generateContent"
            )
            req = urllib.request.Request(
                url,
                data=body,
                method="POST",
                headers={
                    "Authorization": f"Bearer {token}",
                    "Content-Type": "application/json",
                },
            )
            try:
                with urllib.request.urlopen(req, timeout=20.0) as resp:
                    raw = json.loads(resp.read().decode("utf-8"))
                    cands = raw.get("candidates") or []
                    parts = ((cands[0].get("content") or {}).get("parts") or []) if cands else []
                    non_thought = [
                        p["text"] for p in parts
                        if isinstance(p, dict) and not p.get("thought") and isinstance(p.get("text"), str) and p["text"].strip()
                    ]
                    if not non_thought:
                        raise ValueError("Empty text part from Gemini candidate")
                    text_out = non_thought[-1].strip()
                    text_out = re.sub(r"^```(?:json)?\s*|\s*```$", "", text_out, flags=re.I)
                    suggestion = _sanitize_cowrite_suggestion(json.loads(text_out))
                    if suggestion and len(suggestion["chords"]) > 0:
                        usage = raw.get("usageMetadata") or {}
                        p_toks = int(usage.get("promptTokenCount") or 0)
                        c_toks = int(usage.get("candidatesTokenCount") or 0) + int(usage.get("thoughtsTokenCount") or 0)
                        with self._lock:
                            tel = self._bump_telemetry(
                                ai_calls=1,
                                prompt_tokens=p_toks,
                                candidates_tokens=c_toks,
                            )
                        return 200, {
                            "ok": True,
                            "mode": mode,
                            "source": "vertex-ai",
                            "model": model_id,
                            "suggestion": suggestion,
                            "telemetry": tel,
                        }
            except urllib.error.HTTPError as exc:
                err_snip = ""
                try:
                    err_snip = exc.read().decode("utf-8", errors="replace")[:240]
                except Exception:
                    pass
                print(f"[VertexAI] {model_id} HTTP {exc.code}: {err_snip}", file=sys.stderr, flush=True)
                continue
            except Exception as exc:
                print(f"[VertexAI] {model_id} error: {exc}", file=sys.stderr, flush=True)
                continue

        fallback = _build_theory_fallback_suggestion(payload)
        with self._lock:
            tel = self._bump_telemetry(ai_calls=1)
        return 200, {
            "ok": True,
            "mode": mode,
            "source": "theory-engine",
            "model": "theory-fallback",
            "suggestion": fallback,
            "telemetry": tel,
        }

    def call_ai_modify(self, payload, client_ip):
        if not self.check_ai_rate_limit(client_ip):
            return 429, {"ok": False, "error": "Rate limit exceeded (25 AI requests per minute)."}

        raw_prompt = str(payload.get("prompt") or "").strip()[:360]
        if not raw_prompt:
            return 400, {"ok": False, "error": "Enter a plain-language musical modification request."}

        tel = self.get_telemetry()
        if tel.get("estimatedCostUsd", 0.0) >= self.budget_cap_usd:
            return 429, {"ok": False, "error": f"Monthly Vertex AI budget guardrail (${self.budget_cap_usd:.2f}) reached."}

        token = self._get_gcp_token()
        mode = "gcp" if token else "local"
        if not token:
            fallback_mod = _build_theory_fallback_modification(payload)
            with self._lock:
                tel = self._bump_telemetry(ai_calls=1)
            return 200, {
                "ok": True,
                "mode": mode,
                "source": "theory-engine",
                "model": "theory-fallback",
                "modification": fallback_mod,
                "telemetry": tel,
            }

        st = payload.get("stateSummary") if isinstance(payload.get("stateSummary"), dict) else {}
        sys_prompt = (
            "You are the Music Director inside Orbital Fifths Studio. "
            "Translate the user's plain-language request into ONLY a valid JSON object of musical modifications "
            "to apply on top of the current studio state. Omit unchanged fields. Valid keys and allowed values:\n"
            '- "summary": concise 1-sentence description of what changed.\n'
            '- "targetSection": "Intro" | "Verse" | "Pre-Chorus" | "Chorus" | "Bridge" | "Outro"\n'
            '- "tonicName": note name like "C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"\n'
            '- "tonicPc": integer 0..11\n'
            '- "modeKey": "major" | "minor" | "dorian" | "mixolydian" | "lydian" | "phrygian"\n'
            '- "transposeSemitones": integer -11..11 (for relative transposition requests)\n'
            '- "bpm": integer 45..200\n'
            '- "chords": array of 2-8 standard chord symbols in the resulting key (e.g. ["Dm7","Bb","Gm7","A7"])\n'
            '- "chordBeats": optional array matching chords length of integers 2, 4, or 8\n'
            '- "extMode": "triad" | "diatonic7" | "maj7" | "m7" | "7" | "sus2" | "sus4" | "add9" | "9" | "6"\n'
            '- "instrument": "feltPiano" | "grandPiano" | "uprightPiano" | "rhodes" | "wurlitzer" | "clavinet" | "vibraphone" | "celesta" | "guitar" | "guitar12String" | "nylonGuitar" | "cleanElectric" | "chorusGuitar" | "concertHarp" | "strings" | "chamberChoir" | "organ" | "synthPad" | "synthPluck" | "brassSynth"\n'
            '- "playStyle": "strum" | "block" | "pad" | "arpUp" | "arpDown" | "arp" | "pulse8" | "tresillo" | "offbeat"\n'
            '- "bassFeel": "root" | "octave" | "fifth" | "walking" | "syncopated" | "pedal" | "subDrop"\n'
            '- "groove": "pop" | "fourFloor" | "acoustic" | "halfTime" | "boomBap" | "lofi" | "indie" | "ballad" | "shuffle" | "bossa" | "trap" | "reggaeton" | "afrobeats" | "discoFunk" | "house" | "dnb" | "motown" | "countryTrain" | "synthwave" | "click" | "chordsOnly" | "off"\n'
            '- "drumKit": "studio" | "neoSoul" | "tr808" | "vintage" | "linn80s" | "brush"\n'
            '- "swing": integer 0..65\n'
            '- "beatAction": "spark" | "syncopate" | "halfTime" | "lockToMelody" | "mutate" | "clear"\n'
            '- "beatGenStyle": "smartSection" | "popAnthem" | "fourFloor" | "trap808" | "boomBap" | "dembowAfro" | "funkGhost" | "indieDrive" | "acousticWarm" | "euclidean"\n'
            '- "leadTimbre": "vocalLead" | "soloViolin" | "soloCello" | "altoSax" | "mutedTrumpet" | "fluteLead" | "whistle" | "electricLead" | "bellPluck" | "kalimba" | "marimba" | "sawLead" | "subPluck" | "chiptuneLead"\n'
            '- "melodyAction": "generate" | "syncopate" | "echo1to3" | "snapToKey" | "mutate" | "fromLyrics" | "clear" | "octaveUp" | "octaveDown"\n'
            '- "melodyStyle": "hitHook" | "tresillo" | "pedalAnthem" | "callResponse" | "chorusLift" | "lyrical" | "soul" | "arpeggio"\n'
            '- "harmonyVoice": boolean (+3rd vocal harmony)\n'
            '- "reverbMix": number 0.0..1.0\n'
            '- "activeCapo": integer 0..9\n'
            '- "muteChords" | "muteBass" | "muteMelody" | "muteDrums": boolean\n'
            '- "buildFullSongBlueprint": "pop-anthem" | "indie-story" | "synth-dance" | "neosoul-pocket" | "stadium-rock" | "classic-soul"\n'
            '- "lyrics": string (4 lines separated by \\n if lyrics requested)\n'
            '- "title": short song title string'
        )
        user_msg = (
            f"Current Studio State JSON: {json.dumps(st, ensure_ascii=False)[:1800]}\n"
            f"Plain-Language Modification Request: {raw_prompt}"
        )
        body = json.dumps({
            "systemInstruction": {"parts": [{"text": sys_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_msg}]}],
            "generationConfig": {
                "temperature": 0.4,
                "maxOutputTokens": 2048,
                "responseMimeType": "application/json",
            },
        }).encode("utf-8")

        models_raw = os.environ.get("VERTEX_MODELS", "gemini-3.5-flash-lite,gemini-3.8-flash")
        model_candidates = [m.strip() for m in models_raw.split(",") if m.strip()] or ["gemini-3.5-flash-lite", "gemini-3.8-flash"]

        for model_id in model_candidates:
            url = (
                f"https://aiplatform.googleapis.com/v1/projects/{self.project_id}"
                f"/locations/global/publishers/google/models/{model_id}:generateContent"
            )
            req = urllib.request.Request(
                url,
                data=body,
                method="POST",
                headers={
                    "Authorization": f"Bearer {token}",
                    "Content-Type": "application/json",
                },
            )
            try:
                with urllib.request.urlopen(req, timeout=20.0) as resp:
                    raw = json.loads(resp.read().decode("utf-8"))
                    cands = raw.get("candidates") or []
                    parts = ((cands[0].get("content") or {}).get("parts") or []) if cands else []
                    non_thought = [
                        p["text"] for p in parts
                        if isinstance(p, dict) and not p.get("thought") and isinstance(p.get("text"), str) and p["text"].strip()
                    ]
                    if not non_thought:
                        raise ValueError("Empty text part from Gemini candidate")
                    text_out = non_thought[-1].strip()
                    text_out = re.sub(r"^```(?:json)?\s*|\s*```$", "", text_out, flags=re.I)
                    parsed_mod = json.loads(text_out)
                    clean_mod, has_action = _sanitize_ai_modification(parsed_mod)
                    if has_action:
                        usage = raw.get("usageMetadata") or {}
                        p_toks = int(usage.get("promptTokenCount") or 0)
                        c_toks = int(usage.get("candidatesTokenCount") or 0) + int(usage.get("thoughtsTokenCount") or 0)
                        with self._lock:
                            tel = self._bump_telemetry(
                                ai_calls=1,
                                prompt_tokens=p_toks,
                                candidates_tokens=c_toks,
                            )
                        return 200, {
                            "ok": True,
                            "mode": mode,
                            "source": "vertex-ai",
                            "model": model_id,
                            "modification": clean_mod,
                            "telemetry": tel,
                        }
            except urllib.error.HTTPError as exc:
                err_snip = ""
                try:
                    err_snip = exc.read().decode("utf-8", errors="replace")[:240]
                except Exception:
                    pass
                print(f"[VertexAI Modify] {model_id} HTTP {exc.code}: {err_snip}", file=sys.stderr, flush=True)
                continue
            except Exception as exc:
                print(f"[VertexAI Modify] {model_id} error: {exc}", file=sys.stderr, flush=True)
                continue

        fallback_mod = _build_theory_fallback_modification(payload)
        with self._lock:
            tel = self._bump_telemetry(ai_calls=1)
        return 200, {
            "ok": True,
            "mode": mode,
            "source": "theory-engine",
            "model": "theory-fallback",
            "modification": fallback_mod,
            "telemetry": tel,
        }


class ReusableThreadingTCPServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    vault_store = None
    timeout = 15

    def log_message(self, format, *args):
        pass

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        super().end_headers()

    def _allowed_cors_origin(self):
        origin = str(self.headers.get("Origin") or "").strip()
        if not origin:
            return None
        if origin in ALLOWED_ORIGINS or LOCAL_ORIGIN_RE.match(origin):
            return origin
        return None

    def _send_cors_headers(self):
        allowed = self._allowed_cors_origin()
        if allowed:
            self.send_header("Access-Control-Allow-Origin", allowed)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Vault-Workspace, X-Vault-Key")

    def _send_json(self, status_code, payload, cors=True):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if cors:
            self._send_cors_headers()
        self.end_headers()
        self.wfile.write(body)

    def _is_allowed_static_path(self, parsed_path):
        if ".." in parsed_path or "/." in parsed_path:
            return False
        if parsed_path in ("/", "/index.html", "/favicon.ico"):
            return True
        return bool(STATIC_SUBASSET_RE.match(parsed_path))

    def list_directory(self, path):
        self.send_error(403, "Directory listing forbidden")
        return None

    def _read_json_body(self, max_bytes):
        raw_len = self.headers.get("Content-Length")
        if not raw_len:
            return {}
        length = int(raw_len)
        if length < 0 or length > max_bytes:
            raise ValueError(f"Request body exceeds limit ({max_bytes} bytes)")
        raw = self.rfile.read(length)
        if not raw:
            return {}
        return json.loads(raw.decode("utf-8"))

    def _client_ip(self):
        if os.environ.get("K_SERVICE"):
            fwd = self.headers.get("X-Forwarded-For")
            if fwd:
                return fwd.split(",")[-1].strip()[:64]
        return self.client_address[0] if self.client_address else "unknown"

    def _get_gzip_payload(self, filepath):
        st = os.stat(filepath)
        cache_key = (filepath, st.st_mtime_ns)
        with _CACHE_LOCK:
            cached = _GZIP_CACHE.get(cache_key)
        if cached is not None:
            return cached

        with open(filepath, "rb") as fh:
            raw = fh.read()
        compressed = gzip.compress(raw, compresslevel=6)
        content_type = self.guess_type(filepath)
        payload = (compressed, content_type)
        with _CACHE_LOCK:
            for existing_key in list(_GZIP_CACHE.keys()):
                if existing_key[0] == filepath and existing_key != cache_key:
                    del _GZIP_CACHE[existing_key]
            _GZIP_CACHE[cache_key] = payload
        return payload

    def do_OPTIONS(self):
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path.startswith("/api/"):
            self.send_response(204)
            self._send_cors_headers()
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        self.send_response(405)
        self.end_headers()

    def do_HEAD(self):
        parsed_path = urllib.parse.urlsplit(self.path).path
        if not self._is_allowed_static_path(parsed_path):
            self.send_error(404, "Not Found")
            return
        super().do_HEAD()

    def do_GET(self):
        parsed = urllib.parse.urlsplit(self.path)
        parsed_path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)
        ws = (qs.get("workspace") or [self.headers.get("X-Vault-Workspace") or "default"])[0]
        vkey = self.headers.get("X-Vault-Key") or ""

        if parsed_path == "/healthz":
            self._send_json(200, {"status": "ok"}, cors=False)
            return

        if parsed_path == "/favicon.ico":
            svg = (
                b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
                b'<circle cx="32" cy="32" r="30" fill="#0b0e14" stroke="#f5b041" stroke-width="4"/>'
                b'<text x="32" y="42" text-anchor="middle" font-family="sans-serif" font-weight="bold" '
                b'font-size="30" fill="#f5b041">V</text></svg>'
            )
            self.send_response(200)
            self.send_header("Content-Type", "image/svg+xml")
            self.send_header("Content-Length", str(len(svg)))
            self.send_header("Cache-Control", "public, max-age=86400")
            self.end_headers()
            self.wfile.write(svg)
            return

        if parsed_path == "/api/cloud/status":
            if not self.vault_store.check_vault_read_rate_limit(self._client_ip()):
                self._send_json(429, {"ok": False, "error": "Rate limit exceeded for status reads."})
                return
            try:
                self._send_json(200, self.vault_store.get_status(ws, vault_key=vkey))
            except VaultAuthError as exc:
                self._send_json(403, {"ok": False, "error": str(exc)})
            except Exception as exc:
                print(f"[GET /api/cloud/status] {exc}", file=sys.stderr, flush=True)
                self._send_json(500, {"ok": False, "error": "Internal server error"})
            return

        if parsed_path == "/api/vault":
            if not self.vault_store.check_vault_read_rate_limit(self._client_ip()):
                self._send_json(429, {"ok": False, "error": "Rate limit exceeded for vault reads."})
                return
            try:
                vault = self.vault_store.read_vault(ws, track_read=True, vault_key=vkey)
                self._send_json(200, {
                    "ok": True,
                    "mode": self.vault_store.get_mode(),
                    "workspace": vault["workspace"],
                    "songs": vault["songs"],
                    "progressions": vault["progressions"],
                    "favorites": vault["favorites"],
                    "deletedIds": vault.get("deletedIds", []),
                    "updatedAt": vault["updatedAt"],
                })
            except VaultAuthError as exc:
                self._send_json(403, {"ok": False, "error": str(exc)})
            except Exception as exc:
                print(f"[GET /api/vault] {exc}", file=sys.stderr, flush=True)
                self._send_json(500, {"ok": False, "error": "Internal server error"})
            return

        if parsed_path.startswith("/api/") or not self._is_allowed_static_path(parsed_path):
            self._send_json(404, {"ok": False, "error": "Not found"})
            return

        is_html_entry = parsed_path in ("/", "/index.html")
        accept_encoding = self.headers.get("Accept-Encoding", "").lower()
        if "Range" not in self.headers and "gzip" in accept_encoding:
            target_path = self.translate_path(self.path)
            if os.path.isdir(target_path):
                index_candidate = os.path.join(target_path, "index.html")
                if os.path.isfile(index_candidate):
                    target_path = index_candidate

            root_real = os.path.realpath(self.directory)
            target_real = os.path.realpath(target_path)
            inside_root = target_real == root_real or target_real.startswith(root_real + os.sep)

            if inside_root and os.path.isfile(target_real) and target_real.lower().endswith(_GZIP_EXTENSIONS):
                compressed, content_type = self._get_gzip_payload(target_real)
                self.send_response(200)
                self.send_header("Content-Type", content_type)
                self.send_header("Content-Encoding", "gzip")
                self.send_header("Vary", "Accept-Encoding")
                self.send_header("Cache-Control", "no-cache")
                if is_html_entry:
                    self.send_header("Content-Security-Policy", CSP_POLICY)
                self.send_header("Content-Length", str(len(compressed)))
                self.end_headers()
                self.wfile.write(compressed)
                return

        if is_html_entry:
            target_path = os.path.join(self.directory, "index.html")
            if os.path.isfile(target_path):
                with open(target_path, "rb") as fh:
                    raw_html = fh.read()
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Cache-Control", "no-cache")
                self.send_header("Content-Security-Policy", CSP_POLICY)
                self.send_header("Content-Length", str(len(raw_html)))
                self.end_headers()
                self.wfile.write(raw_html)
                return

        super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlsplit(self.path)
        parsed_path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)
        vkey = self.headers.get("X-Vault-Key") or ""
        cip = self._client_ip()

        if parsed_path == "/api/vault/item":
            try:
                payload = self._read_json_body(MAX_ITEM_BODY_BYTES)
                ws = payload.get("workspace") or (qs.get("workspace") or [self.headers.get("X-Vault-Workspace") or "default"])[0]
                item, counts, tel = self.vault_store.upsert_item(
                    ws, payload.get("kind"), payload.get("item"), vault_key=vkey, client_ip=cip
                )
                self._send_json(200, {
                    "ok": True,
                    "mode": self.vault_store.get_mode(),
                    "item": item,
                    "counts": counts,
                    "telemetry": tel,
                })
            except VaultAuthError as exc:
                self._send_json(403, {"ok": False, "error": str(exc)})
            except RateLimitError as exc:
                self._send_json(429, {"ok": False, "error": str(exc)})
            except ValueError as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            except Exception as exc:
                print(f"[POST /api/vault/item] {exc}", file=sys.stderr, flush=True)
                self._send_json(500, {"ok": False, "error": "Internal server error"})
            return

        if parsed_path == "/api/vault/sync":
            try:
                payload = self._read_json_body(MAX_SYNC_BODY_BYTES)
                ws = payload.get("workspace") or (qs.get("workspace") or [self.headers.get("X-Vault-Workspace") or "default"])[0]
                merged, counts, tel = self.vault_store.sync_vault(ws, payload, vault_key=vkey, client_ip=cip)
                self._send_json(200, {
                    "ok": True,
                    "mode": self.vault_store.get_mode(),
                    "workspace": merged["workspace"],
                    "songs": merged["songs"],
                    "progressions": merged["progressions"],
                    "favorites": merged["favorites"],
                    "deletedIds": merged.get("deletedIds", []),
                    "updatedAt": merged["updatedAt"],
                    "counts": counts,
                    "telemetry": tel,
                })
            except VaultAuthError as exc:
                self._send_json(403, {"ok": False, "error": str(exc)})
            except RateLimitError as exc:
                self._send_json(429, {"ok": False, "error": str(exc)})
            except ValueError as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            except Exception as exc:
                print(f"[POST /api/vault/sync] {exc}", file=sys.stderr, flush=True)
                self._send_json(500, {"ok": False, "error": "Internal server error"})
            return

        if parsed_path == "/api/ai/co-write":
            try:
                payload = self._read_json_body(MAX_ITEM_BODY_BYTES)
                code, res = self.vault_store.call_ai_cowrite(payload, cip)
                self._send_json(code, res)
            except ValueError as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            except Exception as exc:
                print(f"[POST /api/ai/co-write] {exc}", file=sys.stderr, flush=True)
                self._send_json(500, {"ok": False, "error": "Internal server error"})
            return

        if parsed_path == "/api/ai/modify":
            try:
                payload = self._read_json_body(MAX_ITEM_BODY_BYTES)
                code, res = self.vault_store.call_ai_modify(payload, cip)
                self._send_json(code, res)
            except ValueError as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            except Exception as exc:
                print(f"[POST /api/ai/modify] {exc}", file=sys.stderr, flush=True)
                self._send_json(500, {"ok": False, "error": "Internal server error"})
            return

        self._send_json(404, {"ok": False, "error": "Unknown API endpoint"})

    def do_DELETE(self):
        parsed = urllib.parse.urlsplit(self.path)
        parsed_path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)
        vkey = self.headers.get("X-Vault-Key") or ""
        cip = self._client_ip()
        if parsed_path == "/api/vault/item":
            ws = (qs.get("workspace") or [self.headers.get("X-Vault-Workspace") or "default"])[0]
            kind = (qs.get("kind") or [""])[0]
            item_id = (qs.get("id") or [""])[0]
            try:
                counts, _ = self.vault_store.delete_item(ws, kind, item_id, vault_key=vkey, client_ip=cip)
                self._send_json(200, {
                    "ok": True,
                    "mode": self.vault_store.get_mode(),
                    "counts": counts,
                })
            except VaultAuthError as exc:
                self._send_json(403, {"ok": False, "error": str(exc)})
            except RateLimitError as exc:
                self._send_json(429, {"ok": False, "error": str(exc)})
            except ValueError as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            except Exception as exc:
                print(f"[DELETE /api/vault/item] {exc}", file=sys.stderr, flush=True)
                self._send_json(500, {"ok": False, "error": "Internal server error"})
            return
        self._send_json(404, {"ok": False, "error": "Unknown API endpoint"})


def main():
    root_dir = os.path.dirname(os.path.abspath(__file__))
    vault_store = CloudVaultStore(root_dir)

    class BoundHandler(QuietHandler):
        pass

    BoundHandler.vault_store = vault_store
    handler = functools.partial(BoundHandler, directory=root_dir)

    cloud_mode = ("PORT" in os.environ) or ("--cloud" in sys.argv)
    server = None

    if cloud_mode:
        port = int(os.environ.get("PORT", "8080"))
        try:
            server = ReusableThreadingTCPServer(("0.0.0.0", port), handler)
        except OSError as exc:
            print(f"Error: Could not bind to 0.0.0.0:{port}: {exc}", file=sys.stderr)
            sys.exit(1)
        url = f"http://0.0.0.0:{port}/"
    else:
        port = 8080
        for candidate in [8080, 8081, 8082, 0]:
            try:
                server = ReusableThreadingTCPServer(("127.0.0.1", candidate), handler)
                port = server.server_address[1]
                break
            except OSError:
                continue

        if server is None:
            print("Error: Could not bind to a local port.", file=sys.stderr)
            sys.exit(1)

        url = f"http://127.0.0.1:{port}/index.html"

    print(f"Orbital Fifths Studio running at: {url}", flush=True)
    if not cloud_mode:
        print("Press Ctrl+C to stop.", flush=True)

    if not cloud_mode and "--no-browser" not in sys.argv:
        threading.Timer(0.4, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down Orbital Fifths server.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
