import { CompletionContext } from '@codemirror/autocomplete'
import { javascript } from '@codemirror/lang-javascript'
import { EditorState } from '@codemirror/state'
import { expect, test } from 'vitest'
import { IconLibrary } from '../icons/iconLibrary.ts'
import { createSceneCompletion } from './sceneCompletion.ts'

const complete = createSceneCompletion(new IconLibrary())

/** Completes at the `|` in the code. */
async function at(code: string, explicit = false) {
  const pos = code.indexOf('|')
  const doc = code.replace('|', '')
  const state = EditorState.create({ doc, extensions: [javascript()] })
  const result = await complete(new CompletionContext(state, pos, explicit))
  return result && { ...result, labels: result.options.map(({ label }) => label), doc, pos }
}

test.each([
  ['scene.|', ['enclosure', 'display', 'button', 'encoder', 'every', 'after']],
  ['scene.|', ['text', 'note']],
  ['scene.bu|', ['button']],
  ['const a = scene.display({});\na.|', ['draw']],
  ['const a = scene.encoder({});\na.on|', ['onPress', 'onRelease', 'onTurn']],
  ['a.draw((d) => {\n  d.|\n});', ['pixel', 'text', 'icon', 'width']],
  ['a.draw(function (screen) { screen.fil| })', ['filledRectangle', 'filledCircle']],
  ['scene.button({ | })', ['x', 'size', 'shape']],
  ['scene.button({ x: 1, si| })', ['size']],
  ['scene.encoder({\n  x: 1,\n  |\n})', ['y', 'steps']],
  ['a.draw((d) => d.text(0, 0, "a", { f| }))', ['font', 'align', 'color']],
  ['scene.display({ preset: "|" })', ['oled-0.96', 'eink-2.9']],
  ['scene.display({ colors: "oled|" })', ['oled-blue']],
  ['scene.text({ font: "|" })', ['sans', 'serif', 'mono']],
  ['scene.note({ shape: "|" })', ['point', 'round', 'rect']],
  ['a.draw((d) => d.text(0, 0, "a", { font: "|" }))', ['small', 'medium', 'large']],
  ['a.draw((d) => d.icon(0, 0, "mdi:the|"))', ['mdi:thermometer']],
])('completes %j', async (code, expected) => {
  expect((await at(code))?.labels).toEqual(expect.arrayContaining(expected))
})

test('leaves out what is already written', async () => {
  const result = await at('scene.button({ x: 1, | , size: 8 })')
  expect(result?.labels).toContain('y')
  expect(result?.labels).not.toContain('x')
  expect(result?.labels).not.toContain('size')
})

test('replaces the whole string and keeps its quotes', async () => {
  const result = await at('scene.display({ preset: "oled|-0.96" })')
  expect(result?.doc.slice(result.from, result.to)).toBe('oled-0.96')
})

test.each([
  'other.|',
  'scene.button({ x: | })',
  'const o = { | }',
  'const a = "|"',
  'a.draw((d) => d.text(0, 0, "|"))',
  'scene.button({ color: "|" })',
])('stays out of %j', async (code) => {
  expect(await at(code)).toBeNull()
})
