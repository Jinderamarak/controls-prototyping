import { parseLength } from '../scene/units.ts'

/** A length written directly in the code. */
export interface LengthLiteral {
  /** Range in the code, in UTF-16 units. */
  from: number
  to: number
  /** As written, including quotes. */
  text: string
  mm: number
}

export interface TextEdit {
  from: number
  to: number
  insert: string
}

/** What a drag rounds to: about a tenth of a millimetre or finer in each unit. */
const UNITS = {
  mm: { size: 1, decimals: 1 },
  cm: { size: 10, decimals: 2 },
  in: { size: 25.4, decimals: 3 },
  mil: { size: 0.0254, decimals: 0 },
}

/** Everything around the number is kept: quotes, spaces and the unit. */
const QUOTED = /^(["']\s*)[+-]?[\d.]+(\s*(mm|cm|in|mil)\s*["'])$/

/** Moves a length by a distance, keeping the way it is written. */
export function moveLength(literal: LengthLiteral, deltaMm: number): LengthLiteral {
  const [, before = '', after = '', unitName = 'mm'] = QUOTED.exec(literal.text) ?? []
  const unit = UNITS[unitName as keyof typeof UNITS]
  // `|| 0` turns -0 into 0.
  const round = (mm: number) => Number((mm / unit.size).toFixed(unit.decimals)) || 0

  const moved = round(literal.mm + deltaMm)
  // A value finer than the rounding must not change unless the part really moved.
  if (moved === round(literal.mm)) return literal
  return { ...literal, text: `${before}${moved}${after}`, mm: moved * unit.size }
}

/** Reads the source text of a string or number; null when it cannot be rewritten in place. */
export function readLengthLiteral(
  text: string,
  value: unknown,
  from: number,
): LengthLiteral | null {
  const mm = parseLength(value)
  // Fails for a string with escapes, which says something else than its source text.
  if (mm === null || (typeof value === 'string' && !QUOTED.test(text))) return null
  return { from, to: from + text.length, text, mm }
}
