import type { Part } from './types.ts'

export interface Box {
  left: number
  top: number
  width: number
  height: number
}

/** The space a part takes; for a display its active area, without the bezel. */
export function boxOf(part: Part): Box {
  if (part.kind === 'display') {
    return { left: part.x, top: part.y, width: part.width, height: part.height }
  }
  const { shape } = part
  const width = shape.type === 'round' ? shape.size : shape.width
  const height = shape.type === 'round' ? shape.size : shape.height
  return { left: part.x - width / 2, top: part.y - height / 2, width, height }
}
