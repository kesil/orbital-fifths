# Orbital Fifths — Songwriter & Melody Studio

Interactive Circle of Fifths workstation built for songwriters, composers, and producers across **desktop, tablet, and phone**. Runs 100% offline with zero external dependencies or build steps, or backed by Python + Google Cloud Run for Vault sync and Vertex AI songwriting direction.

## Live Deployments

- **Full Cloud Edition (Cloud Run — Vault, Billing Telemetry & Vertex AI)**: https://orbital-fifths-710006479814.us-central1.run.app
- **GitHub Pages Mirror (CORS-connected to Cloud Run API)**: https://kesil.github.io/orbital-fifths/

## How to Run

- **Direct Launch (Zero Server Needed)**: Open [`index.html`](index.html) directly in any modern browser (`Chrome`, `Edge`, `Firefox`, `Safari`).
- **One-Click Local Server (Windows / macOS / Linux)**: Double-click [`launch.bat`](launch.bat) (Windows), run `./launch.sh` (macOS/Linux), or run `python server.py` to serve on localhost and auto-open your browser.
- **Headless / Server Mode**: `python server.py --no-browser` (or configure environment variables from [`.env.example`](.env.example)).
- **Google Cloud Run Deployment**: Containerized via [`Dockerfile`](Dockerfile) and [`server.py`](server.py) (`PORT`, gzip compression, GCS Vault, Cloud Billing telemetry, Vertex AI Gemini Co-Producer). Deploy with:
  ```sh
  gcloud run deploy orbital-fifths --project=orbital-fifths-3590 --region us-central1 --source . --allow-unauthenticated
  ```

## Project Layout

```text
orbital-fifths/
├── index.html          # Application shell & script load order
├── server.py           # Stdlib HTTP server + Cloud Vault / Billing / Vertex AI API
├── css/
│   └── styles.css      # Responsive studio theme & WCAG 2.2 AA styling
├── js/                 # Zero-build frontend modules (window.OrbitalFifths)
│   ├── theory.js       # Harmony, CAGED voicings, modes & Hitmaker diagnostics
│   ├── songs.js        # 9,505-song progression corpus (1900s–2020s)
│   ├── audio.js        # WebAudio synth, 22 grooves, Beat Generator & scheduler
│   ├── melody.js       # Piano roll & 2-octave playable keyboard
│   ├── wheel.js        # Interactive SVG Circle of Fifths & chord polygon
│   ├── visuals.js      # Audio visualizer, guitar neck, tension & energy arcs
│   ├── export.js       # 9-format exporter (MIDI, WAV/ZIP stems, MusicXML, etc.)
│   ├── cloud.js        # LocalStorage + keyed Cloud Vault client
│   └── app.js          # App controller, state store & AI Director integration
├── docs/
│   └── ARCHITECTURE.md # System architecture, DSP chain & API contracts
├── tests/
│   └── verify_app.py   # Offline, DOM, song-corpus & server API verification suite
├── .vscode/            # IDE debug launch configs, tasks & editor settings
├── .env.example        # Optional Cloud Run / GCP / port environment variables
├── Dockerfile          # Production non-root python:3.12-slim Cloud Run image
├── AGENTS.md           # Codebase invariants & contributor guidelines
├── launch.bat / launch.sh
└── pyproject.toml      # Project metadata (zero external dependencies)
```

For architectural details, DSP chain diagrams, and module invariants, see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and [`AGENTS.md`](AGENTS.md).

## Core Capabilities

- **Generous Interactive Music-Theory & Songwriting Tooltips (`💡 Tips`)**:
  - Instant glassmorphic hover & focus cards across all 36 Circle of Fifths wedges, 12 outer key bezel arcs, `#key-root-select`, `#key-mode-select`, `#cof-hub-key`, progression bars, Harmonic Tension Arc columns, 12-fret guitar neck notes, piano roll & playable keyboard keys, Hook DNA metrics, and studio controls—including **Historical Affect & Popular Music Mood Profiles** for all 24 keys + 6 modes (e.g. Eb Major Beethoven Eroica warmth, F Minor tragic gravity, D Dorian modal groove) plus scale degrees, common tones, and songwriting suggestions.
- **Interactive 12-Fret Guitar Coach & Proportional String Gauges (`🎸 Voicings`)**:
  - Physically proportional string widths (`6E` thick bronze wound `3.4px` tapering to `1e` fine plain steel `0.92px`) across both CAGED chord boxes and the 12-fret neck, pearloid inlays (`3, 5, 7, 9, 12`), fixed left-handed mirroring & open-string nut separation, virtual capo behind-capo blackout shading, **4 Neck Lenses** (`Chord Shape`, `Arpeggio Box`, `Hook Box`, `Full Key`), `Notes` vs `Intervals (R, 3, 5, ♭7)` labels, and animated **▶ Play Arpeggio** / **▶ Play Hook** demos with physical-modeled acoustic pluck synthesis.
- **Upgraded Diagnostic Hitmaker Coach**:
  - Stays active on empty sections with contrasting starter loops, diagnoses section contrast (`Chorus === Verse`, missing `Pre-Chorus V7`), preserves 16-beat phrasing with `2b+2b` turnaround splits, adds key-safe `Lush 7ths`, rhythm/groove upgrades, topline hook sparks, and offers non-destructive **▶ Preview** buttons before committing.
- **Interactive 16-Step Beat Studio (`🥁 Beat`), 22 Grooves, 4 Drum Kits & 12 Instruments**:
  - **12 polyphonic chord instruments** (`Felt Piano`, `Grand Piano`, `Rhodes EP`, `Wurlitzer EP`, `Acoustic Guitar`, `Nylon Guitar`, `Clean Electric`, `Warm Strings`, `Warm Organ`, `Warm Synth`, `80s Synth Pluck`, `Brass Poly`), **8 lead timbres** (`Flute`, `Electric Solo`, `Wood Marimba`, `Dark Synth Pluck`, etc.), **7 bass feels** (incl. `Syncopated Pocket`, `Tonic Pedal 8ths`, `808 Sub Drop`), and **4 Drum Kits** (`Studio`, `TR-808`, `Vintage Tape`, `Dry Brush`).
  - **Auto-Populated 4-Lane × 16-Step Beat Studio, Symbol Key & Procedural Beat Generator**: Every groove preset automatically populates the 16-step grid, paired with an inline **Step Symbol Key** (`Blank = Off`, `• = Normal`, `! = Accent / Rimshot`, `O = Open Hat`, `★ = 808 Sub / Clap / Clave`, `1 e & a` subdivisions) and live screen-reader step status, plus a dedicated **Beat Generator (`✦ Spark Beat`)** across 10 styles (`Smart Match (Section + BPM)`, `Pop / Rock Hook`, `4-On-Floor / Nu-Disco`, `Trap / 808 Hat Rolls`, `Lo-Fi / Boom-Bap Pocket`, `Tresillo / Reggaeton / Afro`, `Funk / Ghost Breakbeat`, `Indie / Synthwave Drive`, `Acoustic / Singer-Songwriter`, `Euclidean Polyrhythm`) and 1-click groove transforms (**`Lock to Melody`**, **`Syncopate`**, **`Half / Double`**, and **`✦ Mutate`**), alongside `Swing 0–65%`, `Fills` frequency, `⚡ Trigger Fill`, standalone zero-chord `▶ Drums Only`, `Pin to Section`, keyboard focus persistence, and mobile `Steps 1–8 / 9–16` bank toggle with full Web Audio, stereo WAV, and GM1 MIDI export parity.
- **WCAG 2.2 AA Accessibility & Symbol Legends**:
  - Keyboard-first navigation with skip link (`#main-workbench`), semantic `<h1>`/`<h2>` landmarks, arrow-key `tablist` switching with roving `tabindex`, persistent keyboard focus across live Beat Studio & Piano Roll toggles, accessible modal/popover focus restoration, explicit accessible names on all icon controls, high-contrast dark theme & muted stem badges, inline notation legends across Wheel/Guitar/Beats, and `>=24×24px` touch targets.
- **Multi-Loop Full-Song Builder (`🏗 Song Builder`) & Energy Arc**:
  - 6 full-song sections (**Intro, Verse, Pre-Chorus, Chorus, Bridge, Outro**) with interactive **Song Energy Arc** chart, per-section drum grooves, comping styles, bassline feels, `Auto`/`ON`/`OFF` 3rd-harmony lifts, `1×`/`2×` arrangement repeat counts, reorder/duplicate timeline controls (`◀`/`▶`/`⧉`/`×`), per-section loop playback (`▶ Loop`), transition seam auditions (`▶ → Chorus`) with automatic turnaround drum fills, **Transition Seam Coach**, context-aware companion section suggestions, `✦ Fill Empty Parts`, and **6 1-Click Full-Song Blueprints** (`✦ Build Full Song`).
- **Always-Visible Phone Tempo, Sound & Quick Mix Bar (`⏱ BPM` + `🎛 Mix`) + `Aa` Scaling + On-Screen Tabs, 1-Click Clears & Single-Screen Zen Mode (`✧ Zen`)**:
  - Dedicated two-row phone control strip directly under the top bar (`−`/`+` hold-to-repeat BPM steppers, clickable `⏱ BPM` pill, `Tap`, `🥁 Beat`, Instrument & Groove pickers, and `🎛 Mix`) plus a **Tempo, Pocket & Mix** sheet, `Aa` typography scaling, wrapping **3×2 Section Tabs**, wrapped Melody & Filter toolbars, **Melody Bar Selector Tabs** (`All Bars`, `1`, `2`, ...) with single-bar phone Piano Roll zoom so zero tabs or buttons clip off narrow phone screens, color-coded **1-Click Clear** controls—all undoable (`Ctrl+Z`)—and a **Single-Screen Zero-Scroll Zen Mode** bottom tab (`✧ Zen`) featuring a key-zoomed interactive Circle of Fifths (with 1-tap `🔍 Full Wheel` zoom-out), an 8-step interactive melody bar with `✦ Melody` & `● Rec`, and a key-highlighted playable bottom keyboard (`Home`, `Chord`, `In Key`, `Out`).
- **36-Wedge Interactive SVG Circle of Fifths + Geometric Chord Polygon**:
  - Radial-gradient major/minor/diminished rings, clickable outer key-signature bezel arcs, frosted central hub medallion, playing-chord pulse glow, and a live **inner geometric chord polygon** connecting root triad & harmonic center.
  - Dynamic 7-chord diatonic harmonic window, next-chord gravity halos, live progression constellation arcs with combined multi-step badges (e.g. `1·5`), scroll-safe mobile touch taps, and `420ms` touch long-press (or `Shift+Click` / Right-Click) to audition chords.
- **4 New Studio Visualizations**:
  - **Harmonic Tension & 4-Voice Smooth Voice-Leading Arc (`SVG`)**: Plots tension curves and smooth voice-leading paths across chords in your active loop.
  - **Interactive 12-Fret Guitar Neck Map (`SVG`)**: Click any fret to audition pitches, switch between `Chord Tones` & `Scale & Hook` modes, apply Virtual Capo, or flip Left-Handed `↺`.
  - **3-Mode HiDPI Audio Visualizer**: Click the visualizer canvas to cycle `Spectrum` -> `Chroma` (12-pitch-class radial halo) -> `Scope`.
  - **Circle of Fifths Inner Chord Polygon**: Real-time harmonic geometry inside the central hub.
- **Cloud Vault, Saved Progressions & Starred Hits + Billing Telemetry**:
  - Save **Songs**, reusable **Chord Progressions** (`Load in Current Key` or `Original Key`), and **Starred Hits** locally in `localStorage` with private keyed Cloud Storage sync (`gs://orbital-fifths-3590-vault`) by Workspace ID.
  - **Cloud Billing & API Monitor + Gemini AI Co-Producer**: Live Cloud Storage, Cloud Billing API status, monthly spend guardrail telemetry (`$5.00` cap), and Vertex AI Gemini Co-Producer (`✨ Co-Write`) with instant local music-theory fallback.
- **Plain-Language Cloud AI Music Director (`✨ Ask Cloud AI`)**: Type any plain-English musical instruction directly beneath the progression (or from the mobile `✨ AI` quick jump) — such as key/mode shifts, semitone transpositions, BPM adjustments, 7th/9th or borrowed chords, instruments, trap/house/boom-bap drum grooves & beats, bass feels, melody generation, and `+3rd` vocal harmony — translated via Google Cloud Vertex AI (`POST /api/ai/modify`) into live studio changes with 1-click Undo (`Ctrl+Z`).
- **Broad 9-Format Export Suite (`↗ Export`)**:
  - **6-Track SMF Format 1 MIDI** (`.mid` incl. Channel 10 GM Drums), **Stereo Master WAV** (`.wav`), **4-Track Isolated WAV Stems** (`Chords`, `Bass`, `Lead`, `Drums`), **ChordPro** (`.cho`), **ABC Notation** (`.abc`), **MusicXML 4.0** (`.musicxml`), **6-String Guitar Tab** (`.tab.txt`), **Printable Lead Sheet / PDF** (`@media print`), and **Markdown / JSON** songbook backups (`.md`, `.orbital.json`) with `Section` vs. `Full Arrangement` scope and live preview.
- **Expanded Zero-Latency Web Audio Synthesis & Stem Mixer**:
  - **12 polyphonic chord instruments** + **8 lead timbres** + **7 bass feels** + **4 drum kits**, plus a Master Volume (`Vol`) slider, one-click **`🔇 Enable Audio / Unmute Chords`** recovery pill, non-blocking `pointerup`/`pen` + iOS Ring/Silent bypass unlock, stereo velvet-noise reverb, smart voice-leading inversions, single-ZIP multi-stem WAV bundles, and a live HiDPI visualizer.
- **Progressive Hit Song Matcher & Global Search (9,505 Songs, 1900s–2020s)**:
  - 9,505 unique real popular songs spanning the early 1900s through the 2020s (including 8,485 songs from the 1950s onward) across Pop, Rock, Indie, R&B/Soul, Folk/Country, Jazz/Standards, Electronic, and Blues/Classic R&B.
  - **Era Distribution Sparkline & Originality Badge**: Interactive clickable decade histogram (`1930s–2020s`) with rarity classification for your progression.
  - **Multi-Token & Roman Numeral Search**: Search across titles, artists, years/decades, chord sequences (`C G Am F`), or Roman numerals (`I-V-vi-IV`), toggle `Match + Chords` vs. `All 9,505 Songs`, or hit `/` / `Ctrl+K` from anywhere.
  - Filter by **Era/Decade**, **Genre**, **Sort Order** (`Top Hits`, `Oldest`, `Newest`), or **Exact Key vs. Transposed Pattern**, with **Smart Hybrid Next Chords** (empirical hit frequencies + music-theory dominant/borrowed/slash pulls) and `Show 50 More Songs` pagination.
- **Songwriter Workbench & Split-Bar Harmonic Rhythm**:
  - **Variable Harmonic Rhythm (`2b` / `4b` / `8b`)**: Clickable beat-length pill on every progression card and popover dynamically resizes the Piano Roll grid, playback scheduler, MIDI timing, and WAV render.
  - **Quick Chord/Roman Input & Key Modulation Portal**: Type freeform chord symbols or Roman numerals (e.g. `I V/7 vi IV iv`), explore 5 guided key modulations (`+1`, `+2`, Relative Major/Minor Pivot, Clockwise `+7`, Counter-Clockwise `+5`) with pivot/prep chords, and **Copy Section** with optional `+1` octave chorus lift + live Arrangement Timeline playhead tracking.
  - **14 Instant Progression Recipes** (`✦ Recipes` modal), **Hitmaker Coach** 1-click upgrades (`Borrowed iv`, `Bass Walkdown`, `V7/vi Pull`, `Absent-Tonic Rotation`, `Lush 7ths & add9`), and 6 contrasting **Suggest Section** variations per section.
  - **Saved Projects Library**: Save local song snapshots in `localStorage` or export/import `.orbital.json` project backups alongside Global Semitone Transposition (`♭ -1` / `♯ +1`) and **40-step Undo/Redo** (`Ctrl+Z` / `Ctrl+Y`).
  - **Multi-Position CAGED Guitar, Virtual Capo & Left-Handed Mode**: Cycle 3 neck positions per chord (`‹` / `›`), apply **Virtual Capo** transposition directly onto live guitar diagrams, flip **Left-Handed ↺**, and tap **Playable Scale & Pentatonic Hook Notes**.
  - **8th-Note Piano Roll, Live Mic Hum-to-Roll & Hook DNA**: Variable-beat Piano Roll grid, zero-feedback **🎤 Hum Pitch** live microphone pitch detection (records into the roll when `● Rec` is ON), `+3rd Harmony` vocal layer, `Syncopate`, `Echo 1→3`, `Snap Key`, **Hook DNA** scoring, and 8 hit-proven topline generators.
  - **Music-Synced Lyrics & Prosody**: Bar/chord alignment buttons per line, syllable-to-melody note fit badges, live rhyme scheme detection, click-to-insert Perfect & Slant **Rhyme Co-Writer** suggestions, `[+ Chords]` stamping, and **✦ Syllables → Melody** generator.
  - **Serverless Shareable Song URLs & Studio Exports**: `🔗 Share` encodes state into `#s=<base64url>` links, alongside Standard `.mid` (Format 1 MIDI with optional 3rd harmony), `.wav` (OfflineAudioContext 16-bit PCM render), and chord-aligned Songwriter Lead Sheet export.

## Keyboard & Touch Shortcuts

- `/` or `Ctrl+K`: Jump to Song Search
- `Space`: Play / Stop active loop
- `Ctrl+Z` / `Ctrl+Y` (or `Ctrl+Shift+Z`): Undo / Redo edit
- `Backspace`: Undo / remove last chord
- `Shift+Click`, Right-Click, or `420ms` Touch Long-Press on wheel: Audition chord without appending
- `Esc`: Close open modal or popover (never clears chords)
- `A W S E D F T G Y H U J K O L P ; '`: Play live 2-octave lead melody keyboard (records onto roll when `● Rec` is ON)

## Verification

Run the automated test suite:

```sh
python tests/verify_app.py
```
