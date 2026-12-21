/** `decimals` is what the view rounds to: a tenth of a millimetre or finer. */
export const UNITS = {
  mm: { size: 1, decimals: 1 },
  cm: { size: 10, decimals: 2 },
  in: { size: 25.4, decimals: 3 },
  mil: { size: 0.0254, decimals: 0 },
}

export type Unit = keyof typeof UNITS

export const UNIT_NAMES = Object.keys(UNITS) as Unit[]

const LENGTH = /^\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*(mm|cm|in|mil)\s*$/

/** Splits a length as written in a project file; null when it is not a length. */
export function readLength(value: unknown): { amount: number; unit: Unit } | null {
  if (typeof value === 'number')
    return Number.isFinite(value) ? { amount: value, unit: 'mm' } : null
  const match = typeof value === 'string' ? LENGTH.exec(value) : null
  const amount = Number(match?.[1])
  return match && Number.isFinite(amount) ? { amount, unit: match[2] as Unit } : null
}

/** Converts a length as written in a project file to millimetres; null when it is not a length. */
export function parseLength(value: unknown): number | null {
  const length = readLength(value)
  return length && length.amount * UNITS[length.unit].size
}

/** Converts to another unit, rounded like everything that the view writes. */
export function toUnit(mm: number, unit: Unit): number {
  const { size, decimals } = UNITS[unit]
  // `|| 0` turns -0 into 0.
  return Number((mm / size).toFixed(decimals)) || 0
}
