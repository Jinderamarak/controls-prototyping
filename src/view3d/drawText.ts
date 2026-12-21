import { CanvasTexture, type Texture } from 'three'
import { TEXT_FONTS } from '../scene/textFont.ts'
import type { PrintedText } from '../scene/types.ts'
import { textMargin } from './buildModel.ts'

/** Pixels per font size, unless the text would get longer than a graphics card takes. */
const SHARPNESS = 128
const MAX_LENGTH = 4096

/** The shape of the letters, white on black; the material gives them their colour. */
export function drawText(text: PrintedText): Texture {
  const margin = textMargin(text)
  const width = text.width + 2 * margin
  const height = text.height + 2 * margin
  const scale = Math.min(SHARPNESS / text.fontSize, MAX_LENGTH / width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))

  const context = canvas.getContext('2d')
  if (context) {
    context.fillStyle = '#000'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.fillStyle = '#fff'
    context.font = `${text.fontSize * scale}px ${TEXT_FONTS[text.font]}`
    context.fillText(text.text, margin * scale, (margin + text.height) * scale)
  }
  const texture = new CanvasTexture(canvas)
  texture.anisotropy = 8
  return texture
}
