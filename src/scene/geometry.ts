import type { Part } from './types.ts'

export interface Box {
  left: number
  top: number
  width: number
  height: number
}

/** Which part of a text is left of its `x`. */
const BEFORE = { left: 0, center: 0.5, right: 1 }

/**
 * The space a part takes; for a display its active area, without the bezel, and for a text its
 * capitals.
 */
export function boxOf(part: Part): Box {
  if (part.kind === 'display') {
    return { left: part.x, top: part.y, width: part.width, height: part.height }
  }
  if (part.kind === 'text') {
    const { x, y, width, height, align } = part
    return { left: x - width * BEFORE[align], top: y - height / 2, width, height }
  }
  const { shape } = part
  if (shape.type === 'point') return { left: part.x, top: part.y, width: 0, height: 0 }
  const width = shape.type === 'round' ? shape.size : shape.width
  const height = shape.type === 'round' ? shape.size : shape.height
  return { left: part.x - width / 2, top: part.y - height / 2, width, height }
}
