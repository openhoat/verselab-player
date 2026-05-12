# MV-1 Sound Catalog Reference

## Source file

`docs/mv1-sounds.csv` — 4879 entries, sourced from `MV-1_SoundList_multi01_W.pdf`.

This CSV is a source file consumed by `src/sound-catalog.ts` at runtime. It is NOT converted to Markdown because it is code data, not documentation.

## CSV format

```
section,bank,no,name,category
```

Example rows:

```
Tone,A,1,Sat.808+SynthBD1,Drums
DrumKit,A,1,Standard Kit,Drum Kit
DrumInst,A,1,Kick 1,Perc
```

## Sections

| Section | Description | Banks |
|---------|-------------|-------|
| `Tone` | Melodic instruments — pianos, basses, synths, strings, pads, leads, FX | A-O |
| `DrumKit` | Complete drum kits — Standard, Electronic, Jazz, etc. | A-C |
| `DrumInst` | Individual drum/percussion instruments — kicks, snares, hihats, toms | A-C |

## Format codes

`{bank}-{no}` → e.g. `A-010`, `B-050`, `C-001`

**Canonical format:** `Name [B-NO]` → e.g. `FingeredBs [B-011]`, `E.Piano1 [A-004]`

## Common categories (found in the catalog)

Drums, E.Bass, E.Piano, Organ, Strings, Pad, Lead, Brass, Reed, Synth, Guitar, Bass, Vocal, FX, Drum Kit, Perc, Ethnic, World, GM2

## How to find a sound

Use the `src/sound-catalog.ts` API:

- `resolveSound("FingeredBs [B-011]")` — parse canonical format
- `resolveSound("B-011 FingeredBs")` — parse prefix format
- `resolveSound("FingeredBs (B,11)")` — parse parenthetical format
- `resolveSound("FingeredBs")` — resolve plain name (may be ambiguous)
- `searchByName("Kick")` — find all sounds containing "Kick"
- `searchByCategory("E.Bass")` — find all basses

## Ambiguity

Banks A, B, C exist in **multiple sections** (Tone AND DrumKit AND DrumInst). A code like `A-001` could refer to `Tone/A/1 "Sat.808+SynthBD1"` or `DrumKit/A/1 "Standard Kit"`. Always provide a section hint:
- Drum tracks → `DrumKit`
- Melodic tracks → `Tone`
