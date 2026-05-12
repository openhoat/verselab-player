# Roland Verselab MV-1 — Song Creation Reference

## YAML File Format Schemas

### song.yml

```yaml
meta:
  title: "My Song"       # Required — string
  artist: "Artist Name"  # Optional
  bpm: 120               # Required — 40-300
tracks:                  # Optional — track mute control
  drums: true            # true = play, false = mute
  bass: true             # Keys match track filenames (e.g. drums, bass, keys, pad)
arrangement:             # Required — ordered list of section references
  - 1-intro              # References sections/1-intro.yml (filename without .yml)
  - verse
  - chorus
```

### Section file (`sections/{num}-{name}.yml`)

```yaml
name: "Intro"        # Optional display name
sequence: 1          # Required — number → sequences/1/ directory, or string path
section: 1           # Optional — MV-1 section (1-16), derived from filename prefix if absent
repeat: 4            # Optional — repeat count (default: 1)
```

Section number is derived from filename prefix (e.g. `1-intro.yml` → section 1).

### Chord definitions (`sequences/{num}/chords.yml` or `aliases.yml`)

```yaml
Cmaj: [C3, E3, G3]    # Note name format
Fmaj: [F3, A3, C4]
G7:   [G3, B3, D4, F4]
```

Chord values accept note names (`C3`, `Eb3`, `G#4`) or MIDI numbers (`60`, `63`, `67`).

**Inheritance chain** (chords merge via `Object.assign`):
1. `sequences/{N}/chords.yml` (most specific)
2. `sequences/chords.yml`
3. `{song-dir}/chords.yml` (least specific)

### Track file — 3 formats

#### Format A: Drum track (pattern strings)

```yaml
track: 4                        # Optional — derived from filename prefix (e.g. 4-drums.yml → track 4)
clip: 1                         # Optional — MV-1 clip number (1-16), sent as Program Change
sound: "Fat808BS1 Long [A-010]" # Optional — sound/preset name
category: "Drum Kit"            # Optional — sound category
steps: 16                       # Optional — loop length (default: auto-detected)
velocity_maps:                  # Optional — character → velocity mapping
  kick:
    X: 100
    x: 60
  default:
    X: 100
    x: 60
kick: "X---|X---|X---|X---"    # x/X = hit, ./- = rest, | and space = visual separators
snare: "--X-|--X-|--X-|--X-"
hihat: "X-X-|X-X-|X-X-|X-X-"
```

Valid pattern characters: `x`, `X`, `g`, `o`, `.`, `-`, `|`, space. Velocity mapping priority: per-instrument > default map > global velocity map > built-in GRID_VEL.

Built-in velocity offsets (when no velocity_maps defined):
- `X` = 0 (use instrument default velocity), `x` = 0, `.` = -50, `g` = -20, `o` = -40

Default velocities per instrument: kick=100, snare=90, rimshot=80, clap=90, hihat=70, open_hihat=65, toms=85, crash=90, ride=75.

Known drum instrument names: kick, bass_drum, snare, rimshot, rim, hihat, hi_hat, closed_hihat, hh, open_hihat, open_hh, crash, ride, low_tom, mid_tom, high_tom, clap.

#### Format B: Melodic track (notes array)

```yaml
track: 5                   # Optional — derived from filename prefix
clip: 1                    # Optional — MV-1 clip number
sound: "FingeredBs [B-011]" # Optional
category: "E.Bass"          # Optional
steps: 16                  # Optional — loop length override
transpose: 0               # Optional — semitone offset (-127 to 127)
notes:
  - { step: 1,  note: C3, vel: 100, dur: 1 }
  - { step: 3,  note: G3, vel: 90,  dur: 2, sta: 1 }
  - { step: 5,  chord: Cmaj, vel: 80, dur: 1 }
  - { step: 9,  note: 60,   vel: 100 }
```

Note fields:
- `step` (required): 1-indexed step position (1-128)
- `note` (required if no `chord`): Note name (`C2`, `G#3`, `Bb4`) or MIDI number (0-127)
- `chord` (required if no `note`): Chord alias name from chords.yml
- `vel` (required): Velocity 1-127
- `dur` (optional): Duration in steps (default: 1, min: 0.1)
- `sta` (optional): Start Time Adjustment in clocks (0-5, default: 1). At 24 PPQN, 6 clocks per step.

#### Format C: Melodic track (grid/roll)

```yaml
track: 6
sound: "E.Piano1 [A-004]"
category: "E.Piano"
steps: 16
transpose: 0
custom:                              # Optional — char → velocity(+sta) mapping
  "=": 80
  ".": { vel: 0, sta: 0 }
grid:                                # Player uses `grid`; linter also accepts `roll`
  - { note: C3, vel: 100, pattern: "=...|....|....|...." }
  - { note: G3, vel: 90,  pattern: "....|....|=.=.|...." }
  - { note: Cmaj, vel: [80, 90, 100], pattern: "=...|....|....|...." }
```

- `note`: Note name or chord alias from chords.yml
- `vel`: Single integer (applied to all notes in a chord) or array (one per note)
- `pattern`: `=` = note-on, `.` = rest, `|` and spaces = visual separators
- `sta` (optional): Start Time Adjustment for all notes in that row

`custom` mapping formats:
- Integer: `"=80"` = velocity 80, sta 0
- String: `80(2)` = velocity 80, sta 2
- Object: `{ vel: 80, sta: 2 }`

### Legacy single-file sequence format (`sequence.schema.yml`)

Not preferred — the multi-file format (separate files per track in `sequences/{n}/`) is the standard.

## Chord Theory

### Note name format

```
{A-G}{#b?}{-?octave}
```

Examples: `C3`, `G#3`, `Bb4`, `Eb2`. The MIDI note number for octave `n` is `(n + 1) * 12 + semitone`.

### Chord construction

Chords are defined as arrays of note names (or MIDI numbers). Typical voicings:

| Chord | Notes | Example |
|-------|-------|---------|
| Maj7 | R, 3, 5, 7 | Cmaj7 = [C3, E3, G3, B3] |
| Min7 | R, b3, 5, b7 | Cm7 = [C3, Eb3, G3, Bb3] |
| Dom7 | R, 3, 5, b7 | C7 = [C3, E3, G3, Bb3] |
| Dim7 | R, b3, b5, bb7 | Cdim7 = [C3, Eb3, Gb3, A3] |
| Aug | R, 3, #5 | Caug = [C3, E3, G#3] |
| Sus4 | R, 4, 5 | Csus4 = [C3, F3, G3] |

### Voicing guidelines per instrument range

| Instrument | Recommended range | Notes |
|------------|-----------------|-------|
| Bass | E1–E3 (MIDI 28–52) | Root and 5th, avoid close voicings below C2 |
| Piano/Keys | C3–C6 (MIDI 48–84) | 3-4 note voicings, spread across range |
| Pad | C3–C5 (MIDI 48–72) | Sustained chords, wide voicings |
| Lead | C4–C6 (MIDI 60–84) | Single notes, upper structure |

## Style Guidelines & Drum Patterns

### Rock

Tempo: 100-140 BPM. Kick on 1 & 3, snare on 2 & 4, hihat 8th notes.

```yaml
kick:  "X---|----|X---|----"
snare: "----|X---|----|X---"
hihat: "X-X-|X-X-|X-X-|X-X-"
```

### Bossa Nova

Tempo: 120-140 BPM. Syncopated bass drum, rimshot on 2&, open hihat accents.

```yaml
kick:  "X---|----|----|-X--"
snare: "----|----|-X--|----"  # or rimshot on 2&
rim:   "----|X---|----|X---"
hihat: "X-X-|X-X-|X-X-|X-X-"
```

### Hip-Hop / Trap

Tempo: 70-100 BPM. Heavy kick & snare, hihat rolls, 808-style bass.

```yaml
kick:  "X---|----|X---|----"
snare: "----|-X--|----|-X--"
hihat: "X-X-|X---|X-X-|X-X-"
```

### EDM / House

Tempo: 120-130 BPM. Four-on-the-floor kick, clap/snare on 2 & 4, offbeat hihat.

```yaml
kick:  "X---|----|X---|----"
clap:  "----|X---|----|X---"
hihat: "X-X-|X-X-|X-X-|X-X-"
oh:    "----|----|-X--|----"  # open hihat on 4&
```

### Funk

Tempo: 90-120 BPM. Syncopated kick, snare ghost notes, hihat 16ths.

```yaml
kick:  "X---|-X--|X-X-|----"
snare: "----|-X--|----|-X--"
hihat: "XXXX|XXXX|XXXX|XXXX"
```

### Jazz

Tempo: 120-200 BPM. Ride cymbal pattern, snare comping, hihat 2&4.

```yaml
ride:  "X-X-|X-X-|X-X-|X-X-"   # swing feel implied
snare: "----|-X--|----|-X--"   # on 2 & 4
hihat: "----|-X--|----|-X--"   # light pedal on 2 & 4
```

## Sound Catalog Reference

### Sound file structure

The sound catalog (`docs/mv1-sounds.csv`) contains 4879 entries in format:

```
section,bank,no,name,category
```

**Sections:**
- `Tone` — melodic instruments (piano, bass, synth, etc.), banks A-O
- `DrumKit` — drum kit presets (e.g. Standard Kit, Electronic, Jazz), banks A-C
- `DrumInst` — individual drum instruments (e.g. kick, snare, hihat), banks A-C

**Format code:** `{bank}-{no}` — e.g. `A-010`, `B-050`, `C-001`

**Canonical format:** `Name [B-NO]` — e.g. `FingeredBs [B-011]`

### Common sound categories

- `E.Bass`, `E.Piano`, `Organ`, `Strings`, `Pad`, `Lead`, `Drums`
- `Bass`, `Guitar`, `Brass`, `Reed`, `Synth`, `Vocal`, `FX`
- `Drum Kit` (for DrumKit section), `Perc`

### Resolving sounds in code

`src/sound-catalog.ts` provides:

- `resolveSound(sound, sectionHint?)` — parse any format (canonical, prefix, parenthetical, plain)
- `findByCode(code, section?)` — e.g. `findByCode('B-011')`
- `searchByName(pattern)` — case-insensitive partial match
- `searchByCategory(category)` — exact category match
- `findByCanonical(canonical)` — exact canonical format match

Bank codes A-C overlap between Tone and DrumKit/DrumInst sections. Use `sectionHint` for disambiguation — drum tracks should hint `DrumKit`, melodic tracks should hint `Tone`.

## MIDI Implementation Notes

- MV-1 uses 24 PPQN (pulses per quarter note)
- At this resolution, each step at 16 steps/bar has 6 clocks
- `sta` (Start Time Adjustment) values 0-5 correspond to these 6 clock positions
- Program Change: clip number `N` sends PC `N-1` (clip 1 = PC 0)
- Track numbers correspond to MIDI channels (1-16, 1-indexed)
- For the complete MIDI implementation, see `docs/mv1-midi-implementation.md` (ingested in local-rag)
