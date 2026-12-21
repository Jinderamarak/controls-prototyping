import type { Picture } from '../runner/evaluate.ts'
import { boxOf } from '../scene/geometry.ts'
import type { Enclosure, Part } from '../scene/types.ts'
import type { Unit } from '../scene/units.ts'
import type { PropertyChanges } from '../source/edits.ts'
import { findProperty, type CallLink, type EditableCall } from '../source/linkCalls.ts'
import { writeLength } from '../source/writeLength.ts'
import { snapMove, snapToGrid, type Guides, type SnapOptions } from './snap.ts'

/** What can be selected: the enclosure or a part by its index in the scene. */
export type Item = 'enclosure' | number

export type Handle = 'right' | 'bottom' | 'corner'

/** A change that is being made in the view and not in the code yet. */
export interface Draft {
  /** The part or enclosure as it will be. */
  target: Part | Enclosure
  changes: PropertyChanges
  guides?: Guides
}

/** Smallest size that a handle can give, in millimetres. */
const MIN_SIZE = 0.5

export function getTarget({ scene }: Picture, item: Item): Part | Enclosure {
  return item === 'enclosure' ? scene.enclosure : scene.parts[item]
}

export function getLink(picture: Picture, item: Item): CallLink {
  return picture.links[getTarget(picture, item).callIndex]
}

export function canMove(link: CallLink): boolean {
  return ['x', 'y'].every((name) => !link.locked && findProperty(link, name).state === 'plain')
}

/** Why the part cannot be dragged, for the status line. */
export function lockReason(link: CallLink): string {
  return link.locked ? link.reason : 'its position is not a plain value'
}

/** The handles whose properties can all be changed. */
export function getHandles(picture: Picture, item: Item): Handle[] {
  const link = getLink(picture, item)
  if (link.locked) return []
  const isFree = (...names: string[]) =>
    names.every((name) => findProperty(link, name).state !== 'locked')

  const target = getTarget(picture, item)
  if ('kind' in target && target.kind === 'display') return isFree('diagonal') ? ['corner'] : []
  if ('kind' in target && target.kind === 'text') return isFree('height') ? ['bottom'] : []
  if ('shape' in target && target.shape.type === 'point') return []
  if ('shape' in target && target.shape.type === 'round') {
    return isFree('size') ? ['right', 'bottom'] : []
  }
  const handles: Handle[] = []
  if (isFree('width')) handles.push('right')
  if (isFree('height')) handles.push('bottom')
  if (isFree('width', 'height')) handles.push('corner')
  return handles
}

function write(link: EditableCall, name: string, mm: number, unit: Unit) {
  const found = findProperty(link, name)
  return writeLength(mm, found.state === 'plain' ? found.property : undefined, unit)
}

/** Moves a part by a distance in millimetres. */
export function movePart(
  picture: Picture,
  index: number,
  delta: { x: number; y: number },
  unit: Unit,
  snap: SnapOptions,
): Draft | null {
  const part = picture.scene.parts[index]
  const link = getLink(picture, index)
  if (link.locked) return null
  const others = picture.scene.parts.filter((other) => other !== part).map(boxOf)
  const { enclosure } = picture.scene
  const snapped = snapMove({ box: boxOf(part), anchor: part, delta, others, enclosure }, snap)
  const x = write(link, 'x', part.x + snapped.delta.x, unit)
  const y = write(link, 'y', part.y + snapped.delta.y, unit)
  return {
    target: { ...part, x: x.mm, y: y.mm },
    changes: { x: x.text, y: y.text },
    guides: snapped.guides,
  }
}

/**
 * Resizes by dragging a handle. A display keeps its top-left corner and everything else its centre
 * (a text the place it is aligned to), so that the position in the code stays as it is.
 */
export function resizeItem(
  picture: Picture,
  item: Item,
  handle: Handle,
  delta: { x: number; y: number },
  unit: Unit,
  grid: number,
): Draft | null {
  const target = getTarget(picture, item)
  const link = getLink(picture, item)
  if (link.locked) return null
  const size = (name: string, mm: number, step = grid) =>
    write(link, name, Math.max(step || MIN_SIZE, snapToGrid(mm, step)), unit)

  if ('kind' in target && target.kind === 'display') {
    const { width, height } = target
    const before = Math.hypot(width, height)
    // How far the corner went along the diagonal, because the aspect ratio is fixed.
    const moved = (delta.x * width + delta.y * height) / before
    const diagonal = size('diagonal', before + moved, 0)
    const ratio = diagonal.mm / before
    return {
      target: { ...target, width: width * ratio, height: height * ratio },
      changes: { diagonal: diagonal.text },
    }
  }

  if ('kind' in target && target.kind === 'text') {
    const height = size('height', target.height + 2 * delta.y)
    const ratio = height.mm / target.height
    const { width, fontSize } = target
    return {
      target: { ...target, height: height.mm, width: width * ratio, fontSize: fontSize * ratio },
      changes: { height: height.text },
    }
  }

  if ('shape' in target && target.shape.type === 'round') {
    const moved = handle === 'right' ? delta.x : delta.y
    const diameter = size('size', target.shape.size + 2 * moved)
    return {
      target: { ...target, shape: { type: 'round', size: diameter.mm } },
      changes: { size: diameter.text },
    }
  }

  const before = 'shape' in target ? target.shape : target
  if ('type' in before && before.type !== 'rect') return null
  const factor = 'shape' in target ? 2 : 1
  const changes: PropertyChanges = {}
  let { width, height } = before
  if (handle !== 'bottom') {
    const written = size('width', width + factor * delta.x)
    width = written.mm
    changes.width = written.text
  }
  if (handle !== 'right') {
    const written = size('height', height + factor * delta.y)
    height = written.mm
    changes.height = written.text
  }
  const resized = { width, height, radius: Math.min(before.radius, width / 2, height / 2) }
  if ('shape' in target) {
    return { target: { ...target, shape: { type: 'rect', ...resized } }, changes }
  }
  return { target: { ...target, ...resized }, changes }
}

/** Moves a part to the middle of the enclosure along one axis. */
export function centrePart(
  picture: Picture,
  index: number,
  axis: 'x' | 'y',
  unit: Unit,
): PropertyChanges | null {
  const link = getLink(picture, index)
  if (link.locked) return null
  const part = picture.scene.parts[index]
  const { enclosure } = picture.scene
  const box = boxOf(part)
  const offset =
    axis === 'x'
      ? (enclosure.width - box.width) / 2 - box.left
      : (enclosure.height - box.height) / 2 - box.top
  return { [axis]: write(link, axis, part[axis] + offset, unit).text }
}
