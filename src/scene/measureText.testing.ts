import type { MeasureText } from './textFont.ts'

/** Stands in for a browser: every letter is as wide as a capital is high. */
export const measureText: MeasureText = (text) => ({ width: text.length / 2, capital: 0.5 })
