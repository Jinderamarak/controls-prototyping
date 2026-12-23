import { expect, test } from 'vitest'
import { checkSyntax } from './checkSyntax.ts'
import { readRunResult } from './result.ts'
import { runWorker as run } from './runWorker.testing.ts'

test('records calls with their position', () => {
  const code = `scene.enclosure({ width: 9 });
const add = (x) =>
  scene.button({ x, y: "1mm" });
add(1); add(2);`

  expect(run(code)).toEqual({
    type: 'done',
    missingIcons: [],
    calls: [
      {
        method: 'enclosure',
        props: { width: 9 },
        clickable: false,
        position: { line: 1, column: 7 },
      },
      {
        method: 'button',
        props: { x: 1, y: '1mm' },
        clickable: false,
        position: { line: 3, column: 9 },
      },
      {
        method: 'button',
        props: { x: 2, y: '1mm' },
        clickable: false,
        position: { line: 3, column: 9 },
      },
    ],
  })
})

test('accepts events and timers', () => {
  const code = `
    const d = scene.display({}); d.draw(() => {});
    const b = scene.button({}); b.onPress(() => {}); b.onRelease(() => {});
    const e = scene.encoder({}); e.onPress(() => {}); e.onTurn(() => {});
    scene.every(100, () => {}); scene.after(100, () => {});`
  expect(run(code).type).toBe('done')
})

test('notes which controls listen to presses', () => {
  const code = `
    scene.encoder({}).onTurn(() => {});
    scene.encoder({}).onPress(() => {});
    scene.encoder({}).onRelease(() => {});`
  expect(run(code)).toMatchObject({
    calls: [{ clickable: false }, { clickable: true }, { clickable: true }],
  })
})

test('ends with a line comment without breaking', () => {
  expect(run('scene.button({}) // last').type).toBe('done')
})

test('copies values that cannot be posted', () => {
  expect(run('scene.button({ x: () => 1, y: 1n, size: Symbol("a") })')).toMatchObject({
    calls: [{ props: { x: '[function]', y: '1', size: 'Symbol(a)' } }],
  })
})

test.each([
  ['\nmissing()', 'ReferenceError: missing is not defined', 2],
  ['\n\ntarget = 1', 'ReferenceError: target is not defined', 3],
  ['scene.slider({})', 'TypeError: scene.slider is not a function', 1],
  ['const d = scene.display({}); d.draw(() => {});\nd.draw(() => {})', 'only one draw', 2],
  ['scene.button({}).onPress()', 'onPress needs a function', 1],
  ['for (;;)\n  scene.button({})', 'More than 1000 parts', 2],
])('reports the line of a runtime error in %j', (code, message, line) => {
  expect(run(code)).toMatchObject({
    type: 'error',
    message: expect.stringContaining(message),
    position: { line },
  })
})

test.each([
  ['const a = 1;\nconst b = ;', 2, 11],
  ['\nimport x from "x"', 2, 1],
  ['await 1', 1, 7],
  ['let scene = 1', 1, 5],
  ['return', 1, 1],
  ['})(); (function () {', 1, 1],
])('finds the syntax error in %j', (code, line, column) => {
  expect(checkSyntax(code)?.position).toEqual({ line, column })
})

test('accepts valid syntax', () => {
  expect(checkSyntax('const a = 1; scene.button({ x: a })')).toBeNull()
})

test.each([
  null,
  'done',
  { type: 'done', calls: [null], missingIcons: [] },
  { type: 'error', message: {} },
])('refuses the forged result %j', (data) => {
  expect(readRunResult(data)).toMatchObject({ type: 'error' })
})
