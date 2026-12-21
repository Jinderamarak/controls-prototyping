let shared: CanvasRenderingContext2D | null | undefined

function getContext() {
  shared ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  return shared
}

/**
 * Whether a canvas accepts the value as a colour. Unlike `CSS.supports`, this rejects `inherit` and
 * `var()`, whose fallback could smuggle in a `url()`.
 */
export function isCssColor(value: string): boolean {
  const context = getContext()
  if (!context) return false
  // An invalid value leaves the previous fill in place, so it gives two different results.
  context.fillStyle = '#000'
  context.fillStyle = value
  const first = context.fillStyle
  context.fillStyle = '#fff'
  context.fillStyle = value
  return first === context.fillStyle
}

/** Converts to `#rrggbb`, without transparency, as a colour input needs. */
export function toHexColor(value: string): string {
  const context = getContext()
  if (!context) return '#000000'
  context.clearRect(0, 0, 1, 1)
  context.fillStyle = value
  context.fillRect(0, 0, 1, 1)
  const [red, green, blue] = context.getImageData(0, 0, 1, 1).data
  return `#${[red, green, blue].map((part) => part.toString(16).padStart(2, '0')).join('')}`
}
