# Orbital Fifths — Architecture

## Runtime Topologies & Module Flow

Orbital Fifths runs cleanly in four deployment modes using a single zero-build ES5 frontend (`index.html` + `css/` + `js/`) and a stdlib-only Python backend (`server.py`).

```mermaid
flowchart LR
  subgraph Client["Browser Runtime (Zero-Build ES5 IIFE)"]
    T["theory.js<br/>OrbitalFifths.Theory"] --> A["app.js<br/>OrbitalFifths.App"]
    S["songs.js<br/>9,505 Hit Songs"] --> A
    AU["audio.js<br/>WebAudio Synth & Transport"] --> A
    M["melody.js<br/>Piano Roll & Keys"] --> A
    W["wheel.js<br/>SVG Circle of Fifths"] --> A
    V["visuals.js<br/>Fretboard, Arcs & Viz"] --> A
    E["export.js<br/>MIDI, WAV/ZIP, MusicXML"] --> A
    C["cloud.js<br/>Vault & API Client"] --> A
  end

  subgraph Hosts["Hosting Modes"]
    FILE["file:// Direct Launch<br/>(Offline Synth & localStorage)"]
    GHP["GitHub Pages<br/>(kesil.github.io/orbital-fifths/)"]
    LOCAL["Local server.py<br/>(.vault_data/ + Theory AI Fallback)"]
    CR["Cloud Run Container<br/>(GCS Vault + Billing + Vertex AI)"]
  end

  FILE --> Client
  LOCAL --> Client
  GHP -->|Static Assets| Client
  Client -->|CORS API Calls| CR
  CR --> Client
```

## Script Load Order (`index.html`)

Because there is no bundler, modules communicate via `window.OrbitalFifths` and must remain in this exact `<script>` order in `index.html`:

1. `js/theory.js` — Music theory tables, chord parser, voicings, guitar CAGED boxes, modulations, and diagnostic Hitmaker tips.
2. `js/songs.js` — Self-contained database of 9,505 songs (1900s–2020s).
3. `js/audio.js` — Live & offline synthesis engine, Beat Studio procedural generator, and lookahead scheduler.
4. `js/melody.js` — Variable-beat 8th-note Piano Roll and interactive 2-octave keyboard.
5. `js/wheel.js` — Interactive 36-wedge SVG Circle of Fifths and central pitch-class polygon.
6. `js/visuals.js` — HiDPI audio visualizer (`Spectrum`, `Chroma`, `Scope`), 12-fret guitar neck, harmonic tension arc, and song energy arc.
7. `js/export.js` — Client-side binary & notation encoders (SMF Format 1 `.mid`, 16-bit PCM `.wav`, STORE `.zip` stems bundle, `.cho`, `.abc`, `.musicxml`, `.tab.txt`, `.md`, `.orbital.json`).
8. `js/cloud.js` — Dual localStorage + remote REST synchronization (`getApiBase()` switches cleanly between same-origin, `file://`, and `github.io`).
9. `js/app.js` — Central state store, undo/redo stack, DOM cache (`cacheDom()`), event wiring, and AI Music Director orchestrator.

## Audio & DSP Signal Chain (`js/audio.js`)

- **Master Bus**: Voices route to `dryGain` (`1 - reverbMix * 0.45`) and optionally through a `190 Hz` high-pass filter -> 2.0s velvet-noise `ConvolverNode` -> `wetGain` (`reverbMix`), then sum into `DynamicsCompressorNode` (`-13 dB` threshold, `4.2:1` ratio) -> `preClipGain` (`0.82`) -> `2x` oversampled `WaveShaperNode` soft clipper -> `masterGain` (`settings.volume`) -> `AnalyserNode` (`fftSize = 1024`) -> `ctx.destination`.
- **Voice Isolation**: Single-chord auditions track voices in `activeSingleChordVoices`; loop transport voices track in `activeLoopVoices`. Pressing wedges fades only single-audition voices so an active loop continues uninterrupted.
- **Autoplay & Mobile Unlock**: Capture listeners on `pointerup`, `touchend`, `click`, and `keydown`, plus `visibilitychange`, prime a 1-frame buffer and configure `navigator.audioSession = 'playback'` (with a silent looping WAV `<audio>` fallback on older Apple touch devices).
- **Offline Render Parity (`js/export.js`)**: `renderWavBlobForState()` mirrors the live master chain gain staging (`0.82` pre-clip gain + `songState.volume`) on `OfflineAudioContext` for master WAV and 4-stem ZIP exports (`Chords`, `Bass`, `Lead`, `Drums`).

## State & Persistence Model (`js/app.js`, `js/cloud.js`)

- **Primary Local Key**: `orbital_fifths_studio_v5` stores key/mode, BPM, volume, instrument, play style, bass feel, drum kit, 6 sections (`Intro`, `Verse`, `Pre-Chorus`, `Chorus`, `Bridge`, `Outro`), `arrangement` timeline, `beatPattern`, and `melodyNotes` (normalized with `melodyGrid: 8` to prevent reload step scaling).
- **Share Links**: Compact state serialization into `#s=<base64url>` hash fragments (automatically backing up any prior local song to the Vault on load).
- **Private Cloud Vault**: Each custom workspace generates a random `ws_<hex>` workspace ID and `vk_<hex>` secret stored in `localStorage` and hashed server-side (`SHA-256`) via `X-Vault-Key`. Unpopulated workspaces bind on first keyed write (`bind_on_empty`), while populated unkeyed workspaces cannot be taken over after the fact.

## Backend HTTP & API Contract (`server.py`)

- **Static Security**: Only `/`, `/index.html`, and paths matching `STATIC_SUBASSET_RE` (`^/(?:css|js)/[A-Za-z0-9_.-]+\.(?:css|js)$`) are served, enforcing `CSP_POLICY`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and CORS allowlisting (`ALLOWED_ORIGINS` + localhost loopback regex).
- **Endpoints**:
  - `GET /api/cloud/status` — Mode (`gcp` or `local`), GCS bucket, billing guardrails, and Vault item counts.
  - `GET /api/vault` & `POST /api/vault` — Full workspace Vault read and batch merge/sync (max `512 KB` body).
  - `POST /api/vault/item` & `DELETE /api/vault/item` — Upsert/delete single progression, song, or starred item (max `128 KB` body).
  - `POST /api/ai/co-write` — Suggests contrasting progressions & hooks via Vertex AI Gemini or deterministic music-theory fallback.
  - `POST /api/ai/modify` — Parses natural-language instructions (`D minor`, `92 BPM`, `trap 808`, `no harmony`, etc.) into structured studio state patches via Vertex AI Gemini or local deterministic parser.
