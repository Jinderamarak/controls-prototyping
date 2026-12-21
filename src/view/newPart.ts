import { PANEL_PRESETS } from '../scene/presets.ts'
import type { Part, Scene } from '../scene/types.ts'
import { parseLength, type Unit } from '../scene/units.ts'
import { writeLength } from '../source/writeLength.ts'
import { snapToGrid } from './snap.ts'

export type PartKind = Part['kind']

const DISPLAY_PRESET = 'oled-0.96'
const PROPERTIES: Record<
  Exclude<PartKind, 'display'>,
  (write: (mm: number) => string) => string
> = {
  button: (write) => `size: ${write(8)}`,
  encoder: (write) => `size: ${write(15)}`,
  text: (write) => `text: "Text", height: ${write(3)}`,
  note: (write) => `text: "Note", shape: "rect", width: ${write(20)}, height: ${write(10)}`,
}
/** How far a new part is put from another one that is already in the same place. */
const STEP = 5

/** Source text of the properties for a new part, near the middle of the enclosure. */
export function newPartProperties(scene: Scene, kind: PartKind, unit: Unit, grid: number): string {
  const { enclosure, parts } = scene
  let x = enclosure.width / 2
  let y = enclosure.height / 2
  if (kind === 'display') {
    const { diagonal, resolution } = PANEL_PRESETS[DISPLAY_PRESET]
    const scale = parseLength(diagonal)! / Math.hypot(...resolution)
    x -= (resolution[0] * scale) / 2
    y -= (resolution[1] * scale) / 2
  }
  x = snapToGrid(x, grid)
  y = snapToGrid(y, grid)
  const isTaken = () => parts.some((part) => Math.hypot(part.x - x, part.y - y) < STEP / 2)
  for (let tries = 0; tries < 20 && isTaken(); tries++) {
    x += STEP
    y += STEP
  }

  const write = (mm: number) => writeLength(mm, undefined, unit).text
  const position = `x: ${write(x)}, y: ${write(y)}`
  return kind === 'display'
    ? `${position}, preset: "${DISPLAY_PRESET}"`
    : `${position}, ${PROPERTIES[kind](write)}`
}
