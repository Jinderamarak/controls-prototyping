/** One notch of a mouse wheel, in pixels; browsers and settings vary around it. */
const NOTCH = 100
/** A touchpad scrolls in many small events instead. */
const TOUCHPAD_STEP = 40

interface Point {
  x: number
  y: number
}

/**
 * How many encoder steps a scroll event makes, and what remains for the next one. Scrolling up
 * turns clockwise.
 */
export function wheelSteps(distance: number, rest: number): { steps: number; rest: number } {
  if (Math.abs(distance) >= NOTCH / 2) {
    return { steps: -Math.round(distance / NOTCH) || -Math.sign(distance), rest: 0 }
  }
  const total = rest - distance
  const steps = Math.trunc(total / TOUCHPAD_STEP)
  return { steps, rest: total - steps * TOUCHPAD_STEP }
}

/** The angle between two directions in degrees, clockwise on the screen, from -180 to 180. */
export function turnBetween(from: Point, to: Point): number {
  const cross = from.x * to.y - from.y * to.x
  const dot = from.x * to.x + from.y * to.y
  return (Math.atan2(cross, dot) * 180) / Math.PI
}
