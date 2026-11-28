# Orbital Fifths — Agent & Contributor Guide

## Architecture Invariant

Orbital Fifths is intentionally **zero-build and zero-dependency**:
- **Frontend**: Plain ES5-compatible IIFE modules under `js/` loaded sequentially via `<script>` tags in `index.html`, attaching to `window.OrbitalFifths`. Must run seamlessly across `file://`, local `http://127.0.0.1:8080`, GitHub Pages (`https://kesil.github.io/orbital-fifths/`), and Google Cloud Run.
- **Backend (`server.py`)**: Python 3.10+ standard library only (no `pip` dependencies required). Serves static files cleanly on `127.0.0.1` locally and `0.0.0.0:$PORT` on Cloud Run, plus `/api/cloud/*`, `/api/vault*`, and `/api/ai/*` routes with offline `.vault_data/` and local music-theory fallbacks.

Do not introduce npm/webpack/vite build steps or third-party Python requirements unless explicitly requested.

## Repository Map

- `index.html` — Application shell, SVG wheel container, modals, and strict `<script>` load order (`theory` -> `songs` -> `audio` -> `melody` -> `wheel` -> `visuals` -> `export` -> `cloud` -> `app`).
- `css/styles.css` — Dark studio theme, responsive desktop/tablet/phone rules, accessibility focus & muted-stem indicators.
- `js/theory.js` — Pitch classes, chord parsing/voicings, modes, key mood profiles, CAGED guitar diagrams, harmonic tension, modulations, and hitmaker diagnostics (`OrbitalFifths.Theory`).
- `js/songs.js` — Embedded 9,505-song progression dataset (1900s–2020s) (`OrbitalFifths.Songs`).
- `js/audio.js` — Web Audio synthesizer (12 chord instruments, 8 lead timbres, 7 bass feels, 4 drum kits), 22 groove presets, procedural Beat Generator, lookahead transport scheduler, microphone pitch detector, and iOS/browser autoplay unlock (`OrbitalFifths.Audio`).
- `js/melody.js` — 8th-note Piano Roll & playable 2-octave keyboard (`OrbitalFifths.Melody`).
- `js/wheel.js` — Interactive 36-wedge + 12-bezel SVG Circle of Fifths renderer (`OrbitalFifths.Wheel`).
- `js/visuals.js` — HiDPI audio visualizer, 12-fret guitar neck map, harmonic tension arc, and song energy arc (`OrbitalFifths.Visuals`).
- `js/export.js` — 9-format exporter (SMF Format 1 MIDI, Stereo WAV, ZIP-bundled WAV Stems, ChordPro, ABC, MusicXML 4.0, Guitar Tab, Lead Sheet, Markdown/JSON) (`OrbitalFifths.Export`).
- `js/cloud.js` — `localStorage` + keyed GCS/local Vault sync & Cloud/Billing telemetry (`OrbitalFifths.Cloud`).
- `js/app.js` — State store, DOM binding (`cacheDom()`), undo/redo history, plain-language AI Music Director client, and UI controller (`OrbitalFifths.App`).
- `server.py` — Threaded HTTP server, CSP/security headers, GCS/local Vault API, Cloud Billing telemetry, and Vertex AI Gemini endpoints.
- `tests/verify_app.py` — Automated integrity, DOM ID, syntax balance, song narrowing, security header, Vault auth, and AI route verification suite.

## Engineering Rules

1. **Keep DOM IDs Synchronized**: Every `id="..."` referenced in `js/app.js` (`cacheDom()`) or `tests/verify_app.py` (`expected_*_ids`) must exist in `index.html` with matching spelling.
2. **Preserve WebAudio User Activation**: Any new trigger that initiates audio on click/tap must invoke `Audio.ensureContext()` synchronously inside the user gesture (`pointerup` / `click`) before `fetch()`, `setTimeout()`, or async callbacks. Keep `activeSingleChordVoices` (wedge audition) isolated from `activeLoopVoices` (backing transport).
3. **Preserve WCAG 2.2 AA & Mobile Layout Parity**:
   - Maintain `>= 4.5:1` text contrast (`opacity: 1` on muted stem buttons; use dashed border + strikethrough instead of transparency).
   - Keep interactive hit targets `>= 24×24px`, preserve focus when disabling Clear/Undo controls (`preserveFocusBeforeDisable`), and avoid horizontal page/tab overflow from `360px` to `1440px+`.
4. **Maintain Server Security Boundaries**:
   - Never widen static serving beyond `index.html` and `STATIC_SUBASSET_RE` (`server.py`, `.env*`, dotfiles, and `.vault_data/` must remain inaccessible over HTTP).
   - Keep `bind_on_empty` limited to unpopulated workspaces and never include `"null"` in `ALLOWED_ORIGINS`.

## Common Commands

```sh
# Run locally with browser auto-launch
python server.py

# Run headless server on 127.0.0.1:8080
python server.py --no-browser

# Run full verification suite
python tests/verify_app.py

# Push updates to GitHub + GitHub Pages
git push origin main

# Deploy container to Google Cloud Run
gcloud run deploy orbital-fifths --project=orbital-fifths-3590 --region=us-central1 --source . --allow-unauthenticated
```
