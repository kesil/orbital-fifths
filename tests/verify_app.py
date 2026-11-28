#!/usr/bin/env python3
"""Automated verification suite for Orbital Fifths."""

import functools
import http.server
import json
import os
import re
import socketserver
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

LETTER_PC = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def parse_chord_py(symbol):
    """Mirror Theory.parseChord logic for Python verification."""
    cleaned = symbol.strip().replace("♯", "#").replace("♭", "b")
    main_part = cleaned.split("/")[0].strip()
    m = re.match(r"^([A-Ga-g])([#b]?)(.*)$", main_part)
    if not m:
        return None
    letter = m.group(1).upper()
    acc = m.group(2)
    rest = m.group(3).strip()

    pc = LETTER_PC[letter]
    if acc == "#":
        pc = (pc + 1) % 12
    elif acc == "b":
        pc = (pc - 1) % 12

    if rest in ("°", "dim", "o", "ø", "m7b5", "dim7", "°7"):
        qual = "dim"
    elif rest in ("m", "min", "-", "m7", "min7", "-7", "m9", "min9", "m6", "min6", "madd9", "mmaj7", "m(maj7)"):
        qual = "min"
    elif rest.startswith("m") and not rest.startswith("maj"):
        qual = "min"
    else:
        qual = "maj"

    return (pc, qual)


def match_sequence(norm_songs, user_chords, exact_key=False, prefix_only=False):
    user_norm = [parse_chord_py(c) for c in user_chords]
    assert all(x is not None for x in user_norm), f"Failed to parse user chords: {user_chords}"
    k = len(user_norm)
    matched_ids = []

    for song, s_norm in norm_songs:
        m = len(s_norm)
        max_start = 1 if prefix_only else m
        found = False
        for p in range(max_start):
            delta = (user_norm[0][0] - s_norm[p][0]) % 12
            if exact_key and delta != 0:
                continue
            ok = True
            for j in range(k):
                idx = (p + j) % m
                if ((s_norm[idx][0] + delta) % 12) != user_norm[j][0] or s_norm[idx][1] != user_norm[j][1]:
                    ok = False
                    break
            if ok:
                found = True
                break
        if found:
            matched_ids.append(song["id"])
    return matched_ids


def check_balanced_delimiters(filepath):
    text = open(filepath, encoding="utf-8").read()
    stack = []
    pairs = {"(": ")", "[": "]", "{": "}"}
    closing = {")": "(", "]": "[", "}": "{"}
    i = 0
    n = len(text)
    in_single = False
    in_double = False
    in_line_comment = False
    in_block_comment = False
    last_non_ws = ""

    while i < n:
        ch = text[i]
        nxt = text[i + 1] if i + 1 < n else ""

        if in_line_comment:
            if ch == "\n":
                in_line_comment = False
            i += 1
            continue
        if in_block_comment:
            if ch == "*" and nxt == "/":
                in_block_comment = False
                i += 2
            else:
                i += 1
            continue
        if in_single:
            if ch == "\\":
                i += 2
                continue
            if ch == "'":
                in_single = False
                last_non_ws = "'"
            i += 1
            continue
        if in_double:
            if ch == "\\":
                i += 2
                continue
            if ch == '"':
                in_double = False
                last_non_ws = '"'
            i += 1
            continue

        if ch == "/" and nxt == "/":
            in_line_comment = True
            i += 2
            continue
        if ch == "/" and nxt == "*":
            in_block_comment = True
            i += 2
            continue
        if ch == "'" and not filepath.endswith(".css"):
            in_single = True
            i += 1
            continue
        if ch == '"':
            in_double = True
            i += 1
            continue

        # Skip regex literals in JS (only after operator/delimiter, never after identifier/number/closing paren)
        if filepath.endswith(".js") and ch == "/" and last_non_ws in ("", "(", "=", "[", ",", "!", ":", "?", ";", "&", "|", "{", "}"):
            j = i + 1
            in_char_class = False
            while j < n and text[j] != "\n":
                if text[j] == "\\":
                    j += 2
                    continue
                if text[j] == "[":
                    in_char_class = True
                elif text[j] == "]":
                    in_char_class = False
                elif text[j] == "/" and not in_char_class:
                    i = j + 1
                    last_non_ws = "/"
                    break
                j += 1
            else:
                i += 1
            continue

        if ch in pairs:
            stack.append(ch)
        elif ch in closing:
            if not stack or stack[-1] != closing[ch]:
                raise AssertionError(f"Unbalanced delimiter '{ch}' at index {i} in {filepath}")
            stack.pop()
        if not ch.isspace():
            last_non_ws = ch
        i += 1

    if stack:
        raise AssertionError(f"Unclosed delimiters {stack} in {filepath}")


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def verify_http_and_html():
    index_path = os.path.join(ROOT, "index.html")
    assert os.path.exists(index_path), "Missing index.html"
    html = open(index_path, encoding="utf-8").read()

    assert 'type="module"' not in html and "type='module'" not in html, (
        "ES module scripts break file:// usage due to CORS"
    )
    assert not re.search(r'<(?:script|link)[^>]+(?:src|href)\s*=\s*["\']https?://', html, re.I), (
        "External CDN scripts/stylesheets are forbidden for offline reliability"
    )

    script_srcs = re.findall(r'<script[^>]+src=["\']([^"\']+)["\']', html)
    css_hrefs = re.findall(r'<link[^>]+rel=["\']stylesheet["\'][^>]+href=["\']([^"\']+)["\']', html)
    assets = ["/index.html"] + ["/" + p.lstrip("/") for p in css_hrefs + script_srcs]

    handler = functools.partial(QuietHandler, directory=ROOT)
    server = socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        for asset in assets:
            url = f"http://127.0.0.1:{port}{asset}"
            with opener.open(url, timeout=5) as resp:
                assert resp.status == 200, f"HTTP {resp.status} for {asset}"
                body = resp.read().decode("utf-8")
                assert len(body.strip()) > 0, f"Empty asset: {asset}"
    finally:
        server.shutdown()
        server.server_close()

    print(f"[PASS] HTTP server & file:// integrity verified across {len(assets)} assets (port {port}).")
    return html, script_srcs


def verify_dom_and_syntax(html, script_srcs):
    html_ids = set(re.findall(r'\bid=["\']([^"\']+)["\']', html))

    css_path = os.path.join(ROOT, "css", "styles.css")
    check_balanced_delimiters(css_path)

    for rel_src in script_srcs:
        fpath = os.path.join(ROOT, rel_src.replace("/", os.sep))
        assert os.path.exists(fpath), f"Missing script {rel_src}"
        check_balanced_delimiters(fpath)
        js_txt = open(fpath, encoding="utf-8").read()

        for m in re.finditer(r"getElementById\(\s*['\"]([^'\"]+)['\"]\s*\)", js_txt):
            assert m.group(1) in html_ids, f"Missing DOM id #{m.group(1)} referenced in {rel_src}"

        if rel_src.endswith("app.js"):
            arr_m = re.search(r"var\s+ids\s*=\s*\[(.*?)\];", js_txt, re.S)
            assert arr_m, "Expected ids array in app.js"
            cached_ids = re.findall(r"['\"]([^'\"]+)['\"]", arr_m.group(1))
            for cid in cached_ids:
                assert cid in html_ids, f"Missing DOM id #{cid} from cacheDom() in app.js"

    expected_v3_ids = [
        "lefty-guitar-btn", "search-scope-btn", "song-search-clear-btn", "quick-search-jump-btn",
        "hit-coach-bar", "hook-dna-bar", "melody-rec-btn", "harmony-voice-btn",
        "syncopate-melody-btn", "echo-motif-btn", "snap-key-btn", "sync-lyrics-to-melody-btn",
        "stamp-chords-btn", "rhyme-helper-bar", "lyric-bars-select", "rhyme-scheme-badge",
        "era-filter-select", "sort-order-select",
    ]
    expected_v4_ids = [
        "lead-timbre-select", "mute-chords-btn", "mute-bass-btn", "mute-melody-btn", "mute-drums-btn",
        "projects-btn", "modulate-btn", "copy-section-btn", "quick-chord-input", "quick-chord-apply-btn",
        "originality-badge", "era-sparkline", "guitar-shape-prev-btn", "guitar-shape-label",
        "guitar-shape-next-btn", "active-capo-banner", "mic-pitch-btn", "mic-note-readout",
        "projects-dialog", "save-project-btn", "export-json-btn", "import-json-btn", "import-json-input",
        "projects-list", "close-projects-btn", "modulate-dialog", "modulate-list", "close-modulate-btn",
        "copy-section-dialog", "copy-lift-octave-chk", "copy-target-list", "close-copy-section-btn",
    ]
    expected_v5_ids = [
        "font-scale-btn", "cloud-status-btn", "bpm-down-btn", "bpm-up-btn", "viz-mode-label",
        "ai-cowrite-btn", "quick-save-song-btn", "vault-count-badge", "export-hub-btn", "save-prog-btn",
        "mobile-prog-bar", "toggle-arc-viz-btn", "harmonic-arc-box", "harmonic-arc-viz",
        "starred-only-btn", "fretboard-mode-btn", "fretboard-viz", "mob-nav-vault",
        "vault-workspace-input", "vault-sync-now-btn", "vault-tab-songs", "vault-tab-progs",
        "vault-tab-favs", "vault-tab-cloud", "vault-panel-songs", "vault-panel-progs",
        "vault-panel-favs", "vault-panel-cloud", "saved-progs-list", "starred-songs-list",
        "cloud-billing-panel", "export-hub-dialog", "export-scope-select", "close-export-hub-btn",
        "hub-exp-midi-btn", "hub-exp-wav-btn", "hub-exp-stems-btn", "hub-exp-chordpro-btn",
        "hub-exp-abc-btn", "hub-exp-xml-btn", "hub-exp-tab-btn", "hub-exp-leadsheet-btn",
        "hub-exp-md-btn", "hub-exp-json-btn", "export-preview-pre", "copy-export-preview-btn",
        "ai-cowrite-dialog", "close-ai-cowrite-btn", "ai-prompt-input", "ai-generate-btn",
        "ai-result-box", "ai-apply-btn",
    ]
    expected_v6_ids = [
        "tooltips-toggle-btn", "song-builder-btn", "section-flow-bar", "intel-tab-song",
        "panel-song-builder", "song-blueprint-select", "blueprint-keep-active-chk",
        "apply-blueprint-btn", "fill-missing-sections-btn", "builder-arrangement-bar",
        "builder-transition-coach", "builder-play-song-btn", "song-parts-grid", "theory-tooltip",
    ]
    expected_v7_ids = [
        "builder-energy-viz",
    ]
    expected_v8_ids = [
        "beat-studio-btn", "intel-tab-beats", "panel-beats",
        "fretboard-play-arp-btn", "fretboard-play-hook-btn", "fretboard-label-btn",
        "lens-voicing-btn", "lens-arp-btn", "lens-hook-btn", "lens-full-btn",
        "beat-play-only-btn", "beat-fill-now-btn", "drum-kit-select", "swing-slider",
        "swing-readout", "fill-freq-select", "beat-bank-all-btn", "beat-bank-1-btn",
        "beat-bank-2-btn", "beat-load-preset-btn", "beat-variation-btn",
        "beat-pin-section-btn", "beat-clear-btn", "beat-step-grid",
    ]
    expected_v9_ids = [
        "mobile-quick-strip", "mob-bpm-down-btn", "mob-bpm-pill-btn", "mob-bpm-up-btn",
        "mob-tap-tempo-btn", "mob-beat-jump-btn", "mob-instrument-select", "mob-groove-select",
        "mob-sound-sheet-btn", "tempo-dialog", "close-tempo-dialog-btn",
        "tempo-minus5-btn", "tempo-minus1-btn", "tempo-number-input", "tempo-plus1-btn", "tempo-plus5-btn",
        "tempo-modal-slider", "tempo-tap-pad-btn", "tempo-half-btn", "tempo-double-btn", "tempo-presets-grid",
        "tempo-play-style-select", "tempo-bass-feel-select", "tempo-drum-kit-select", "tempo-lead-timbre-select",
        "tempo-swing-slider", "tempo-swing-val", "tempo-reverb-slider", "tempo-reverb-val",
        "tempo-mute-chords-btn", "tempo-mute-bass-btn", "tempo-mute-melody-btn", "tempo-mute-drums-btn",
    ]
    expected_v13_ids = [
        "nl-director-bar", "nl-director-label", "nl-director-source-pill", "nl-director-input",
        "nl-director-submit-btn", "nl-director-undo-btn", "nl-director-status", "ai-direct-modify-btn",
    ]
    expected_v14_ids = [
        "quick-chord-clear-btn", "nl-director-clear-btn", "clear-section-btn", "clear-all-btn",
        "reset-song-filters-btn", "clear-lyrics-btn", "clear-arr-btn", "builder-clear-all-btn",
        "melody-bar-strip", "melody-bar-tabs", "clear-melody-bar-btn",
    ]
    expected_v15_ids = [
        "audio-unlock-btn", "volume-slider", "tempo-volume-slider", "tempo-volume-val",
    ]
    expected_v17_ids = [
        "mob-nav-zen", "zen-mode-btn", "zen-stage", "zen-key-select", "zen-mode-select",
        "zen-bpm-down-btn", "zen-bpm-btn", "zen-bpm-up-btn", "zen-exit-btn",
        "zen-section-btn", "zen-prog-strip", "zen-undo-btn", "zen-clear-btn",
        "zen-wheel-stage", "zen-wheel-container", "zen-zoom-btn", "zen-pad-mode-btn", "zen-7ths-btn",
        "zen-groove-btn", "zen-sound-btn", "zen-melody-bar", "zen-play-btn", "zen-spark-btn",
        "zen-melody-spark-btn", "zen-melody-rec-btn", "zen-melody-clear-btn", "zen-melody-steps",
        "zen-keyboard-box", "zen-oct-down-btn", "zen-oct-label", "zen-oct-up-btn", "zen-piano",
    ]
    for vid in expected_v3_ids + expected_v4_ids + expected_v5_ids + expected_v6_ids + expected_v7_ids + expected_v8_ids + expected_v9_ids + expected_v13_ids + expected_v14_ids + expected_v15_ids + expected_v17_ids:
        assert vid in html_ids, f"Missing expected DOM id #{vid} in index.html"

    from html.parser import HTMLParser
    class IntelPanelParser(HTMLParser):
        def __init__(self):
            super().__init__()
            self.depth_stack = []
            self.intel_parents = {}
        def handle_starttag(self, tag, attrs):
            attr_d = dict(attrs)
            pid = attr_d.get("id", "")
            cls = attr_d.get("class", "")
            if pid in ("panel-songs", "panel-song-builder", "panel-voicings", "panel-lyrics", "panel-beats"):
                parent = next((x for x in reversed(self.depth_stack) if x in ("panel-songs", "panel-song-builder", "panel-voicings", "panel-lyrics", "panel-beats")), None)
                self.intel_parents[pid] = parent
            if tag not in ("input", "meta", "link", "br", "hr", "img"):
                self.depth_stack.append(pid or cls or tag)
        def handle_endtag(self, tag):
            if tag not in ("input", "meta", "link", "br", "hr", "img") and self.depth_stack:
                self.depth_stack.pop()

    p_check = IntelPanelParser()
    p_check.feed(html)
    assert len(p_check.intel_parents) == 5 and all(v is None for v in p_check.intel_parents.values()), (
        f"Intel panels must all be siblings, not nested: {p_check.intel_parents}"
    )
    print(f"[PASS] DOM ID cross-check ({len(html_ids)} IDs) & JS/CSS syntax balance passed.")


def verify_song_db_and_narrowing():
    # Edge cases from plan: B, Bb, Bm, Bbm, B°, Bb°
    edge_expected = {
        "B": (11, "maj"),
        "Bb": (10, "maj"),
        "Bm": (11, "min"),
        "Bbm": (10, "min"),
        "B°": (11, "dim"),
        "Bb°": (10, "dim"),
    }
    for sym, exp in edge_expected.items():
        got = parse_chord_py(sym)
        assert got == exp, f"Chord parse mismatch for {sym}: got {got}, expected {exp}"

    songs_txt = open(os.path.join(ROOT, "js", "songs.js"), encoding="utf-8").read()
    m_genres = re.search(r"var\s+GENRES\s*=\s*(\[.*?\]);", songs_txt, re.S)
    m_secs = re.search(r"var\s+SECTIONS\s*=\s*(\[.*?\]);", songs_txt, re.S)
    m_compact = re.search(r"const\s+COMPACT_SONGS\s*=\s*(\[.*?\]);", songs_txt, re.S)
    assert m_genres and m_secs and m_compact, "Could not locate GENRES/SECTIONS/COMPACT_SONGS in js/songs.js"

    genres = json.loads(m_genres.group(1))
    sections = json.loads(m_secs.group(1))
    compact = json.loads(m_compact.group(1))

    assert len(compact) >= 6000, f"Expected >= 6000 songs, found {len(compact)}"

    song_db = []
    norm_songs = []
    seen_pairs = set()
    decade_counts = {}

    for idx, row in enumerate(compact):
        title, artist, year, g_idx, s_idx, bpm, orig_key, chords_str = row[:8]
        assert isinstance(title, str) and title.strip(), f"Invalid title at row {idx}"
        assert isinstance(artist, str) and artist.strip(), f"Invalid artist at row {idx}"
        assert 1900 <= year <= 2026, f"Invalid year {year} at row {idx}"
        assert 40 <= bpm <= 220, f"Invalid bpm {bpm} on {title}"
        assert 0 <= g_idx < len(genres) and 0 <= s_idx < len(sections), f"Invalid genre/sec idx at {idx}"

        pair = (title.lower(), artist.lower())
        assert pair not in seen_pairs, f"Duplicate (title, artist) found: {pair}"
        seen_pairs.add(pair)

        chords = chords_str.split()
        assert len(chords) >= 2, f"Need >=2 chords on {title}"
        parsed_chords = [parse_chord_py(c) for c in chords]
        assert all(p is not None for p in parsed_chords), f"Unparsable chord in {title}: {chords}"

        dec = (year // 10) * 10
        decade_counts[dec] = decade_counts.get(dec, 0) + 1

        song_obj = {
            "id": f"song-{idx}",
            "title": title,
            "artist": artist,
            "year": year,
            "genre": genres[g_idx],
            "section": sections[s_idx],
            "bpm": bpm,
            "originalKey": orig_key,
            "chords": chords,
        }
        song_db.append(song_obj)
        norm_songs.append((song_obj, parsed_chords))

    early_1900s = sum(cnt for dec, cnt in decade_counts.items() if 1900 <= dec <= 1940)
    from_1950s_on = sum(cnt for dec, cnt in decade_counts.items() if dec >= 1950)
    assert early_1900s >= 400, f"Expected >= 400 songs from 1900-1949, found {early_1900s}"
    assert from_1950s_on >= 5000, f"Expected >= 5000 songs from 1950s onward, found {from_1950s_on}"
    for dec in (1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020):
        assert decade_counts.get(dec, 0) >= 150, f"Expected >= 150 songs in {dec}s, found {decade_counts.get(dec, 0)}"

    sequences = [
        (["C"], ["C", "G"], ["C", "G", "Am"], ["C", "G", "Am", "F"]),
        (["D"], ["D", "A"], ["D", "A", "Bm"], ["D", "A", "Bm", "G"]),
        (["C"], ["C", "Am"], ["C", "Am", "F"], ["C", "Am", "F", "G"]),
        (["G"], ["G", "B"], ["G", "B", "C"], ["G", "B", "C", "Cm"]),
    ]

    seq_counts = {}
    for seq in sequences:
        counts = []
        prev_set = None
        for step in seq:
            matches = match_sequence(norm_songs, step)
            counts.append(len(matches))
            cur_set = set(matches)
            if prev_set is not None:
                assert cur_set.issubset(prev_set), f"Non-monotonic match at {step}"
            prev_set = cur_set
        assert counts[0] > counts[1] >= counts[2] >= counts[3] >= 1, (
            f"Expected monotonic narrowing >=1 for {seq}, got {counts}"
        )
        seq_counts[" -> ".join(seq[-1])] = counts
        print(f"[PASS] Narrowing {seq[-1]}: {' -> '.join(str(c) for c in counts)}")

    assert seq_counts["C -> G -> Am -> F"] == seq_counts["D -> A -> Bm -> G"], (
        "Transposed I-V-vi-IV patterns must yield identical pattern counts"
    )
    print(f"[PASS] Song database validated: {len(song_db)} unique songs (1900-1949: {early_1900s}, 1950s+: {from_1950s_on}).")
    print(f"[PASS] Decade counts: {sorted(decade_counts.items())}")


def verify_server_api():
    """Verify server.py Cloud Vault, Billing Status, and AI Co-Write HTTP routes."""
    import subprocess
    import time

    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    proc = None
    base_url = "http://127.0.0.1:8080"

    def api_call(method, path, payload=None, extra_headers=None):
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        headers = {"Content-Type": "application/json"} if payload is not None else {}
        if extra_headers:
            headers.update(extra_headers)
        req = urllib.request.Request(f"{base_url}{path}", data=data, headers=headers, method=method)
        with opener.open(req, timeout=10) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))

    def raw_request(method, path, payload=None, extra_headers=None):
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        headers = {"Content-Type": "application/json"} if payload is not None else {}
        if extra_headers:
            headers.update(extra_headers)
        req = urllib.request.Request(f"{base_url}{path}", data=data, headers=headers, method=method)
        try:
            with opener.open(req, timeout=10) as resp:
                return resp.status, dict(resp.headers), resp.read().decode("utf-8", errors="replace")
        except urllib.error.HTTPError as he:
            return he.code, dict(he.headers), he.read().decode("utf-8", errors="replace")

    # Use running local server if available, otherwise launch an ephemeral one.
    try:
        st, _ = api_call("GET", "/api/cloud/status?workspace=verify_ws")
        if st != 200:
            raise RuntimeError("Unexpected status")
    except Exception:
        test_port = 18095
        base_url = f"http://127.0.0.1:{test_port}"
        env = dict(os.environ)
        env["PORT"] = str(test_port)
        proc = subprocess.Popen(
            [sys.executable, os.path.join(ROOT, "server.py"), "--no-browser"],
            env=env,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        for _ in range(20):
            try:
                st, _ = api_call("GET", "/api/cloud/status?workspace=verify_ws")
                if st == 200:
                    break
            except Exception:
                time.sleep(0.25)

    try:
        ws = "verify_api_ws"
        st, status_data = api_call("GET", f"/api/cloud/status?workspace={ws}")
        assert st == 200 and status_data.get("ok") is True, f"Bad cloud status: {status_data}"
        assert "projectId" in status_data and "billingEnabled" in status_data, f"Missing telemetry keys: {status_data}"

        test_item = {
            "id": "verify-prog-1",
            "title": "Verify I-V-vi-IV",
            "chords": ["C", "G", "Am", "F"],
            "tonicPc": 0,
            "modeKey": "major",
        }
        st, saved = api_call("POST", "/api/vault/item", {"workspace": ws, "kind": "progression", "item": test_item})
        assert st == 200 and saved.get("ok") is True, f"POST /api/vault/item failed: {saved}"

        st, vault = api_call("GET", f"/api/vault?workspace={ws}")
        assert st == 200 and any(p.get("id") == "verify-prog-1" for p in vault.get("progressions", [])), (
            f"Saved progression missing in GET /api/vault: {vault}"
        )

        st, deleted = api_call("DELETE", f"/api/vault/item?workspace={ws}&kind=progression&id=verify-prog-1")
        assert st == 200 and deleted.get("ok") is True, f"DELETE /api/vault/item failed: {deleted}"

        st, ai_res = api_call("POST", "/api/ai/co-write", {
            "prompt": "Warm sunset pop hook",
            "tonicPc": 0,
            "modeKey": "major",
            "keyName": "C Major",
            "sectionName": "Chorus",
            "currentChords": ["C", "G", "Am", "F"],
            "bpm": 112,
        })
        assert st == 200 and ai_res.get("ok") is True and len(ai_res.get("suggestion", {}).get("chords", [])) >= 2, (
            f"POST /api/ai/co-write failed: {ai_res}"
        )

        st_mod, mod_res = api_call("POST", "/api/ai/modify", {
            "prompt": "Make it darker in D minor at 92 BPM with Rhodes and a trap 808 beat",
            "stateSummary": {"tonicPc": 0, "modeKey": "major", "bpm": 100, "activeSection": "Verse", "activeChords": ["C", "G", "Am", "F"]},
        })
        m_obj = mod_res.get("modification") or {}
        assert st_mod == 200 and mod_res.get("ok") is True and m_obj.get("tonicPc") == 2 and m_obj.get("modeKey") == "minor" and m_obj.get("bpm") == 92 and m_obj.get("instrument") == "rhodes", (
            f"POST /api/ai/modify failed: {mod_res}"
        )
        st_neg, neg_res = api_call("POST", "/api/ai/modify", {
            "prompt": "no melody, remove harmony, mute chords, octave up",
            "stateSummary": {"tonicPc": 0, "modeKey": "major", "bpm": 100},
        })
        neg_obj = neg_res.get("modification") or {}
        assert st_neg == 200 and neg_obj.get("harmonyVoice") is False and neg_obj.get("muteChords") is True and neg_obj.get("melodyAction") == "clear", (
            f"AI fallback negation check failed: {neg_res}"
        )

        st_empty, _, _ = raw_request("POST", "/api/ai/modify", {"prompt": "   "})
        assert st_empty == 400, f"Expected 400 on empty /api/ai/modify prompt, got {st_empty}"

        st_src, src_hdrs, _ = raw_request("GET", "/server.py")
        assert st_src == 404, f"Expected /server.py to be blocked with 404, got {st_src}"

        st_idx, idx_hdrs, _ = raw_request("GET", "/index.html")
        idx_hdrs_l = {k.lower(): v for k, v in idx_hdrs.items()}
        csp_val = idx_hdrs_l.get("content-security-policy", "")
        assert st_idx == 200, f"GET /index.html returned {st_idx}"
        assert "default-src" in csp_val and "media-src" in csp_val and "frame-ancestors 'none'" in csp_val, f"Incomplete CSP header: {idx_hdrs_l}"
        assert idx_hdrs_l.get("x-content-type-options") == "nosniff" and idx_hdrs_l.get("x-frame-options") == "DENY", f"Missing security headers: {idx_hdrs_l}"

        ws_priv = "ws_verify_priv_v7"
        priv_hdr = {"X-Vault-Key": "vk_verify_secret_key_123"}
        st, _ = api_call("POST", "/api/vault/item", {"workspace": ws_priv, "kind": "progression", "item": test_item}, priv_hdr)
        assert st == 200, "Private keyed POST failed"
        st_unauth, _, _ = raw_request("GET", f"/api/vault?workspace={ws_priv}")
        assert st_unauth == 403, f"Expected 403 for unauthenticated private workspace GET, got {st_unauth}"
        st_auth, auth_vault = api_call("GET", f"/api/vault?workspace={ws_priv}", None, priv_hdr)
        assert st_auth == 200 and "keyHash" not in auth_vault, "Authenticated GET failed or leaked keyHash"
        st, _ = api_call("DELETE", f"/api/vault/item?workspace={ws_priv}&kind=progression&id=verify-prog-1", None, priv_hdr)
        assert st == 200

        # Populated unkeyed custom workspace cannot be hijacked by a late X-Vault-Key
        ws_open = "open_takeover_guard_ws"
        st_open, _ = api_call("POST", "/api/vault/item", {"workspace": ws_open, "kind": "progression", "item": test_item})
        assert st_open == 200
        st_lock_attempt, _, _ = raw_request("POST", "/api/vault/item", {"workspace": ws_open, "kind": "progression", "item": test_item}, {"X-Vault-Key": "attacker_key"})
        st_after_read, _ = api_call("GET", f"/api/vault?workspace={ws_open}")
        assert st_lock_attempt == 200 and st_after_read == 200, "Populated open workspace should not lock out unkeyed readers"
        api_call("DELETE", f"/api/vault/item?workspace={ws_open}&kind=progression&id=verify-prog-1")

        print(f"[PASS] Server Vault, Key Auth, Security Headers, Billing & AI API routes verified ({base_url}, AI source={ai_res.get('source')}).")
    finally:
        if proc is not None:
            proc.terminate()
            proc.wait(timeout=5)


def main():
    html, script_srcs = verify_http_and_html()
    verify_dom_and_syntax(html, script_srcs)
    verify_song_db_and_narrowing()
    verify_server_api()
    print("ALL VERIFICATION CHECKS PASSED")


if __name__ == "__main__":
    main()
