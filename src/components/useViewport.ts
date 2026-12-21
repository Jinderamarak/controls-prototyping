import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type PointerEvent,
  type RefObject,
} from 'react'
import { fitView, panView, zoomView, type Size, type View } from '../view/viewport.ts'

/** Movement in screen pixels below which a press is a click. */
const THRESHOLD = 3
const BUTTON_ZOOM = 1.25

/** The vertical distance in pixels; some mice report lines instead. */
export function wheelDistance({ deltaY, deltaMode }: WheelEvent): number {
  return deltaY * (deltaMode === WheelEvent.DOM_DELTA_LINE ? 33 : 1)
}

/**
 * Zooming with the wheel or buttons, and panning by dragging the background. `takeWheel` may use a
 * wheel event for something else, and then returns true.
 */
export function useViewport(
  svg: RefObject<SVGSVGElement | null>,
  enclosure: Size,
  takeWheel: (event: WheelEvent) => boolean,
) {
  /** Null until measured. */
  const [size, setSize] = useState<Size | null>(null)
  /** Null while the view follows the size of the enclosure. */
  const [custom, setCustom] = useState<View | null>(null)
  const view = size && (custom ?? fitView(size, enclosure))
  const pan = useRef<{ pointerId: number; x: number; y: number; moved: boolean }>(null)

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width > 0 && height > 0) setSize({ width, height })
    })
    observer.observe(svg.current!)
    return () => observer.disconnect()
  }, [svg])

  const change = (update: (view: View) => View) => {
    if (view) setCustom((last) => update(last ?? view))
  }

  const onWheel = useEffectEvent((event: WheelEvent) => {
    event.preventDefault()
    if (takeWheel(event)) return
    const { left, top } = svg.current!.getBoundingClientRect()
    const at = { x: event.clientX - left, y: event.clientY - top }
    // A pinch on a touchpad arrives as a wheel with Ctrl, in smaller steps.
    const factor = Math.exp(-wheelDistance(event) * (event.ctrlKey ? 0.01 : 0.002))
    change((last) => zoomView(last, factor, at))
  })

  useEffect(() => {
    // React listens passively, which would let the page scroll or zoom as well.
    const element = svg.current!
    const listener = (event: WheelEvent) => onWheel(event)
    element.addEventListener('wheel', listener, { passive: false })
    return () => element.removeEventListener('wheel', listener)
  }, [svg])

  const zoomBy = (factor: number) => {
    if (!size) return
    change((last) => zoomView(last, factor, { x: size.width / 2, y: size.height / 2 }))
  }

  return {
    size,
    view,
    isFitted: custom === null,
    fit: () => setCustom(null),
    zoomIn: () => zoomBy(BUTTON_ZOOM),
    zoomOut: () => zoomBy(1 / BUTTON_ZOOM),

    beginPan(event: PointerEvent) {
      pan.current = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        moved: false,
      }
    },

    onPointerMove(event: PointerEvent) {
      const current = pan.current
      if (current?.pointerId !== event.pointerId) return
      const x = event.clientX - current.x
      const y = event.clientY - current.y
      if (!current.moved && Math.hypot(x, y) < THRESHOLD) return
      pan.current = { ...current, x: event.clientX, y: event.clientY, moved: true }
      change((last) => panView(last, x, y))
    },

    /** Ends panning and returns whether it was only a click. */
    endPan(event: PointerEvent): boolean {
      const current = pan.current
      if (current?.pointerId !== event.pointerId) return false
      pan.current = null
      return !current.moved
    },
  }
}
