import type { TextFont } from './types.ts'

/** The CSS fonts behind the names; what the computer has decides which one is used. */
export const TEXT_FONTS: Record<TextFont, string> = {
  sans: 'Arial, Helvetica, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: '"Courier New", Courier, monospace',
}

/** Sizes for a font size of 1. */
export interface TextMeasure {
  width: number
  /** Height of a capital letter. */
  capital: number
}

export type MeasureText = (text: string, font: TextFont) => TextMeasure

/** Large, so that rounding to whole pixels does not matter. */
const SAMPLE = 100

let shared: CanvasRenderingContext2D | null | undefined

export const measureText: MeasureText = (text, font) => {
  shared ??= document.createElement('canvas').getContext('2d')
  if (!shared) return { width: text.length * 0.6, capital: 0.7 }
  shared.font = `${SAMPLE}px ${TEXT_FONTS[font]}`
  return {
    width: shared.measureText(text).width / SAMPLE,
    capital: shared.measureText('H').actualBoundingBoxAscent / SAMPLE,
  }
}
