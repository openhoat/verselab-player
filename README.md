# verselab-player

Real-time MIDI sequencer for the **Roland Verselab MV-1**. Write patterns in YAML, play them live with hot-reload, control tracks interactively, and export to the MV-1's internal storage.

```
+--------------------------------------------------+------------------------+
|  > MV-1 -- Esc to stop                           |  # Holding On          |
+--------------------------------------------------+------------------------+
|  * ch1  drums    [&] #1  16st                    |  120 BPM *             |
|  |....|>...|....|....|                           |  bar 3:2 / 8           |
|  | =  |#   | +  |    |                           |  ========--------      |
|  ------------------------------------            |                        |
|  * ch2  bass     [e] #1  32st                    |  ######------ drums    |
|  |X...|....|X...|....|                           |  ###---------- bass    |
|  |=   |    |=   |    |                           |  ####--------- chords  |
+--------------------------------------------------+                        |
+--------------------------------------------------+------------------------+
```

> `*` = active track, `>` = playhead, `X` = note hit, `=`/`+`/`#` = velocity levels

---

## Features

- **YAML patterns** — drum grids, note lists, multi-section arrangements, all in readable text files
- **Hot-reload** — edit any YAML file while playing; changes take effect on the next loop, no interruption
- **Precise timing** — playback runs in a dedicated worker thread with sub-millisecond scheduling
- **MIDI clock** — send Start/Clock to lock the MV-1's sequencer to your tempo, or wait for its START signal
- **Live controls** — mute and solo tracks on the fly, seek by bar or jump between sections with arrow keys
- **Terminal UI** — per-track step grid, velocity graph, VU meters, BPM pulse, adaptive layout
- **Song mode** — plays the full arrangement once (no loop); single sequences still loop
- **Capture** — record patterns directly from the MV-1 into YAML track files
- **SMF export** — export sequences as `.mid` files to the MV-1's USB storage for direct import

---

## Requirements

- Node.js 20+
- A [Roland Verselab MV-1](https://www.roland.com/global/products/mv-1/) (or any MIDI device)
- A MIDI interface recognised by your OS (USB class-compliant or via ALSA/CoreMIDI)

---

## Installation

```bash
git clone https://github.com/openhoat/verselab-player.git
cd verselab-player
npm install
npm run build
```

Link the CLI commands globally:

```bash
npm link
```

---

## Quick Start

```bash
# Play a song (plays arrangement once, no loop)
verselab-play my-song/

# Play a single sequence (loops automatically)
verselab-play my-song/ --seq 2

# Play and send MIDI clock to lock the MV-1's sequencer
verselab-play my-song/ --clock

# Wait for the MV-1's PLAY button before starting
verselab-play my-song/ --wait --clock

# Play a named section
verselab-play my-song/ --section verse
```

---

## Song Structure

A song is a directory containing a `song.yml` file, section definitions, and sequence files.

```
my-song/
├── song.yml                 # metadata and arrangement
├── sections/
│   ├── 1-intro.yml          # section: which sequences to play, how many repeats
│   ├── 2-verse.yml
│   └── 3-chorus.yml
└── sequences/
    ├── 1/                   # sequence 1 — one file per track
    │   ├── 1-drums.yml
    │   ├── 2-bass.yml
    │   └── 3-chords.yml
    └── 2/
        └── ...
```

### `song.yml`

```yaml
meta:
  title: Holding On
  bpm: 120

arrangement:
  - 1-intro
  - 2-verse
  - 2-verse
  - 3-chorus
```

### Section file

```yaml
# sections/2-verse.yml
repeat: 4
tracks:
  1: sequences/2
  2: sequences/2
  3: sequences/1   # reuse sequence 1 for track 3
```

### Drum track (pattern syntax)

```yaml
# sequences/1/1-drums.yml
channel: 10
clip: 1

kick:   x---x---x---x---
snare:  ----x-------x---
hihat:  x-x-x-x-x-x-x-x
```

Pattern characters:

| Char | Meaning              |
|------|----------------------|
| `x`  | Hit (velocity 100)   |
| `X`  | Accent (velocity 127)|
| `o`  | Ghost note (vel 40)  |
| `g`  | Ghost note (vel 40, alias) |
| `-`  | Rest                 |
| `\|` | Visual bar separator (ignored) |

### Melodic track (note list)

```yaml
# sequences/1/2-bass.yml
channel: 2
clip: 1
steps: 32

notes:
  - { step: 1,  note: C2,  vel: 100, dur: 4 }
  - { step: 5,  note: Eb2, vel: 90,  dur: 2 }
  - { step: 9,  note: G2,  vel: 95,  dur: 4, sta: 2 }
  - { step: 17, note: C2,  vel: 100, dur: 8 }
```

The `sta` field is a **Start Time Adjustment** (0–5 clocks within a step), which matches the MV-1's internal timing resolution at 24 PPQN.

### Melodic track (grid notation)

The `grid` format provides a clear pattern notation for melodic tracks including chords and bass lines.

```yaml
# sequences/1/6-piano.yml
sound: Echo Piano+Pad [E-041]
category: Ac.Piano
steps: 64

grid:
  - note: G#m7
    vel: 60
    pattern: "|====|====|====|====|....|....|....|....|....|....|....|....|....|....|....|....|"
  - note: B7M
    vel: 60
    pattern: "|....|....|....|....|====|====|====|====|....|....|....|....|....|....|....|....|"
  - note: C#m9
    vel: 60
    pattern: "|....|....|....|....|....|....|....|....|====|====|====|====|====|====|====|====|"
```

- `note`: note name (e.g., `C4`, `G#3`) or chord alias name (from `chords.yml`, e.g., `Am9`, `Fmaj7`)
- `vel`: velocity — single integer applies to all notes, or array of integers applies per-note (must match note/chord size)
- `sta` (optional): Start Time Adjustment for all notes (0–5 clocks)
- `pattern`: step pattern where each `=` is note-on for 1 step, `.` is silence, `|` is a visual separator

Each consecutive sequence of `=` creates a sustained note with `duration` equal to the number of `=` characters.

```yaml
# sequences/1/5-bass.yml
sound: Finger Bass [J-141]
category: E.Bass
steps: 64

grid:
  - note: Ab1
    vel: 40
    pattern: "|==..|....|....|....|....|....|....|....|....|....|....|....|....|....|....|....|"
  - note: B1
    vel: 40
    pattern: "|....|....|....|....|==..|....|....|....|....|....|....|....|....|....|..=.|....|"
```

- `note`: note name (e.g., `C4`, `G#3`) or chord alias name (from `chords.yml`, e.g., `Am9`, `Fmaj7`)
- `vel`: velocity — single integer applies to all notes, or array of integers applies per-note (must match note/chord size)
- `sta` (optional): Start Time Adjustment for all notes (0–5 clocks)
- `pattern`: step pattern where each `=` is note-on for 1 step, `.` is silence, `|` is a visual separator

Each consecutive sequence of `=` creates a sustained note with `duration` equal to the number of `=` characters.

```yaml
# sequences/1/5-bass.yml
sound: Finger Bass [J-141]
category: E.Bass
steps: 64

grid:
  - note: Ab1
    vel: 50
    pattern: "|====|....|....|....|....|....|....|....|....|....|....|....|....|....|....|....|"
  - note: B1
    vel: 40
    pattern: "|....|....|....|....|====|....|....|....|....|....|....|....|....|....|..==|....|"
```

---

## Pattern Translation Reference

When writing drum tracks, the following notation mapping applies between standard drum notation and Verselab track fields:

| Notation | Track field |
|----------|-------------|
| BD | kick / bass_drum |
| SD | snare |
| RS | rimshot / rim |
| CH | closed_hihat / hihat / hh |
| OH | open_hihat / open_hh |
| CY | crash / ride |
| HT | high_tom |
| MT | mid_tom |
| LT | low_tom |
| CPS | clap |
| CB | **avoid** (not supported) |

### Pattern Variations

- **Multi-measure patterns**: repeat the row for each measure
- **Break sections**: use sparser patterns for fills and transitions
- **Dynamic variation**: adjust velocity for accents (use `X` or higher velocity values)
- **Step count consistency**: every row must have exactly `steps` whitespace-separated tokens — mismatched lengths cause silent mis-alignment

---

## Chord Construction

### Common Chord Types

| Type | Formula | Notes |
|------|---------|-------|
| Major | Root, Major 3rd, Perfect 5th | `[C, E, G]` |
| Minor | Root, Minor 3rd, Perfect 5th | `[C, Eb, G]` |
| Major 7th | Root, Major 3rd, Perfect 5th, Major 7th | `[C, E, G, B]` |
| Minor 7th | Root, Minor 3rd, Perfect 5th, Minor 7th | `[C, Eb, G, Bb]` |
| Dominant 7th | Root, Major 3rd, Perfect 5th, Minor 7th | `[C, E, G, Bb]` |
| Augmented (+) | Root, Major 3rd, Augmented 5th | `[C, E, G#]` |
| Diminished (°) | Root, Minor 3rd, Diminished 5th | `[C, Eb, Gb]` |
| Half-diminished (ø) | Root, Minor 3rd, Diminished 5th, Minor 7th | `[C, Eb, Gb, Bb]` |

### Special Notation

| Symbol | Meaning | Example |
|--------|---------|---------|
| `B7+` | Dominant 7th with augmented 5th | `[B, D#, G#, A]` |
| `7(♯9)` | Dominant 7th with raised 9th (Hendrix chord) | |
| `△7` | Major 7th | `Cmaj7`, `F△7` |
| `m7`, `-7` | Minor 7th | `Am7`, `D-7` |
| `ø7` | Half-diminished 7th | `Bø7` |

### Voicing Guidelines

- **Piano / Keys**: full voicings with extensions where appropriate
- **Bass**: root notes, occasionally 5th or 7th for movement
- **Pad**: open voicings, spread notes across the range for a wider sound
- **Avoid crossing voices**: keep each instrument in its comfortable register

---

## Style Guidelines

### Bossa Nova

- **Tempo**: 100–140 BPM (bossa-lento: 70–90 BPM)
- **Bass**: syncopated, off-beat accents
- **Piano**: shell voicings, Brazilian rhythm comping
- **Drums**: hi-hat patterns with syncopated rimshots
- **Chords**: major/minor 7ths, extended tertial harmonies

### Funk

- **Tempo**: 100–120 BPM
- **Bass**: strong slap patterns, emphasis on 1 and syncopation
- **Piano/Keys**: chord stabs, rhythmic comping
- **Drums**: kick/snare patterns with ghost notes
- **Chords**: dominant 7ths, 9ths, 13th voicings

### Jazz

- **Tempo**: variable (swing feel)
- **Bass**: walking bass lines
- **Piano**: block chords, comping with extensions
- **Drums**: swing feel, ride cymbal patterns
- **Chords**: major 7ths, minor 7ths, altered dominants

### Rock / Pop

- **Tempo**: 100–140 BPM
- **Bass**: simple patterns, emphasis on root notes
- **Piano/Keys**: simple voicings, supporting chords
- **Drums**: basic rock/pop beat patterns
- **Chords**: major/minor triads, simple 7th chords

---

## Resources

### Pattern Library
Location: `etc/resources/patterns/`

Drum pattern collections for multiple styles including bossa nova, funk, jazz, rock, reggae, and more.

### Chord Theory Reference
Location: `etc/resources/chord-theory.md`

Comprehensive guide covering triads, tetrads, extended chords, voice leading, and harmonic analysis.

### Song Creation Workflow

When creating a new song from scratch, follow this process:

1. **Parse the request** — identify style, tempo, instruments, chord progression, structure
2. **Set up the file structure** — create `song.yml`, section files, and sequence directories
3. **Load resources** — consult style-specific patterns, chord theory, and existing songs as references
4. **Generate content** — write drums first, then bass, then melodic instruments, then chord definitions
5. **Validate consistency** — check track numbering across sequences, chord progression coherence, rhythm patterns
6. **Quality check** — BPM matches style, instrument allocation is logical, notation is correct

---

## Commands

All commands are available under `bin/` directory and can be linked globally with `npm link`.

---

### `verselab-play` — Live playback

**Script:** `bin/verselab-play` → `src/player.ts`

**Purpose:** Play song arrangements or individual sequences with real-time hot-reload and interactive controls.

**Usage:**

```bash
verselab-play <song-dir> [options]
```

**Options:**

| Option                | Description                                                                    |
|-----------------------|--------------------------------------------------------------------------------|
| `-s, --seq <n>`       | Play a single sequence (loops automatically)                                  |
| `-S, --section <n>`   | Play a single section by number or name                                       |
| `-t, --track <spec>`  | Only activate one track (channel, name, or prefix)                             |
| `-w, --wait`          | Wait for MV-1 START signal before playing; STOP pauses and re-arms             |
| `--clock`             | Send MIDI Start + Clock to sync MV-1 sequencer to tempo                        |
| `--clock-port <name>` | Send MIDI clock to additional port (repeatable, e.g. `--clock-port rc-505`)      |
| `--preroll [n]`       | Clock preroll before playback (default: 2 bars)                                |
| `-p, --port <name>`   | MIDI output port name pattern (default: mv-1, fallback: first port)             |
| `--no-watch`          | Disable file watching / hot-reload                                            |
| `-h, --help`          | Show help message                                                              |

**Features:**

- **Hot-reload:** Edit YAML files while playing; changes apply on next loop
- **Terminal UI:** Real-time visualization of step grids, velocity, VU meters, and playback position
- **Live Controls:** Mute/solo tracks via keyboard, seek by bar, jump between sections
- **MIDI Clock Sync:** Send clock to lock MV-1 sequencer, or wait for MV-1 START signal
- **Song Mode:** Play full arrangement once (no loop), or loop single sequences

**Live Controls during playback:**

```
Arrow Keys:
  Left/Right  Seek backward/forward by bar
  Up/Down     Jump to previous/next section
  Escape      Stop playback

Keyboard Shortcuts:
  1-8         Mute/unmute tracks (customizable via keybindings)
```

**Examples:**

```bash
# Play full song (arrangement once, no loop)
verselab-play my-song/

# Play single sequence 2 with loop
verselab-play my-song/ --seq 2

# Play with MIDI clock sync
verselab-play my-song/ --clock

# Wait for MV-1 START before playing (slave mode)
verselab-play my-song/ --wait --clock

# Play only track 5 (solo)
verselab-play my-song/ --track 5
```

---

### `verselab-scan` — Capture from MV-1

**Script:** `bin/verselab-scan` → `src/scan.ts`

**Purpose:** Capture MIDI recordings from MV-1 and convert them to YAML track files. Creates one `.yml` file per active MIDI channel detected.

**🎉 MULTI-TRACK SUPPORT:** This command **already captures multiple channels simultaneously**! Each active MIDI channel is detected and exported to its own YAML file.

**Usage:**

```bash
verselab-scan <song-dir> <sequence> [options]
```

**Options:**

| Option              | Description                                                              |
|---------------------|--------------------------------------------------------------------------|
| `--bars <n>`        | Number of bars to record (default: 4)                                  |
| `--bpm <n>`         | Override BPM (auto-detected from MIDI Clock if omitted)                 |
| `--overwrite`       | Overwrite existing track files (default: skip them)                      |
| `-v, --verbose`     | Log all incoming MIDI messages for debugging                             |

**How it works:**

1. **Setup:** MV-1 sends MIDI Start signal to begin recording
2. **Capture:** Verselab listening for all MIDI channel activity
3. **Sync:** Uses MIDI Clock timing for precise step alignment
4. **Export:** Automatically generates YAML files for each channel

**Multi-track capture process:**

```bash
# This single command captures ALL active channels
verselab-scan my-song/ 1 --bars 8 --bpm 120

# Result automatic file creation:
my-song/sequences/1/
├── 1.yml         (channel 1 - automatically captured)
├── 2.yml         (channel 2 - automatically captured)  
├── 3.yml         (channel 3 - automatically captured)
├── 10.yml        (channel 10 - drums - if active)
└── song.yml      (generated with metadata)
```

**Examples:**

```bash
# Standard 4-bar capture
verselab-scan my-song/ 1 --bars 4

# Longer recording with tempo
verselab-scan my-song/ 2 --bars 16 --bpm 140

# Capture with verbose debugging
verselab-scan my-song/ 1 --verbose

# Overwrite existing files
verselab-scan my-song/ 1 --overwrite
```

---

### `verselab-record` — Play track for MV-1 recording

**Script:** `bin/verselab-record` → `src/record.ts`

**Purpose:** Play a single track from Verselab to MV-1 for recording. This is the inverse of `verselab-scan` - Verselab sends MIDI, MV-1 records.

**Usage:**

```bash
verselab-record <song-dir> <sequence> <track>
```

**Arguments:**

| Argument  | Description                                                                 |
|-----------|-----------------------------------------------------------------------------|
| `song-dir` | Path to song directory                                                     |
| `sequence` | Sequence number (e.g., `1`)                                                |
| `track`    | Track identifier: channel number, name, or prefix (e.g., `5`, `bass`, `2-bass`) |

**How it differs from `verselab-scan`:**

| Feature        | `verselab-record`                           | `verselab-scan`                        |
|----------------|--------------------------------------------|-----------------------------------------|
| Direction      | Verselab → MV-1                            | MV-1 → Verselab                           |
| Purpose        | Playback guide for recording               | Capture existing performance             |
| Output         | None (MIDI only)                            | YAML files                              |
| Multi-track    | Single track only                          | Multiple tracks automatically           |
| Timing Source  | Verselab internal clock                    | MV-1 MIDI Clock                         |

**Workflow:**

1. **Prepare:** Select recording mode on MV-1
2. **Trigger:** Press Record on MV-1 or Enter on keyboard
3. **Playback:** Verselab plays the specified track once
4. **Record:** MV-1 records the incoming MIDI to its clip memory

**Examples:**

```bash
# Play track 5 for recording
verselab-record my-song/ 1 5

# Play track by name
verselab-record my-song/ 1 bass

# Play track with specific channel number
verselab-record my-song/ 1 2-bass
```

---

### `verselab-export` — Export to SMF (MIDI files)

**Script:** `bin/verselab-export` → `src/cli/export.ts`

**Purpose:** Export sequences as standard MIDI files (SMF Type 0, 24 PPQN) for import into MV-1 or other DAWs.

**Usage:**

```bash
verselab-export <song-dir> <sequence> [--output <dir>]
```

**Options:**

| Option            | Description                                                        |
|-------------------|--------------------------------------------------------------------|
| `--output <dir>`  | Custom output directory (if omitted, auto-detects MV-1 storage)    |

**Output format:**

- **File format:** Standard MIDI File (SMF) Type 0
- **Timing resolution:** 24 PPQN (Pulses Per Quarter Note)
- **Filename pattern:** `{song}_{seq}_ch{channel}_{trackname}.mid`

**Auto-detection of MV-1:**

The command automatically searches for MV-1 USB storage in:
- Linux: `/run/media/<user>/`, `/media/<user>/`
- macOS: `/Volumes/`
- Target: `ROLAND/MV/MIDI/` subdirectory

**Technical details:**

- Converts Verselab step timing to MIDI tick timing (6 clocks = 1 step)
- Preserves tempo information via MIDI Tempo Meta Events
- Includes Program Change messages for clip selection
- Maintains note durations and velocities exactly

**Examples:**

```bash
# Export to MV-1 storage (auto-detected)
verselab-export my-song/ 1

# Export to custom directory
verselab-export my-song/ 2 --output ~/Desktop/midi-files/

# Export for DAW import
verselab-export my-song/ 1 --output ~/Music/DAW-project/
```

---

### `verselab-init` — Initialize schema validation

**Script:** `bin/verselab-init` → `src/cli/init.ts`

**Purpose:** Set up YAML Language Server schema files for editor autocompletion and validation of song files.

**Usage:**

```bash
verselab-init
```

**What it does:**

1. **Schemas copy:** Places JSON schema files in your songs directory
2. **Schema injection:** Adds schema reference comments to existing YAML files
3. **Editor integration:** Enables autocompletion and validation in supported editors

**Supported editors:**

- VS Code (with YAML extension)
- Neovim (with yamlls)
- Other YAML Language Server compatible editors

**Changes made to files:**

**New schema directory:**
```
~/.verselab-songs/
└── .schemas/
    ├── song.schema.yml
    ├── section.schema.yml
    ├── track.schema.yml
    └── chords.schema.yml
```

**Schema comments added:**
```yaml
# song.yml
# yaml-language-server: $schema=./.schemas/song.schema.yml
meta:
  title: My Song
...
```

**Schema validation includes:**

- **Structure:** Required fields, field types, array formats
- **Ranges:** Note values (0-127), velocity (0-127), channel (1-16)
- **Patterns:** Drum pattern syntax validation
- **References:** Section/sequence references must exist

**Examples:**

```bash
# First-time setup
verselab-init

# Re-run after updating schemas
verselab-init
```

---

### `verselab-probe` — MIDI probe and testing

**Script:** `bin/verselab-probe` → `src/cli/midi-probe.ts`

**Purpose:** List available MIDI input ports and test drum pad input detection in real-time.

**Usage:**

```bash
verselab-probe [port-index]
```

**How it works:**

1. **Port discovery:** Lists all available MIDI input ports
2. **Auto-selection:** Automatically selects MV-1 if detected
3. **Live monitoring:** Displays note events from selected port in real-time
4. **Note detection:** Shows channel, note name, and velocity

**Output format:**

```
Available MIDI input ports:
  [0] Midi Through:Midi Through Port-0 14:0
  [1] MV-1:MV-1 MIDI 1 20:0

Listening on [1] MV-1:MV-1 MIDI 1 — play drum pads (Ctrl+C to quit)

{"ch":10,"note":36,"vel":100}   C2
{"ch":10,"note":38,"vel":90}    D2
{"ch":10,"note":40,"vel":110}   E2
```

**Use cases:**

- **Troubleshooting:** Verify MIDI port connectivity
- **Setup verification:** Confirm proper MV-1 detection
- **Testing:** Check drum pad sensitivity and note assignment
- **Debug:** Monitor raw MIDI input data

**Examples:**

```bash
# Auto-detect MV-1
verselab-probe

# Specify port manually
verselab-probe 1

# Test drum pads interactively
verselab-probe
# (Play pads to see real-time note detection)
```

---

### Linter and validation

**Script:** `npm run lint:verselab` → `src/cli/lint.ts`

**Purpose:** Comprehensive validation of song structure, YAML syntax, pattern correctness, and note ranges.

**Usage:**

```bash
npm run lint:verselab <song-dir> [--style]
```

**Validations performed:**

- **Song structure:** Required fields, file hierarchy
- **YAML syntax:** Proper formatting, no syntax errors
- **Pattern correctness:** Valid drum pattern characters, note ranges
- **Note validation:** MIDI note values within 0-127 range
- **Channel validation:** Channels 1-16, drum channel 10
- **Reference integrity:** Section/sequence references exist
- **Consistency:** BPM within valid range, step counts matching

**Style suggestions (with `--style`):**

- Naming conventions
- File organization
- YAML formatting best practices

**Examples:**

```bash
# Lint single song
npm run lint:verselab my-song/

# Lint all songs
npm run lint:verselab songs/

# Include style suggestions
npm run lint:verselab my-song/ --style

# Fix issues automatically (if supported)
npm run lint:verselab my-song/ --fix
```

---

### Sound catalog management

**Script:** `npm run sounds` → `src/cli/sounds.ts`

**Purpose:** Browse, search, validate, and normalize MV-1 instrument sound references in songs.

**Usage:**

```bash
npm run sounds <command> [options]
```

**Commands:**

| Command              | Description                                                      |
|----------------------|------------------------------------------------------------------|
| `search <term>`      | Search for sounds by name or description                         |
| `list`               | List all available sounds with filtering options                 |
| `validate <song-dir>`| Validate sound names against MV-1 catalog                         |
| `fix <song-dir>`     | Auto-normalize sound field names to match MV-1 catalog          |

**Filtering options:**

```bash
npm run sounds list --section <section> --category <category>
```

**Sound sections:** Drum Kit, Tone, Clip, FX

**Validation checks:**

- Sound name exists in MV-1 catalog
- Category matches sound type
- Format follows MV-1 naming conventions

**Examples:**

```bash
# Search for piano sounds
npm run sounds search piano

# List all drum kits
npm run sounds list --section DrumKit

# Validate song sounds
npm run sounds validate my-song/

# Fix sound names automatically
npm run sounds fix my-song/ --write
```

---

## Live Controls

During playback, use single keystrokes for muting/soloing and arrow keys for navigation.

### Seek and navigation

| Key       | Action                         |
|-----------|--------------------------------|
| `Left`    | Seek backward by one bar       |
| `Right`   | Seek forward by one bar        |
| `Up`      | Jump to previous section       |
| `Down`    | Jump to next section           |
| `Esc`     | Stop playback                  |

---

## Quality Assurance

### Automated Validation

- `npm run validate` — full pipeline: build + tests + Biome QA
- `npm run qa` — Biome lint and format check
- `npm run qa:fix` — auto-fix lint and format issues
- `npm run qa:verselab` — YAML song structure validation

### Musical Validation

- **Style check**: does it sound like the intended genre?
- **Chord check**: do the harmonies work theoretically?
- **Rhythm check**: are patterns implemented correctly?

### Technical Validation

- **File structure**: are all required files present?
- **YAML syntax**: are files properly formatted?
- **Schema compliance**: do files match expected formats?
- **Reference integrity**: do section/sequence references exist?

### Common Pitfalls

- **Unsupported instruments**: avoid cowbell (CB), certain toms not covered by the mapping
- **Incorrect step count**: every row must have exactly `steps` whitespace-separated tokens
- **Missing accent handling**: `X` notes need higher velocity values than `x`
- **Chord extension confusion**: `B7+` (dominant 7th with augmented 5th) is not the same as `Bmaj7`
- **Wrong interval calculation**: minor 3rd = 3 semitones, not 1.5 tones
- **Inconsistent track numbering**: track numbers must be consistent across all sequences in a song
- **Missing required files**: `song.yml`, section files, and sequence files must all be present
- **Inappropriate voicing range**: keep each instrument in its comfortable register

---

## Prompt Interpretation Guide

When requesting song creation, the following patterns help communicate intent:

| Prompt | Interpretation |
|--------|---------------|
| *"Create a bossa-lento with Em9, A13, D7M, B7+"* | Style: bossa nova (slow), 4-measure progression, each chord 1 measure |
| *"Make a funk piece at 110 BPM"* | Style: funk, tempo 110 BPM, typical funk arrangement |
| *"Create a jazz progression with ii-V-I"* | Style: jazz, chords ii7-V7-IM7, multiple sections |
| *"Write a rock song in C major"* | Style: rock, key of C major, simple triads with optional 7ths |

---

## Environment Variables

| Variable               | Description                                    | Default              |
|------------------------|------------------------------------------------|----------------------|
| `VERSELAB_SONGS_HOME`  | Base directory for song path resolution        | Current directory    |
| `VERSELAB_MOUNT`       | MV-1 USB storage mount point                   | Auto-detect          |
| `VERSELAB_KEYBOARD`    | Keyboard layout: `azerty` or `qwerty`          | `azerty`             |
| `VERSELAB_KEYBINDINGS` | Path to a custom keybindings JSON file         | —                    |
| `VERSELAB_DIAG`        | Set to `1` to print timing diagnostics         | —                    |

The MV-1 mount is auto-detected by scanning `/run/media/<user>`, `/media/<user>` (Linux) and `/Volumes` (macOS) for a `ROLAND/MV/MIDI/` sub-directory.

---

## Development

```bash
npm run dev            # run directly with tsx (no build step)
npm test               # unit + e2e tests
npm run build          # compile to dist/
npm run validate       # build + test + lint all songs
```
---

## License

MIT © [Olivier Penhoat](http://headwood.net/)
