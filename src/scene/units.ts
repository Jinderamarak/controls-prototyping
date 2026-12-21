const MM_PER_UNIT = { mm: 1, cm: 10, in: 25.4, mil: 0.0254 }

const LENGTH = /^\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*(mm|cm|in|mil)\s*$/

/** Converts a length as written in a project file to millimetres; null when it is not a length. */
export function parseLength(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string') return null

  const match = LENGTH.exec(value)
  if (!match) return null
  const mm = Number(match[1]) * MM_PER_UNIT[match[2] as keyof typeof MM_PER_UNIT]
  return Number.isFinite(mm) ? mm : null
}
