import {
  Box3,
  DataTexture,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
} from 'three'
import { expect, test } from 'vitest'
import { buildScene } from '../scene/buildScene.ts'
import { measureText } from '../scene/measureText.testing.ts'
import type { SceneCall } from '../scene/types.ts'
import { buildModel, disposeModel, itemOf } from './buildModel.ts'

function build(...calls: SceneCall[]) {
  const enclosure = { method: 'enclosure', props: { width: 90, height: 50, depth: 25, radius: 4 } }
  const { scene } = buildScene([enclosure, ...calls], () => true, measureText)
  return buildModel(
    scene!,
    (color) => color,
    () => new DataTexture(),
  )
}

function bounds(object: Object3D) {
  const { min, max } = new Box3().setFromObject(object)
  return [...min.toArray(), ...max.toArray()].map((side) => Number(side.toFixed(2)) + 0)
}

test('puts the parts on the front of the enclosure, in their exact size', () => {
  const [body, button, encoder] = build(
    { method: 'button', props: { x: 20, y: 10, size: 8, depth: 3 } },
    {
      method: 'encoder',
      props: { x: 60, y: 30, shape: 'rect', width: 10, height: 6, depth: 12 },
    },
  ).children

  expect(bounds(body)).toEqual([0, -50, -25, 90, 0, 0])
  expect(bounds(button)).toEqual([16, -14, 0, 24, -6, 3])
  // The pointer line lies just above the top.
  expect(bounds(encoder)).toEqual([55, -33, 0, 65, -27, 12.1])
})

test.each([
  { shape: 'rect', width: 0.1, height: 20, radius: 0.01, depth: 0 },
  { shape: 'round', size: 0.5, depth: 100 },
])('makes sound geometry for the extreme shape %j', (props) => {
  const [, button] = build({ method: 'button', props: { x: 5, y: 5, ...props } }).children
  const { position, normal } = (button as Mesh).geometry.attributes
  expect([...position.array, ...normal.array].every(Number.isFinite)).toBe(true)
})

test('shows the pixels of a display, the first row at the top', () => {
  const [, display] = build({
    method: 'display',
    props: {
      x: 10,
      y: 5,
      diagonal: 50,
      resolution: [4, 3],
      bezel: 2,
      colors: { fg: '#ffffff', bg: '#000040' },
    },
    pixels: Uint8Array.of(1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1),
  }).children

  expect(bounds(display).slice(0, 2)).toEqual([8, -37])
  const screen = display.children[0] as Mesh
  const { data } = ((screen.material as MeshBasicMaterial).map as DataTexture).image
  const pixel = (index: number) => [...data!.slice(index * 4, index * 4 + 4)]
  // Counted from the bottom left.
  expect(pixel(8)).toEqual([255, 255, 255, 255])
  expect(pixel(3)).toEqual([255, 255, 255, 255])
  expect(pixel(0)).toEqual([0, 0, 64, 255])
})

test('prints a text just above the front and leaves notes out', () => {
  const model = build(
    { method: 'note', props: { x: 20, y: 10, shape: 'round', size: 8 } },
    { method: 'text', props: { x: 20, y: 10, text: 'Menu', height: 3, color: '#00ff00' } },
  )
  expect(model.children).toHaveLength(2)
  // 12 x 3 mm, and a margin of half the font size, 3 mm, on each side.
  expect(bounds(model.children[1])).toEqual([11, -14.5, 0.05, 29, -5.5, 0.05])
})

test('knows which item each object belongs to', () => {
  const [body, encoder, display] = build(
    { method: 'note', props: { x: 20, y: 10, shape: 'round', size: 8 } },
    { method: 'encoder', props: { x: 20, y: 10, size: 8 } },
    { method: 'display', props: { x: 40, y: 10, preset: 'oled-0.96' } },
  ).children

  expect(itemOf(body)).toBe('enclosure')
  // The note is counted, although it is not in the model.
  expect(itemOf(encoder)).toBe(1)
  expect(itemOf(encoder.children[0])).toBe(1)
  expect(itemOf(display.children[0])).toBe(2)
  expect(itemOf(body.parent)).toBe(null)
})

test('frees everything it made', () => {
  const model = build(
    { method: 'encoder', props: { x: 20, y: 10, size: 8 } },
    { method: 'display', props: { x: 40, y: 10, preset: 'oled-0.96' } },
    { method: 'text', props: { x: 20, y: 40, text: 'Menu', height: 3 } },
  )
  let count = 0
  let disposed = 0
  model.traverse((object) => {
    const { geometry, material } = object as Mesh
    const map =
      material instanceof MeshBasicMaterial
        ? material.map
        : material instanceof MeshStandardMaterial
          ? material.alphaMap
          : null
    for (const resource of [geometry, material, map]) {
      if (!resource || Array.isArray(resource)) continue
      count++
      resource.addEventListener('dispose', () => disposed++)
    }
  })
  disposeModel(model)
  expect(count).toBe(16)
  expect(disposed).toBe(count)
})
