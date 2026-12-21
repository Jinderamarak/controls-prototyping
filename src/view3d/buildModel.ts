import {
  BufferGeometry,
  DataTexture,
  ExtrudeGeometry,
  Group,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NearestFilter,
  PlaneGeometry,
  Shape as Outline,
  SRGBColorSpace,
  type Material,
  type Object3D,
  type Texture,
} from 'three'
import { boxOf } from '../scene/geometry.ts'
import type { Button, Display, Encoder, PrintedText, Scene } from '../scene/types.ts'
import type { Item } from '../view/item.ts'

/** How far a display stands out, so that it is not in the same plane as the enclosure. */
const DISPLAY_DEPTH = 0.5
/** What lies flat on something else is this far above it. */
const GAP = 0.05
/** A control without any depth would not be visible. */
const MIN_DEPTH = 0.2
const MAX_BEVEL = 0.6

/** Turns any CSS colour into `#rrggbb`. */
type ToHex = (color: string) => string

/** Gives a picture of the text, white on black, with `textMargin` around its capitals. */
type DrawText = (text: PrintedText) => Texture

/** Room for accents and for what hangs below the line. */
export const textMargin = ({ fontSize }: PrintedText) => fontSize / 2

interface Block {
  width: number
  height: number
  radius: number
  depth: number
  color: string
}

/**
 * The scene as solid objects in millimetres. The front of the enclosure is at z = 0 and its top-left
 * corner at the origin; y goes up here, so all y coordinates are negative. Each child is one item,
 * which `itemOf` tells.
 */
export function buildModel({ enclosure, parts }: Scene, toHex: ToHex, drawText: DrawText): Group {
  const model = new Group()

  const body = makeBlock({ ...enclosure, color: toHex(enclosure.color) })
  body.position.set(enclosure.width / 2, -enclosure.height / 2, -enclosure.depth)
  body.userData.item = 'enclosure' satisfies Item
  model.add(body)

  for (const [index, part] of parts.entries()) {
    if (part.kind === 'note') continue
    const object =
      part.kind === 'display'
        ? makeDisplay(part, toHex)
        : part.kind === 'text'
          ? makeText(part, toHex, drawText)
          : makeControl(part, toHex)
    const { left, top, width, height } = boxOf(part)
    object.position.set(left + width / 2, -(top + height / 2), 0)
    object.userData.item = index satisfies Item
    model.add(object)
  }
  return model
}

/** The item that an object in the model belongs to. */
export function itemOf(object: Object3D | null): Item | null {
  for (let current = object; current; current = current.parent) {
    if (current.userData.item !== undefined) return current.userData.item as Item
  }
  return null
}

/** Frees the memory of the graphics card, which is not collected on its own. */
export function disposeModel(model: Object3D) {
  model.traverse((object) => {
    if (!(object instanceof Mesh)) return
    const { geometry, material } = object as Mesh<BufferGeometry, Material>
    geometry.dispose()
    if (material instanceof MeshBasicMaterial) material.map?.dispose()
    if (material instanceof MeshStandardMaterial) material.alphaMap?.dispose()
    material.dispose()
  })
}

function makeControl(control: Button | Encoder, toHex: ToHex): Object3D {
  const { shape, color, kind } = control
  const size =
    shape.type === 'round'
      ? { width: shape.size, height: shape.size, radius: shape.size / 2 }
      : shape
  const depth = Math.max(control.depth, MIN_DEPTH)
  const block = makeBlock({ ...size, depth, color: toHex(color) })
  if (kind === 'button') return block

  // The same pointer line as in the front view.
  const side = Math.min(size.width, size.height)
  for (const [thickness, lineColor, gap] of [
    [side * 0.14, '#444444', GAP],
    [side * 0.07, '#ffffff', 2 * GAP],
  ] as const) {
    const length = side * 0.22 + thickness
    const line = new Mesh(
      new PlaneGeometry(thickness, length),
      new MeshStandardMaterial({ color: lineColor }),
    )
    line.position.set(0, side * 0.31, depth + gap)
    block.add(line)
  }
  return block
}

function makeText(text: PrintedText, toHex: ToHex, drawText: DrawText): Object3D {
  const margin = 2 * textMargin(text)
  const print = new Mesh(
    new PlaneGeometry(text.width + margin, text.height + margin),
    new MeshStandardMaterial({
      color: toHex(text.color),
      alphaMap: drawText(text),
      transparent: true,
      depthWrite: false,
      roughness: 0.6,
    }),
  )
  print.geometry.translate(0, 0, GAP)
  print.receiveShadow = true
  return print
}

function makeDisplay(display: Display, toHex: ToHex): Object3D {
  const { width, height, bezel } = display
  const plate = makeBlock({
    width: width + 2 * bezel,
    height: height + 2 * bezel,
    radius: 0,
    depth: DISPLAY_DEPTH,
    color: '#0b0b0b',
  })
  // Not lit, because the colours are meant to be seen as they are written.
  const screen = new Mesh(
    new PlaneGeometry(width, height),
    new MeshBasicMaterial({ map: makeTexture(display, toHex), toneMapped: false }),
  )
  screen.position.z = DISPLAY_DEPTH + GAP
  plate.add(screen)
  return plate
}

function makeTexture({ resolution, pixels, colors }: Display, toHex: ToHex): DataTexture {
  const [width, height] = resolution
  const on = toBytes(toHex(colors.fg))
  const off = toBytes(toHex(colors.bg))
  const data = new Uint8Array(width * height * 4)
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const isLit = pixels?.[row * width + column]
      // The first row of a texture is at the bottom.
      data.set(isLit ? on : off, ((height - 1 - row) * width + column) * 4)
    }
  }
  const texture = new DataTexture(data, width, height)
  texture.colorSpace = SRGBColorSpace
  // Sharp pixels from near, and no flicker from far away.
  texture.magFilter = NearestFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

const toBytes = (hex: string) => [
  ...[1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16)),
  255,
]

/** Centred around x and y, from z = 0 up to its depth, with a slightly rounded front edge. */
function makeBlock({ width, height, radius, depth, color }: Block): Mesh {
  // A corner rounder than the edge would fold over itself.
  const bevel = Math.min(MAX_BEVEL, depth / 4, width / 10, height / 10, radius || Infinity)
  const geometry = new ExtrudeGeometry(roundedRectangle(width, height, radius), {
    depth: depth - 2 * bevel,
    curveSegments: 24,
    bevelThickness: bevel,
    bevelSize: bevel,
    // The bevel goes inwards, so the size stays exact.
    bevelOffset: -bevel,
    bevelSegments: 3,
  })
  geometry.translate(0, 0, bevel)
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ color, roughness: 0.6 }))
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function roundedRectangle(width: number, height: number, radius: number): Outline {
  const right = width / 2
  const top = height / 2
  const outline = new Outline()
  if (radius <= 0) {
    return outline
      .moveTo(-right, -top)
      .lineTo(right, -top)
      .lineTo(right, top)
      .lineTo(-right, top) as Outline
  }
  const quarter = Math.PI / 2
  outline.absarc(right - radius, top - radius, radius, 0, quarter)
  outline.absarc(radius - right, top - radius, radius, quarter, 2 * quarter)
  outline.absarc(radius - right, radius - top, radius, 2 * quarter, 3 * quarter)
  outline.absarc(right - radius, radius - top, radius, 3 * quarter, 4 * quarter)
  return outline
}
