/**
 * Outlines the lit pixels as one SVG path with a rectangle per horizontal run. A path stays sharp at
 * any zoom, also when a pixel of the display does not cover a whole number of screen pixels.
 */
export function pixelsToPath(pixels: Uint8Array, columns: number): string {
  let path = ''
  for (let start = 0; start < pixels.length; start++) {
    if (!pixels[start]) continue
    const row = Math.floor(start / columns)
    let end = start + 1
    while (end < (row + 1) * columns && pixels[end]) end++
    const length = end - start
    path += `M${start % columns} ${row}h${length}v1h-${length}z`
    start = end - 1
  }
  return path
}
