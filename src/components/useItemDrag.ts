import { useEffect, useState, type PointerEvent } from 'react'
import type { Picture } from '../runner/evaluate.ts'
import type { Unit } from '../scene/units.ts'
import type { PropertyChanges } from '../source/edits.ts'
import { movePart, resizeItem, type Draft, type Handle, type Item } from '../view/item.ts'

/** Movement in screen pixels below which a press is a click. */
const THRESHOLD = 3
/** How near, in screen pixels, another part's edge or centre attracts. */
const ALIGN_DISTANCE = 6

interface Drag {
  picture: Picture
  item: Item
  /** Missing when the item is moved. */
  handle?: Handle
  pointerId: number
  start: { x: number; y: number }
  /** Missing until the pointer leaves the threshold. */
  draft?: Draft
  /** Waiting for the changed code to give a new picture. */
  released: boolean
}

interface ItemDragOptions {
  picture: Picture
  /** False while the picture is older than the code, when there is no telling what to change. */
  editable: boolean
  /** Screen pixels per millimetre. */
  scale: number
  unit: Unit
  grid: number
  /** Returns false when the code could not be changed. */
  onChange: (item: Item, changes: PropertyChanges) => boolean
}

/** Moves and resizes in the preview only; the code is changed once, on release. */
export function useItemDrag(options: ItemDragOptions) {
  const { picture, editable, scale, unit, grid, onChange } = options
  const [state, setDrag] = useState<Drag | null>(null)
  // A new picture already has the change in it.
  const drag = state?.picture === picture ? state : null
  const isDragging = drag !== null && !drag.released

  useEffect(() => {
    if (!isDragging) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrag(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isDragging])

  function draftAt(current: Drag, event: PointerEvent): Draft | undefined {
    const x = event.clientX - current.start.x
    const y = event.clientY - current.start.y
    if (!current.draft && Math.hypot(x, y) < THRESHOLD) return undefined
    const delta = { x: x / scale, y: y / scale }
    const step = event.altKey ? 0 : grid
    const { item, handle } = current
    if (handle) return resizeItem(picture, item, handle, delta, unit, step) ?? undefined
    if (item === 'enclosure') return undefined
    const tolerance = event.altKey ? 0 : ALIGN_DISTANCE / scale
    return movePart(picture, item, delta, unit, { grid: step, tolerance }) ?? undefined
  }

  return {
    item: drag?.item ?? null,
    draft: drag?.draft ?? null,
    isDragging,

    /** Starts to move the item, or to resize it when a handle is given. */
    begin(event: PointerEvent, item: Item, handle?: Handle) {
      if (!editable || drag) return
      const start = { x: event.clientX, y: event.clientY }
      setDrag({ picture, item, handle, pointerId: event.pointerId, start, released: false })
    },

    onPointerMove(event: PointerEvent) {
      if (!isDragging || event.pointerId !== drag.pointerId) return
      setDrag({ ...drag, draft: draftAt(drag, event) })
    },

    onPointerUp(event: PointerEvent) {
      if (!isDragging || event.pointerId !== drag.pointerId) return
      const draft = draftAt(drag, event)
      const isChanged = draft !== undefined && onChange(drag.item, draft.changes)
      setDrag(isChanged ? { ...drag, draft: { ...draft, guides: {} }, released: true } : null)
    },

    onPointerCancel(event: PointerEvent) {
      if (isDragging && event.pointerId === drag.pointerId) setDrag(null)
    },
  }
}
