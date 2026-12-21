import type { Box } from '../scene/geometry.ts'

export interface SnapOptions {
  /** Distance between grid lines in millimetres; 0 for no grid. */
  grid: number
  /** How near another part's edge or centre must be; 0 for no alignment. */
  tolerance: number
}

/** Where to draw the lines that show what a part is aligned with. */
export interface Guides {
  x?: number
  y?: number
}

interface MoveInput {
  box: Box
  /** What the code calls the position: the centre or the top-left corner. */
  anchor: { x: number; y: number }
  delta: { x: number; y: number }
  others: readonly Box[]
  enclosure: { width: number; height: number }
}

/** Adjusts a movement to align with other parts, or else to the grid. */
export function snapMove(input: MoveInput, options: SnapOptions) {
  const { box, anchor, delta, others, enclosure } = input
  const x = snapAxis(
    { start: box.left, size: box.width, anchor: anchor.x, delta: delta.x },
    others.map(({ left, width }) => ({ start: left, size: width })),
    enclosure.width,
    options,
  )
  const y = snapAxis(
    { start: box.top, size: box.height, anchor: anchor.y, delta: delta.y },
    others.map(({ top, height }) => ({ start: top, size: height })),
    enclosure.height,
    options,
  )
  const guides: Guides = { x: x.guide, y: y.guide }
  return { delta: { x: x.delta, y: y.delta }, guides }
}

interface Span {
  start: number
  size: number
}

function snapAxis(
  moving: Span & { anchor: number; delta: number },
  others: readonly Span[],
  enclosureSize: number,
  { grid, tolerance }: SnapOptions,
): { delta: number; guide?: number } {
  const { start, size, anchor, delta } = moving

  let best: { delta: number; guide: number } | undefined
  if (tolerance > 0) {
    // Like with like: the centres (also of the enclosure), the starts and the ends. The centres come
    // first, because they win when several are equally near.
    for (const part of [0.5, 0, 1]) {
      const lines = others.map((other) => other.start + other.size * part)
      if (part === 0.5) lines.push(enclosureSize / 2)
      for (const guide of lines) {
        const aligned = guide - (start + size * part)
        const distance = Math.abs(aligned - delta)
        if (distance <= tolerance && (!best || distance < Math.abs(best.delta - delta))) {
          best = { delta: aligned, guide }
        }
      }
    }
  }
  if (best) return best

  // A part that is off the grid stays there until it is really moved along this axis.
  if (grid > 0 && Math.abs(delta) < grid / 2) return { delta: 0 }
  return { delta: snapToGrid(anchor + delta, grid) - anchor }
}

export function snapToGrid(value: number, grid: number): number {
  return grid > 0 ? Math.round(value / grid) * grid : value
}
