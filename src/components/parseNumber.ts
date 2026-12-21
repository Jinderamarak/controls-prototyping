/** Reads a number as people type it, also with a decimal comma; null when it is not one. */
export function parseNumber(text: string): number | null {
  const number = Number(text.replace(',', '.'))
  return text !== '' && Number.isFinite(number) ? number : null
}
