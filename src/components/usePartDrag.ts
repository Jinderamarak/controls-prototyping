import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import type { Picture } from '../runner/evaluate.ts'
import { moveLength, type LengthLiteral, type TextEdit } from '../source/lengthLiteral.ts'

/** Movement in screen pixels below which a press is a click. */
const THRESHOLD = 3

interface Drag {
  picture: Picture
  index: number
  pointerId: number
  start: { x: number; y: number }
  /** Becomes true once the pointer leaves the threshold, and then stays true. */
  moved: boolean
  /** Waiting for the changed code to give a new picture. */
  released: boolean
  x: LengthLiteral
  y: LengthLiteral
}

interface PartDragOptions {
  svg: RefObject<SVGSVGElement | null>
  picture: Picture
  /** False while the picture is older than the code, when there is no telling what to change. */
  editable: boolean
  /** Returns false when the code could not be changed. */
  onEdit: (edits: TextEdit[]) => boolean
}

/** Moves parts in the preview only; the code is changed once, on release. */
export function usePartDrag({ svg, picture, editable, onEdit }: PartDragOptions) {
  const [state, setDrag] = useState<Drag | null>(null)
  const frame = useRef<DOMMatrix>(null)
  // A new picture already has the part in its new place.
  const drag = state?.picture === picture ? state : null
  const dragging = drag !== null && !drag.released

  useEffect(() => {
    if (!dragging) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrag(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dragging])

  function moveTo(current: Drag, event: PointerEvent): Drag {
    const dx = event.clientX - current.start.x
    const dy = event.clientY - current.start.y
    const placement = picture.placements[current.index]
    if (placement.locked || !frame.current) return current
    if (!current.moved && Math.hypot(dx, dy) < THRESHOLD) return current
    const { x, y } = new DOMPoint(dx, dy, 0, 0).matrixTransform(frame.current)
    return { ...current, moved: true, x: moveLength(placement.x, x), y: moveLength(placement.y, y) }
  }

  const handlers = (index: number) => ({
    onPointerDown(event: PointerEvent<SVGGElement>) {
      const placement = picture.placements[index]
      if (!editable || drag || placement.locked || event.button !== 0 || !event.isPrimary) return
      frame.current = svg.current?.getScreenCTM()?.inverse() ?? null
      event.currentTarget.setPointerCapture(event.pointerId)
      setDrag({
        picture,
        index,
        pointerId: event.pointerId,
        start: { x: event.clientX, y: event.clientY },
        moved: false,
        released: false,
        x: placement.x,
        y: placement.y,
      })
    },
    onPointerMove(event: PointerEvent) {
      if (!dragging || event.pointerId !== drag.pointerId) return
      setDrag(moveTo(drag, event))
    },
    onPointerUp(event: PointerEvent) {
      if (!dragging || event.pointerId !== drag.pointerId) return
      const placement = picture.placements[drag.index]
      const final = moveTo(drag, event)
      if (placement.locked) return
      const edits = [
        [placement.x, final.x],
        [placement.y, final.y],
      ]
        .filter(([before, after]) => before.text !== after.text)
        .map(([, { from, to, text }]) => ({ from, to, insert: text }))
      const changed = edits.length > 0 && onEdit(edits)
      setDrag(changed ? { ...final, released: true } : null)
    },
    onPointerCancel(event: PointerEvent) {
      if (dragging && event.pointerId === drag.pointerId) setDrag(null)
    },
  })

  return { drag, handlers }
}
