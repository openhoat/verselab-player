import { load as parseYaml } from 'js-yaml'

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isNumber(value: unknown): value is number {
  return typeof value === 'number'
}

export function isString(value: unknown): value is string {
  return typeof value === 'string'
}

export function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean'
}

export function isArray(value: unknown): value is unknown[] {
  return Array.isArray(value)
}

export function parseYamlAsRecord(content: string): Record<string, unknown> {
  const raw = parseYaml(content)
  if (!isRecord(raw)) {
    throw new Error(`Expected YAML mapping, got ${typeof raw}`)
  }
  return raw
}

export function getRecordField<T>(
  obj: Record<string, unknown>,
  key: string,
  guard: (v: unknown) => v is T
): T | undefined {
  const val = obj[key]
  return guard(val) ? val : undefined
}
