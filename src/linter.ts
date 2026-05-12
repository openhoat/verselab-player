import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, extname, join, relative } from 'node:path'
import { load as parseYaml } from 'js-yaml'
import { GM_DRUM_NOTES, isValidNoteValue } from './core/midi-notes.js'
import {
  getRecordField,
  isArray,
  isBoolean,
  isNumber,
  isRecord,
  isString,
  parseYamlAsRecord,
} from './core/yaml-types.js'
import { resolveSound, type Section } from './sound-catalog.js'

// ─── Types ──────────────────────────────────────────────────────────────────

export type Severity = 'error' | 'warning' | 'style'

export interface LintIssue {
  file: string
  line?: number
  severity: Severity
  message: string
}

// YAML document types
interface YamlDoc {
  meta?: {
    title?: string
    bpm?: number
  }
  sections?: Record<string, unknown>
  tracks?: Record<string, unknown>
  custom?: Record<string, unknown>
  [key: string]: unknown
}

interface ChordDefinition {
  [key: string]: unknown
}

const GM_DRUMS = new Set(Object.keys(GM_DRUM_NOTES))

// Meta fields to skip when identifying drum instrument patterns.
// Modern format uses 'track', legacy uses 'channel'. Both include sound/category/steps.
const ALL_META = new Set([
  'track',
  'channel',
  'sound',
  'category',
  'steps',
  'transpose',
  'notes',
  'roll',
  'clip',
  'sta',
  'velocity_maps',
  'custom',
])

// ─── Helpers ─────────────────────────────────────────────────────────────────

const issue = (file: string, severity: Severity, message: string, line?: number): LintIssue => {
  return { file, severity, message, line }
}

const rel = (file: string): string => {
  return relative(process.cwd(), file)
}

const isDir = (path: string): boolean => {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

const isYaml = (name: string): boolean => {
  return name.endsWith('.yml') || name.endsWith('.yaml')
}

const isChordFile = (name: string): boolean => {
  return name === 'chords.yml' || name === 'aliases.yml'
}

const inferSectionHint = (file: string): Section | undefined => {
  const name = file.toLowerCase()
  if (name.includes('drums') || name.includes('drum')) return 'DrumKit'
  return 'Tone'
}

// ─── Lint song.yml ───────────────────────────────────────────────────────────

export const lintSong = (songDir: string): LintIssue[] => {
  const issues: LintIssue[] = []
  const songFile = join(songDir, 'song.yml')
  const songFileRel = rel(songFile)

  if (!existsSync(songFile)) {
    issues.push(issue(songFileRel, 'error', 'song.yml not found'))
    return issues
  }

  let doc: YamlDoc | null = null
  try {
    const raw = parseYamlAsRecord(readFileSync(songFile, 'utf-8'))
    doc = raw as unknown as YamlDoc
  } catch (e: unknown) {
    const errorMessage = e instanceof Error ? e.message : String(e)
    issues.push(issue(songFileRel, 'error', `YAML parse error: ${errorMessage}`))
    return issues
  }

  if (!doc) {
    issues.push(issue(songFileRel, 'error', 'song.yml is empty or invalid'))
    return issues
  }

  const songDoc = doc

  // Meta
  if (!songDoc.meta) {
    issues.push(issue(songFileRel, 'error', 'missing "meta" section'))
  } else {
    if (!songDoc.meta.title || songDoc.meta.title.trim() === '') {
      issues.push(issue(songFileRel, 'error', 'meta.title is missing or empty'))
    }
    if (songDoc.meta.bpm === undefined) {
      issues.push(issue(songFileRel, 'error', 'meta.bpm is missing'))
    } else if (
      typeof songDoc.meta.bpm !== 'number' ||
      songDoc.meta.bpm < 40 ||
      songDoc.meta.bpm > 300
    ) {
      issues.push(issue(songFileRel, 'error', `meta.bpm must be 40-300, got ${songDoc.meta.bpm}`))
    }
  }

  // Sections: prefer sections/ directory, fall back to inline
  const sectionsDir = join(songDir, 'sections')
  const seqDir = join(songDir, 'sequences')
  let sectionKeys: string[] = []
  const sectionIndex = new Map<string, string>() // ref → canonical key
  const sectionNumbers = new Map<number, string>() // section number → key (for uniqueness)
  const sectionNames = new Map<string, string>() // name (after dash) → key (for uniqueness)

  if (isDir(sectionsDir)) {
    // Validate section files
    const sectionFiles = readdirSync(sectionsDir)
      .filter(f => isYaml(f))
      .sort()
    for (const f of sectionFiles) {
      const key = basename(f, extname(f))
      sectionKeys.push(key)
      sectionIndex.set(key, key)
      const dashIdx = key.indexOf('-')
      if (dashIdx > 0) {
        const num = key.slice(0, dashIdx)
        const name = key.slice(dashIdx + 1)
        sectionIndex.set(num, key)
        sectionIndex.set(name, key)
        // Check number uniqueness
        const existingKey = sectionNumbers.get(parseInt(num, 10))
        if (existingKey) {
          issues.push(
            issue(
              rel(join(sectionsDir, f)),
              'error',
              `duplicate section number ${num} (also in ${existingKey})`
            )
          )
        }
        sectionNumbers.set(parseInt(num, 10), key)
        // Check name uniqueness
        const existingName = sectionNames.get(name)
        if (existingName) {
          issues.push(
            issue(
              rel(join(sectionsDir, f)),
              'error',
              `duplicate section name "${name}" (also in ${existingName})`
            )
          )
        }
        sectionNames.set(name, key)
      }
      const filePath = join(sectionsDir, f)
      issues.push(...lintSectionFile(filePath))
    }
  } else if (isRecord(songDoc.sections)) {
    // Legacy: inline sections in song.yml
    sectionKeys = Object.keys(songDoc.sections)
    if (sectionKeys.length === 0) {
      issues.push(issue(songFileRel, 'warning', 'sections is empty'))
    }

    for (const [key, val] of Object.entries(songDoc.sections)) {
      const secPath = `${songFileRel} → sections.${key}`
      const sec = isRecord(val) ? val : {}
      if (!sec.sequence) {
        issues.push(issue(secPath, 'error', `section "${key}" missing "sequence" field`))
      } else {
        const seqPath = join(seqDir, String(sec.sequence))
        if (!existsSync(seqPath)) {
          issues.push(issue(secPath, 'error', `sequence "${seqPath}" not found`))
        }
      }
    }
  } else {
    issues.push(issue(songFileRel, 'error', 'no sections/ directory and no inline sections'))
  }

  // Arrangement
  if (
    !songDoc.arrangement ||
    !Array.isArray(songDoc.arrangement) ||
    songDoc.arrangement.length === 0
  ) {
    issues.push(issue(songFileRel, 'error', 'arrangement must be a non-empty array'))
  } else {
    for (const ref of songDoc.arrangement) {
      const refStr = String(ref)
      // Resolve by full key, number, or name (after dash)
      const found = isDir(sectionsDir)
        ? sectionIndex.has(refStr)
        : refStr in (songDoc.sections ?? {})
      if (!found) {
        issues.push(
          issue(songFileRel, 'error', `arrangement references undefined section "${ref}"`)
        )
      }
    }
  }

  // Tracks
  if (isRecord(songDoc.tracks)) {
    for (const [name, enabled] of Object.entries(songDoc.tracks)) {
      if (!isBoolean(enabled)) {
        issues.push(
          issue(songFileRel, 'warning', `tracks.${name} should be boolean, got ${typeof enabled}`)
        )
      }
    }
  }

  return issues
}

// ─── Lint a section file ───────────────────────────────────────────────────

const lintSectionFile = (filePath: string): LintIssue[] => {
  const issues: LintIssue[] = []
  const fileRel = rel(filePath)

  let doc: unknown
  try {
    doc = parseYaml(readFileSync(filePath, 'utf-8'))
  } catch (e: unknown) {
    const errorMessage = e instanceof Error ? e.message : String(e)
    issues.push(issue(fileRel, 'error', `YAML parse error: ${errorMessage}`))
    return issues
  }

  if (!isRecord(doc)) {
    issues.push(issue(fileRel, 'error', 'section file must be a YAML mapping'))
    return issues
  }

  const sectionDoc = doc

  // Sequence
  if (sectionDoc.sequence === undefined) {
    issues.push(issue(fileRel, 'error', 'missing "sequence" field'))
  } else if (typeof sectionDoc.sequence !== 'number' && typeof sectionDoc.sequence !== 'string') {
    issues.push(
      issue(
        fileRel,
        'error',
        `sequence must be a number or string, got ${typeof sectionDoc.sequence}`
      )
    )
  }

  // Section number
  if (sectionDoc.section !== undefined) {
    if (
      typeof sectionDoc.section !== 'number' ||
      sectionDoc.section < 1 ||
      sectionDoc.section > 16
    ) {
      issues.push(issue(fileRel, 'error', `section must be 1-16, got ${sectionDoc.section}`))
    }
  }

  // Repeat
  if (sectionDoc.repeat !== undefined) {
    if (typeof sectionDoc.repeat !== 'number' || sectionDoc.repeat < 1) {
      issues.push(issue(fileRel, 'error', `repeat must be ≥ 1, got ${sectionDoc.repeat}`))
    }
  }

  // Name
  if (sectionDoc.name !== undefined && typeof sectionDoc.name !== 'string') {
    issues.push(issue(fileRel, 'error', `name must be a string, got ${typeof sectionDoc.name}`))
  }

  return issues
}

// ─── Lint a sequence directory ────────────────────────────────────────────────

export const lintSequence = (seqDir: string): LintIssue[] => {
  const issues: LintIssue[] = []
  const seqDirRel = rel(seqDir)

  if (!isDir(seqDir)) {
    issues.push(issue(seqDirRel, 'error', 'sequence directory not found'))
    return issues
  }

  const files = readdirSync(seqDir).filter(f => isYaml(f) && !isChordFile(f))
  if (files.length === 0) {
    issues.push(issue(seqDirRel, 'warning', 'sequence directory has no track files'))
    return issues
  }

  // Load chords — walk up from seqDir, merge (deeper overrides shallower).
  // Parent-level files are loaded silently; lintSongDir lints them once at song level.
  const chords: Record<string, ChordDefinition> = {}
  let localChordsFile = ''
  let localChords: Record<string, ChordDefinition> = {}

  // Inherit from parent directories (up to 2 levels: sequences/N/ → sequences/ → song/)
  {
    let current = dirname(seqDir)
    for (let i = 0; i < 2; i++) {
      for (const name of ['chords.yml', 'aliases.yml']) {
        const p = join(current, name)
        if (existsSync(p)) {
          try {
            const raw = parseYaml(readFileSync(p, 'utf-8'))
            if (isRecord(raw))
              Object.assign(chords, raw as unknown as Record<string, ChordDefinition>)
          } catch {}
          break
        }
      }
      const parent = dirname(current)
      if (parent === current) break
      current = parent
    }
  }

  // Sequence-level chords (override parent, linted here, orphan-checked)
  const chordsPath = join(seqDir, 'chords.yml')
  const aliasesPath = join(seqDir, 'aliases.yml')
  if (existsSync(chordsPath)) {
    localChordsFile = chordsPath
    try {
      const raw = parseYaml(readFileSync(chordsPath, 'utf-8'))
      localChords = isRecord(raw) ? (raw as unknown as Record<string, ChordDefinition>) : {}
      issues.push(...lintChords(chordsPath, localChords))
      Object.assign(chords, localChords)
    } catch (e: unknown) {
      const errorMessage = e instanceof Error ? e.message : String(e)
      issues.push(issue(rel(chordsPath), 'error', `YAML parse error: ${errorMessage}`))
    }
  } else if (existsSync(aliasesPath)) {
    localChordsFile = aliasesPath
    try {
      const raw = parseYaml(readFileSync(aliasesPath, 'utf-8'))
      localChords = isRecord(raw) ? (raw as unknown as Record<string, ChordDefinition>) : {}
      issues.push(...lintChords(aliasesPath, localChords))
      Object.assign(chords, localChords)
    } catch (e: unknown) {
      const errorMessage = e instanceof Error ? e.message : String(e)
      issues.push(issue(rel(aliasesPath), 'error', `YAML parse error: ${errorMessage}`))
    }
  }

  // Collect all chord references from track files
  const referencedChords = new Set<string>()

  // Lint each track file
  for (const f of files) {
    const filePath = join(seqDir, f)
    const trackIssues = lintTrack(filePath, chords, referencedChords)
    issues.push(...trackIssues)
  }

  // Orphan check only for sequence-level chords (parent chords may be used in other sequences)
  for (const chordName of Object.keys(localChords)) {
    if (!referencedChords.has(chordName)) {
      issues.push(
        issue(
          rel(localChordsFile),
          'style',
          `chord "${chordName}" is defined but never referenced in any track`
        )
      )
    }
  }

  return issues
}

// ─── Lint chords.yml / aliases.yml ───────────────────────────────────────────

const lintChords = (filePath: string, chords: Record<string, unknown>): LintIssue[] => {
  const issues: LintIssue[] = []
  const fileRel = rel(filePath)

  for (const [name, notes] of Object.entries(chords)) {
    if (!Array.isArray(notes)) {
      issues.push(issue(fileRel, 'error', `chord "${name}" must be an array, got ${typeof notes}`))
      continue
    }
    if (notes.length === 0) {
      issues.push(issue(fileRel, 'warning', `chord "${name}" is empty`))
      continue
    }
    for (const note of notes) {
      if (!isValidNoteValue(note)) {
        issues.push(issue(fileRel, 'error', `chord "${name}" has invalid note "${note}"`))
      }
    }
  }

  return issues
}

// ─── Lint a single track file ────────────────────────────────────────────────

export const lintTrack = (
  filePath: string,
  chords?: Record<string, ChordDefinition>,
  referencedChords?: Set<string>
): LintIssue[] => {
  const issues: LintIssue[] = []
  const fileRel = rel(filePath)
  let doc: unknown
  try {
    doc = parseYaml(readFileSync(filePath, 'utf-8'))
  } catch (e: unknown) {
    const errorMessage = e instanceof Error ? e.message : String(e)
    issues.push(issue(fileRel, 'error', `YAML parse error: ${errorMessage}`))
    return issues
  }

  if (!isRecord(doc)) {
    issues.push(issue(fileRel, 'error', 'track file must be a YAML mapping'))
    return issues
  }

  const trackDoc = doc

  const isDrumTrack = !Array.isArray(trackDoc.notes) && !Array.isArray(trackDoc.roll)
  const fileName = basename(filePath, extname(filePath))
  const filePrefix = fileName.match(/^(\d+)-/)

  // Track number
  if (trackDoc.track === undefined) {
    if (filePrefix) {
      // Derive track from filename prefix (e.g. "4-drums" → track 4)
      const prefixNum = parseInt(filePrefix[1], 10)
      if (prefixNum < 1 || prefixNum > 16) {
        issues.push(
          issue(fileRel, 'error', `filename prefix track number must be 1-16, got ${prefixNum}`)
        )
      }
    } else {
      issues.push(
        issue(
          fileRel,
          'warning',
          'missing "track" field (add it or use filename prefix like "4-drums.yml")'
        )
      )
    }
  } else if (typeof trackDoc.track !== 'number' || trackDoc.track < 1 || trackDoc.track > 16) {
    issues.push(issue(fileRel, 'error', `track must be 1-16, got ${trackDoc.track}`))
  }

  // Clip number
  if (trackDoc.clip !== undefined) {
    if (typeof trackDoc.clip !== 'number' || trackDoc.clip < 1 || trackDoc.clip > 16) {
      issues.push(issue(fileRel, 'error', `clip must be 1-16, got ${trackDoc.clip}`))
    }
  }

  // Steps
  if (trackDoc.steps !== undefined) {
    if (typeof trackDoc.steps !== 'number' || trackDoc.steps < 1 || trackDoc.steps > 128) {
      issues.push(issue(fileRel, 'error', `steps must be 1-128, got ${trackDoc.steps}`))
    }
  }

  // Sound / category (style check)
  if (trackDoc.sound !== undefined) {
    const result = resolveSound(String(trackDoc.sound), inferSectionHint(filePath))
    if ('entry' in result) {
      if (result.format !== 'canonical') {
        issues.push(
          issue(fileRel, 'style', `sound "${trackDoc.sound}" should be "${result.entry.canonical}"`)
        )
      }
      if (trackDoc.category && trackDoc.category !== result.entry.category) {
        issues.push(
          issue(
            fileRel,
            'style',
            `category "${trackDoc.category}" should be "${result.entry.category}" (matching sound)`
          )
        )
      }
    } else if (result.format === 'ambiguous') {
      issues.push(
        issue(
          fileRel,
          'warning',
          `sound "${trackDoc.sound}" is ambiguous — ${result.entries.length} matches in catalog`
        )
      )
    } else {
      issues.push(issue(fileRel, 'warning', `sound "${trackDoc.sound}" not found in MV-1 catalog`))
    }
  }

  // Transpose
  if (trackDoc.transpose !== undefined) {
    if (
      typeof trackDoc.transpose !== 'number' ||
      trackDoc.transpose < -127 ||
      trackDoc.transpose > 127
    ) {
      issues.push(
        issue(fileRel, 'error', `transpose must be -127 to 127, got ${trackDoc.transpose}`)
      )
    }
  }

  if (isDrumTrack) {
    issues.push(...lintDrumTrack(trackDoc, filePath, fileRel))
  } else {
    issues.push(...lintMelodicTrack(trackDoc, filePath, fileRel, chords, referencedChords))
  }

  return issues
}

// ─── Lint drum track content ─────────────────────────────────────────────────

const lintDrumTrack = (
  doc: Record<string, unknown>,
  _filePath: string,
  fileRel: string
): LintIssue[] => {
  const issues: LintIssue[] = []

  const patternEntries = Object.entries(doc).filter(([k]) => !ALL_META.has(k))

  if (patternEntries.length === 0) {
    issues.push(issue(fileRel, 'warning', 'drum track has no instrument patterns'))
    return issues
  }

  let patternLen: number | null = null

  for (const [instrument, pattern] of patternEntries) {
    if (typeof pattern !== 'string') {
      issues.push(
        issue(
          fileRel,
          'error',
          `instrument "${instrument}" pattern must be a string, got ${typeof pattern}`
        )
      )
      continue
    }

    // Check instrument name
    if (!GM_DRUMS.has(instrument)) {
      issues.push(
        issue(
          fileRel,
          'warning',
          `unknown drum instrument "${instrument}" (known: ${[...GM_DRUMS].sort().join(', ')})`
        )
      )
    }

    // Check pattern characters
    const stripped = pattern.replace(/[\s|]/g, '')
    if (stripped.length === 0) {
      issues.push(issue(fileRel, 'warning', `instrument "${instrument}" has empty pattern`))
      continue
    }
    if (stripped.length > 128) {
      issues.push(
        issue(
          fileRel,
          'error',
          `instrument "${instrument}" pattern has ${stripped.length} steps (max 128)`
        )
      )
    }

    // Check for invalid characters
    const invalidChars = stripped.split('').filter(c => !'xXgo.-'.includes(c))
    if (invalidChars.length > 0) {
      const unique = [...new Set(invalidChars)]
      issues.push(
        issue(
          fileRel,
          'error',
          `instrument "${instrument}" pattern has invalid characters: ${unique.join(', ')}`
        )
      )
    }

    // Check consistent pattern lengths
    if (patternLen === null) {
      patternLen = stripped.length
    } else if (stripped.length !== patternLen) {
      issues.push(
        issue(
          fileRel,
          'warning',
          `instrument "${instrument}" has ${stripped.length} steps, expected ${patternLen}`
        )
      )
    }

    // Style: all patterns should have the same length (use | as bar markers)
    if (!pattern.includes('|')) {
      issues.push(
        issue(fileRel, 'style', `instrument "${instrument}" pattern lacks bar markers (|)`)
      )
    }
  }

  return issues
}

// ─── Lint melodic track content ──────────────────────────────────────────────

const ROLL_NOTE_RE = /^[A-Ga-g][#b]?-?[0-9]+$/

const lintMelodicTrack = (
  doc: Record<string, unknown>,
  _filePath: string,
  fileRel: string,
  chords?: Record<string, ChordDefinition>,
  referencedChords?: Set<string>
): LintIssue[] => {
  const issues: LintIssue[] = []

  if (Array.isArray(doc.roll)) {
    return lintRollTrack(doc, fileRel, chords, referencedChords)
  }

  const notes = doc.notes

  if (!Array.isArray(notes) || notes.length === 0) {
    issues.push(
      issue(fileRel, 'error', 'melodic track must have a non-empty "notes" or "roll" array')
    )
    return issues
  }

  const seenSteps = new Map<number, number>() // step → first index (0-based)

  for (let i = 0; i < notes.length; i++) {
    const n = isRecord(notes[i]) ? notes[i] : {}
    const prefix = `notes[${i}]`

    // Step
    if (n.step === undefined) {
      issues.push(issue(fileRel, 'error', `${prefix}: missing "step" field`))
    } else if (!isNumber(n.step) || n.step < 1 || n.step > 128) {
      issues.push(issue(fileRel, 'error', `${prefix}: step must be 1-128, got ${n.step}`))
    } else {
      if (seenSteps.has(n.step)) {
        issues.push(
          issue(
            fileRel,
            'warning',
            `${prefix}: duplicate step ${n.step} (also at notes[${seenSteps.get(n.step)}])`
          )
        )
      }
      seenSteps.set(n.step, i)
    }

    // Velocity
    const vel = getRecordField(n, 'vel', isNumber) ?? getRecordField(n, 'velocity', isNumber)
    if (vel !== undefined) {
      if (vel < 1 || vel > 127) {
        issues.push(issue(fileRel, 'error', `${prefix}: velocity must be 1-127, got ${vel}`))
      }
    }

    // Duration
    const dur = getRecordField(n, 'dur', isNumber) ?? getRecordField(n, 'duration', isNumber)
    if (dur !== undefined) {
      if (dur < 0.1) {
        issues.push(issue(fileRel, 'error', `${prefix}: duration must be ≥ 0.1, got ${dur}`))
      }
    }

    // Note or chord (exactly one required)
    const noteValue = getRecordField(
      n,
      'note',
      (v): v is string | number => isString(v) || isNumber(v)
    )
    const chordValue = getRecordField(n, 'chord', isString)
    const hasNote = noteValue !== undefined
    const hasChord = chordValue !== undefined

    if (!hasNote && !hasChord) {
      issues.push(issue(fileRel, 'error', `${prefix}: must have "note" or "chord"`))
    } else if (hasNote && hasChord) {
      issues.push(issue(fileRel, 'error', `${prefix}: cannot have both "note" and "chord"`))
    } else if (hasNote) {
      if (!isValidNoteValue(noteValue)) {
        issues.push(issue(fileRel, 'error', `${prefix}: invalid note "${noteValue}"`))
      }
    } else if (hasChord) {
      if (typeof chordValue !== 'string') {
        issues.push(
          issue(fileRel, 'error', `${prefix}: chord must be a string, got ${typeof chordValue}`)
        )
      } else if (chords) {
        if (!(chordValue in chords)) {
          issues.push(issue(fileRel, 'error', `${prefix}: unknown chord "${chordValue}"`))
        }
        referencedChords?.add(chordValue)
      } else {
        issues.push(
          issue(
            fileRel,
            'warning',
            `${prefix}: chord "${chordValue}" referenced but no chords.yml found in this sequence`
          )
        )
        referencedChords?.add(chordValue)
      }
    }
  }

  return issues
}

const lintRollTrack = (
  doc: Record<string, unknown>,
  fileRel: string,
  chords?: Record<string, ChordDefinition>,
  referencedChords?: Set<string>
): LintIssue[] => {
  const issues: LintIssue[] = []
  const roll = doc.roll
  if (!isArray(roll)) {
    issues.push(issue(fileRel, 'error', 'roll must be an array'))
    return issues
  }

  if (roll.length === 0) {
    issues.push(issue(fileRel, 'error', 'roll array must be non-empty'))
    return issues
  }

  // Lint custom map
  const custom = getRecordField(doc, 'custom', isRecord)
  if (custom !== undefined) {
    for (const [key, value] of Object.entries(custom)) {
      if (key.length !== 1 || /[\s|.=]/.test(key)) {
        issues.push(
          issue(fileRel, 'error', `custom key "${key}" must be a single non-separator character`)
        )
      }
      if (isNumber(value)) {
        if (value < 0 || value > 127)
          issues.push(issue(fileRel, 'error', `custom["${key}"]: velocity must be 0-127`))
      } else if (isString(value)) {
        if (!/^\d+(\(\d+\))?$/.test(value))
          issues.push(
            issue(
              fileRel,
              'error',
              `custom["${key}"]: invalid format "${value}" (expected "80" or "80(2)")`
            )
          )
      } else if (isRecord(value)) {
        if (!isNumber(value.vel))
          issues.push(issue(fileRel, 'error', `custom["${key}"].vel must be a number`))
      } else {
        issues.push(
          issue(fileRel, 'error', `custom["${key}"]: unsupported value type ${typeof value}`)
        )
      }
    }
  }

  let patternLen: number | null = null

  for (let i = 0; i < roll.length; i++) {
    const item = roll[i]
    const prefix = `roll[${i}]`

    if (typeof item !== 'object' || Array.isArray(item) || item === null) {
      issues.push(issue(fileRel, 'error', `${prefix}: each roll item must be a mapping`))
      continue
    }
    const entries = Object.entries(item)
    if (entries.length !== 1) {
      issues.push(
        issue(
          fileRel,
          'error',
          `${prefix}: each roll item must have exactly one key, got ${entries.length}`
        )
      )
      continue
    }
    const [key, pattern] = entries[0]
    const isNote = ROLL_NOTE_RE.test(key)
    const isChord = !isNote && typeof key === 'string'
    if (isChord) {
      if (chords && !(key in chords)) {
        issues.push(issue(fileRel, 'error', `${prefix}: unknown chord "${key}"`))
      } else if (!chords) {
        issues.push(
          issue(
            fileRel,
            'warning',
            `${prefix}: chord "${key}" referenced but no chords.yml found in this sequence`
          )
        )
      }
      referencedChords?.add(key)
    } else if (!isNote) {
      issues.push(issue(fileRel, 'error', `${prefix}: invalid note name "${key}"`))
    }
    if (typeof pattern !== 'string') {
      issues.push(
        issue(fileRel, 'error', `${prefix}: pattern must be a string, got ${typeof pattern}`)
      )
      continue
    }
    const stripped = pattern.replace(/[\s|]/g, '')
    if (stripped.length === 0) {
      issues.push(issue(fileRel, 'warning', `${prefix}: pattern is empty`))
      continue
    }
    if (stripped.length > 128) {
      issues.push(
        issue(fileRel, 'error', `${prefix}: pattern has ${stripped.length} steps (max 128)`)
      )
    }
    if (patternLen === null) {
      patternLen = stripped.length
    } else if (stripped.length !== patternLen) {
      issues.push(
        issue(
          fileRel,
          'warning',
          `${prefix}: pattern has ${stripped.length} steps, expected ${patternLen}`
        )
      )
    }
  }

  return issues
}

// ─── Lint a complete song directory ───────────────────────────────────────────

export const lintSongDir = (songDir: string): LintIssue[] => {
  const issues: LintIssue[] = []

  // Lint song.yml
  issues.push(...lintSong(songDir))

  // Lint song-level chords.yml / aliases.yml if present
  for (const name of ['chords.yml', 'aliases.yml']) {
    const p = join(songDir, name)
    if (existsSync(p)) {
      try {
        const raw = parseYaml(readFileSync(p, 'utf-8'))
        const songChords = isRecord(raw) ? (raw as unknown as Record<string, ChordDefinition>) : {}
        issues.push(...lintChords(p, songChords))
      } catch (e: unknown) {
        const errorMessage = e instanceof Error ? e.message : String(e)
        issues.push(issue(rel(p), 'error', `YAML parse error: ${errorMessage}`))
      }
      break
    }
  }

  // Lint section files if sections/ directory exists
  const sectionsDir = join(songDir, 'sections')
  if (isDir(sectionsDir)) {
    for (const f of readdirSync(sectionsDir)
      .filter(f => isYaml(f))
      .sort()) {
      issues.push(...lintSectionFile(join(sectionsDir, f)))
    }
  }

  // Lint all sequences
  const seqBase = join(songDir, 'sequences')
  if (isDir(seqBase)) {
    const seqDirs = readdirSync(seqBase)
      .filter(d => isDir(join(seqBase, d)))
      .sort((a, b) => parseInt(a, 10) - parseInt(b, 10) || a.localeCompare(b))

    for (const d of seqDirs) {
      issues.push(...lintSequence(join(seqBase, d)))
    }
  } else {
    issues.push(issue(rel(songDir), 'warning', 'no sequences/ directory found'))
  }

  return issues
}
