let context: CanvasRenderingContext2D | null | undefined

/**
 * Whether a canvas accepts the value as a colour. Unlike `CSS.supports`, this rejects `inherit` and
 * `var()`, whose fallback could smuggle in a `url()`.
 */
export function isCssColor(value: string): boolean {
  context ??= document.createElement('canvas').getContext('2d')
  if (!context) return false
  // An invalid value leaves the previous fill in place, so it gives two different results.
  context.fillStyle = '#000'
  context.fillStyle = value
  const first = context.fillStyle
  context.fillStyle = '#fff'
  context.fillStyle = value
  return first === context.fillStyle
}
