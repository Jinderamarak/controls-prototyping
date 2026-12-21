/** Which part of the drawing is visible. */
export interface View {
  /** Screen pixels per millimetre. */
  scale: number
  /** Millimetres at the top-left corner. */
  left: number
  top: number
}

export interface Size {
  width: number
  height: number
}

/** Movement in screen pixels below which a press is a click. */
export const CLICK_THRESHOLD = 3

/** Space around the enclosure, which also keeps it clear of the rulers. */
const PADDING = 40
const MIN_SCALE = 0.2
const MAX_SCALE = 400

const clampScale = (scale: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale))

/** Shows the whole enclosure in the middle. */
export function fitView(size: Size, enclosure: Size): View {
  const scale = clampScale(
    Math.min(
      (size.width - 2 * PADDING) / enclosure.width,
      (size.height - 2 * PADDING) / enclosure.height,
    ),
  )
  return {
    scale,
    left: enclosure.width / 2 - size.width / 2 / scale,
    top: enclosure.height / 2 - size.height / 2 / scale,
  }
}

/** Zooms so that the point under the given pixel stays there. */
export function zoomView(view: View, factor: number, at: { x: number; y: number }): View {
  const scale = clampScale(view.scale * factor)
  return {
    scale,
    left: view.left + at.x / view.scale - at.x / scale,
    top: view.top + at.y / view.scale - at.y / scale,
  }
}

/** Moves the drawing by a distance in pixels. */
export function panView(view: View, x: number, y: number): View {
  return { ...view, left: view.left - x / view.scale, top: view.top - y / view.scale }
}

/** Positions of ruler marks in the ruler's unit; every `major`-th one has a label. */
export function rulerMarks(from: number, to: number, pixelsPerUnit: number) {
  const wanted = 60 / pixelsPerUnit
  const power = 10 ** Math.floor(Math.log10(wanted))
  const factor = [1, 2, 5, 10].find((candidate) => candidate * power >= wanted) ?? 10
  const step = factor * power
  const divisions = factor === 2 ? 4 : 5
  const minor = step / divisions
  const marks: { value: number; label?: string }[] = []
  for (let index = Math.ceil(from / minor); index * minor <= to; index++) {
    // Removes what floating point adds, such as 0.30000000000000004.
    const value = Number((index * minor).toPrecision(12))
    marks.push(index % divisions === 0 ? { value, label: String(value) } : { value })
  }
  return marks
}
