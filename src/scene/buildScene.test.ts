import { expect, test } from 'vitest'
import { buildScene } from './buildScene.ts'
import { boxOf } from './geometry.ts'
import { measureText } from './measureText.testing.ts'
import type { SceneCall } from './types.ts'

const enclosure: SceneCall = { method: 'enclosure', props: { width: '90mm', height: '50mm' } }
const position = { line: 3, column: 7 }

const build = (...calls: SceneCall[]) =>
  buildScene(calls, (color) => color !== 'nonsense', measureText)
const buildPart = (method: string, props: unknown) => build(enclosure, { method, props, position })
const messages = (method: string, props: unknown) =>
  buildPart(method, props).problems.map((problem) => problem.message)

test('fills in defaults and converts lengths', () => {
  const { scene, problems } = build(
    { method: 'enclosure', props: { width: '9cm', height: 50 } },
    { method: 'button', props: { x: '1in', y: 10, size: 8 } },
    { method: 'encoder', props: { x: 60, y: 20, shape: 'rect', width: 10, height: 6, radius: 99 } },
  )

  expect(problems).toEqual([])
  expect(scene).toEqual({
    enclosure: { callIndex: 0, width: 90, height: 50, radius: 0, depth: 20, color: '#222' },
    parts: [
      {
        callIndex: 1,
        kind: 'button',
        x: 25.4,
        y: 10,
        shape: { type: 'round', size: 8 },
        depth: 2,
        color: '#888',
      },
      {
        callIndex: 2,
        kind: 'encoder',
        x: 60,
        y: 20,
        shape: { type: 'rect', width: 10, height: 6, radius: 3 },
        depth: 12,
        color: '#888',
        steps: 20,
        clickable: false,
      },
    ],
  })
})

test('reads depths, which only an enclosure must have', () => {
  const { scene } = build(
    { method: 'enclosure', props: { width: 90, height: 50, depth: '1in' } },
    { method: 'button', props: { x: 5, y: 5, size: 8, depth: 0 } },
  )
  expect(scene).toMatchObject({ enclosure: { depth: 25.4 }, parts: [{ depth: 0 }] })
  expect(build({ method: 'enclosure', props: { width: 9, height: 5, depth: 0 } }).scene).toBeNull()
})

test('derives the display size from diagonal and resolution', () => {
  const props = { x: 5, y: 5, diagonal: '50mm', resolution: [400, 300] }
  expect(buildPart('display', props).scene?.parts[0]).toMatchObject({ width: 40, height: 30 })
})

test('lets written properties win over the display preset', () => {
  const props = { x: 5, y: 5, preset: 'oled-0.96', colors: { fg: 'red', bg: 'blue' } }
  expect(buildPart('display', props).scene?.parts[0]).toMatchObject({
    resolution: [128, 64],
    colors: { fg: 'red', bg: 'blue' },
  })
})

test('takes only pixels that fit the resolution', () => {
  const props = { x: 5, y: 5, diagonal: 10, resolution: [3, 2] }
  const pixelsOf = (pixels: unknown) =>
    build(enclosure, { method: 'display', props, pixels }).scene?.parts[0]
  const pixels = new Uint8Array(6)
  expect(pixelsOf(pixels)).toMatchObject({ pixels })
  expect(pixelsOf(new Uint8Array(7))).toMatchObject({ pixels: null })
  expect(pixelsOf('forged')).toMatchObject({ pixels: null })
})

test('reports errors at the call and returns no scene', () => {
  expect(buildPart('button', { x: 5, y: 5 })).toEqual({
    scene: null,
    problems: [{ severity: 'error', message: 'Missing property "size" of button', position }],
  })
})

test.each([
  ['button', { x: 5, y: 5, sise: 8, size: 8 }, 'did you mean "size"?'],
  ['button', { x: '10mm5', y: 5, size: 8 }, 'Invalid length "10mm5"'],
  ['button', { x: 5, y: 5, size: -8 }, 'greater than zero'],
  ['button', { x: 5, y: 5, size: 8, color: 'nonsense' }, 'Invalid colour'],
  ['button', { x: 5, y: 5, size: 8, width: 8 }, 'only for shape "rect"'],
  ['button', { x: 5, y: 5, shape: 'rect', width: 8, height: 8, size: 8 }, 'only for shape "round"'],
  ['button', { x: 5, y: 5, size: 8, steps: 20 }, 'Unknown property "steps"'],
  ['encoder', { x: 5, y: 5, size: 8, steps: 1.5 }, '"steps"'],
  ['button', null, 'takes one object'],
  ['display', { x: 5, y: 5, preset: 'oled-.96' }, 'did you mean "oled-0.96"?'],
  ['display', { x: 5, y: 5, preset: 'constructor' }, 'Unknown display preset'],
  ['display', { x: 5, y: 5, preset: 'oled-0.96', resolution: [128] }, '"resolution"'],
  ['display', { x: 5, y: 5, diagonal: 9, resolution: [4096, 1] }, 'at most 2048'],
  ['display', { x: 5, y: 5, preset: 'oled-0.96', colors: 'oled-blu' }, 'mean "oled-blue"?'],
  ['display', { x: 5, y: 5, preset: 'oled-0.96', colors: { fg: 'red' } }, 'both "fg" and "bg"'],
])('rejects %s %j', (method, props, expected) => {
  const found = messages(method, props)
  expect(found).toHaveLength(1)
  expect(found[0]).toContain(expected)
})

test('suggests width for widht', () => {
  const { problems } = build({ method: 'enclosure', props: { widht: 9, height: 5 } })
  expect(problems[0].message).toContain('did you mean "width"?')
})

test('needs exactly one enclosure', () => {
  expect(build().problems[0].message).toContain('no enclosure')
  expect(build(enclosure, enclosure).problems[0].message).toContain('Only one enclosure')
})

test('only warns about a part outside the enclosure', () => {
  const { scene, problems } = buildPart('button', { x: 2, y: 20, size: 8 })
  expect(scene?.parts).toHaveLength(1)
  expect(problems).toMatchObject([{ severity: 'warning', position }])
  expect(messages('button', { x: 4, y: 4, size: 8 })).toEqual([])
})

test('fills in a text and a note', () => {
  const { scene, problems } = build(
    enclosure,
    { method: 'text', props: { x: 20, y: 10, text: 'Menu', height: '3mm' } },
    { method: 'note', props: { x: 5, y: 5 } },
    { method: 'note', props: { x: 5, y: 5, shape: 'round', size: 4, text: 'a\nb' } },
  )
  expect(problems).toEqual([])
  expect(scene?.parts).toMatchObject([
    { text: 'Menu', align: 'center', font: 'sans', color: '#fff', width: 12, fontSize: 6 },
    { text: '', shape: { type: 'point' }, color: 'red' },
    { text: 'a\nb', shape: { type: 'round', size: 4 } },
  ])
})

test.each([
  ['left', 20],
  ['center', 14],
  ['right', 8],
])('puts a text aligned to its %s around its place', (align, left) => {
  const { scene } = buildPart('text', { x: 20, y: 10, text: 'Menu', height: 3, align })
  expect(boxOf(scene!.parts[0])).toEqual({ left, top: 8.5, width: 12, height: 3 })
})

test('warns about a text outside the enclosure, but not about a note', () => {
  expect(messages('text', { x: 1, y: 10, text: 'Menu', height: 3 })).toEqual([
    'The text reaches outside the enclosure',
  ])
  expect(messages('note', { x: -30, y: 10, shape: 'round', size: 9 })).toEqual([])
})

test.each([
  ['text', { x: 1, y: 1, height: 3 }, 'Missing property "text" of text'],
  ['text', { x: 1, y: 1, height: 3, text: 5 }, '"text" must be a string, not 5'],
  ['text', { x: 1, y: 1, height: 3, text: ' ' }, '"text" must not be empty'],
  ['text', { x: 1, y: 1, height: 3, text: 'a\nb' }, '"text" must be one line; write one'],
  ['text', { x: 1, y: 1, height: 3, text: 'a'.repeat(201) }, 'at most 200 characters'],
  [
    'text',
    { x: 1, y: 1, height: 3, text: 'a', font: 'large' },
    'use one of "sans", "serif", "mono"',
  ],
  ['note', { x: 1, y: 1, size: 3 }, '"size" is not for a point; set "shape"'],
  ['note', { x: 1, y: 1, shape: 'oval' }, 'use "point", "round" or "rect"'],
])('reports a wrong %s %j', (method, props, message) => {
  expect(messages(method, props)).toEqual([expect.stringContaining(message)])
})
