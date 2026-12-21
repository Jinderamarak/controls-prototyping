import { readLength, toUnit, UNITS, type Unit } from '../scene/units.ts'
import type { PropertyLink } from './linkCalls.ts'

export interface WrittenLength {
  /** Source text for the code. */
  text: string
  /** What the text says, which is rounded. */
  mm: number
}

/**
 * Writes a length the way the property is written now: with its unit, quotes and spaces. A property
 * that is not written yet gets the fallback unit.
 */
export function writeLength(
  mm: number,
  current: PropertyLink | undefined,
  fallbackUnit: Unit,
): WrittenLength {
  const before = readLength(current?.value)
  const unit = before?.unit ?? fallbackUnit
  const amount = toUnit(mm, unit)
  if (current && before) {
    const mmBefore = before.amount * UNITS[unit].size
    // A value finer than the rounding must not change unless it really became another one.
    if (amount === toUnit(mmBefore, unit)) return { text: current.text, mm: mmBefore }
  }
  return { text: writeAmount(amount, unit, current), mm: amount * UNITS[unit].size }
}

/** Writes an exact amount, keeping quotes and spaces of the current value. */
export function writeAmount(amount: number, unit: Unit, current?: PropertyLink): string {
  // Without an exponent, which a length cannot have.
  const digits = amount.toFixed(6).replace(/\.?0+$/, '')
  if (typeof current?.value === 'number' && unit === 'mm') return digits
  const quote = current?.text.startsWith("'") ? "'" : '"'
  const [, before = '', middle = '', after = ''] =
    typeof current?.value === 'string'
      ? (/^(\s*)[^\s\da-z]*[\d.]+(\s*)[a-z]+(\s*)$/.exec(current.value) ?? [])
      : []
  return `${quote}${before}${digits}${middle}${unit}${after}${quote}`
}
