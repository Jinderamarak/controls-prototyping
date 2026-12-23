import { expect, test } from 'vitest'
import { runWorker } from '../runner/runWorker.testing.ts'
import { addCall, deleteCall, setProperties, type PropertyChanges, type TextEdit } from './edits.ts'
import { findProperty, linkCalls, type PropertyLink } from './linkCalls.ts'
import { writeAmount, writeLength } from './writeLength.ts'

function link(code: string) {
  const result = runWorker(code)
  if (result.type === 'error') throw new Error(result.message)
  return linkCalls(code, result.calls)
}

function apply(code: string, edits: TextEdit[]) {
  return edits.reduceRight(
    (text, { from, to, insert }) => text.slice(0, from) + insert + text.slice(to),
    code,
  )
}

/** Changes properties of the last call in the code. */
function set(code: string, changes: PropertyChanges) {
  const last = link(code).at(-1)!
  if (last.locked) return last.reason
  const edits = setProperties(last, changes)
  return edits && apply(code, edits)
}

function stateOf(code: string, name: string) {
  const last = link(code).at(-1)!
  return last.locked ? last.reason : findProperty(last, name).state
}

const written = (text: string) =>
  // oxlint-disable-next-line no-eval -- the test's own literals
  ({ text, value: (0, eval)(text) }) as PropertyLink

test.each([
  ['"10mm"', 12.54, '"12.5mm"'],
  ['"0.5in"', 38.1, '"1.5in"'],
  ['"500mil"', 13.7, '"539mil"'],
  ["'1 cm'", 11.23, "'1.12 cm'"],
  ['" -1.5mm "', 2, '" 2mm "'],
  ['10', 11.26, '11.3'],
  ['10', -2, '-2'],
  ['-3', 0, '0'],
  ['"0.1mm"', -0.02, '"0mm"'],
  ['"10.25mm"', 10.25, '"10.25mm"'],
  ['"10.25mm"', 10.26, '"10.25mm"'],
])('writes over %s with %d mm as %s', (text, mm, expected) => {
  expect(writeLength(mm, written(text), 'in').text).toBe(expected)
})

test('writes a new length in the given unit and an exact amount as it is', () => {
  expect(writeLength(12.7, undefined, 'in')).toEqual({ text: '"0.5in"', mm: 12.7 })
  expect(writeAmount(10.255, 'mm', written('10'))).toBe('10.255')
  expect(writeAmount(1, 'in', written('10'))).toBe('"1in"')
  expect(writeAmount(0.0000001, 'mm')).toBe('"0mm"')
  expect(writeAmount(100, 'mm')).toBe('"100mm"')
})

test('changes nothing but the given values', () => {
  const code = `// héllo 😀
const ok = scene
  .button({ "x" : "50 mm",  /* why */ y: -5,size: 8 }) // end`
  expect(set(code, { x: '"51 mm"', y: '5' })).toBe(
    code.replace('50 mm', '51 mm').replace('-5', '5'),
  )
})

test.each([
  ['{ x: 1, y: 2 }', { size: '3' }, '{ x: 1, y: 2, size: 3 }'],
  ['{ x: 1, y: 2, }', { size: '3', color: '"red"' }, '{ x: 1, y: 2, size: 3, color: "red", }'],
  ['{}', { x: '1' }, '{ x: 1 }'],
  ['{ x: 1, y: 2 }', { x: null }, '{ y: 2 }'],
  ['{ x: 1, y: 2, }', { y: null }, '{ x: 1, }'],
  ['{ x: 1, y: 2, z: 3 }', { x: null, y: null }, '{ z: 3 }'],
  ['{ x: 1, y: 2, z: 3 }', { y: null, z: null }, '{ x: 1 }'],
  ['{ x: 1, y: 2 }', { x: null, y: null, z: '3' }, '{ z: 3 }'],
  ['{ x: 1, y: 2 }', { y: null, x: '5', z: '3' }, '{ x: 5, z: 3 }'],
  ['{ x: 1 }', { y: null }, '{ x: 1 }'],
])('turns %s with %j into %s', (before, changes, after) => {
  expect(set(`scene.button(${before})`, changes)).toBe(`scene.button(${after})`)
})

test.each([
  ['a call on the first line', 'scene.button({ x: 1 })'],
  ['a function that runs once', 'const add = () => scene.button({ x: 1 }); add()'],
  ['a loop that runs once', 'for (const _ of [1]) scene.button({ x: 1 })'],
  ['another name for scene', 'const s = scene; s.button({ x: 1 })'],
  ['a chained call', 'scene.display({ x: 1 }).draw(() => {})'],
  ['a spread before the value', 'const o = { x: 5 }; scene.button({ ...o, x: 1 })'],
  ['a repeated property', 'scene.button({ x: 9, y: 1, x: 1 })'],
  ['an array', 'scene.button({ x: [1, -2] })'],
  ['an object', 'scene.button({ x: { fg: "red", "bg": "blue" } })'],
])('can change %s', (_name, code) => {
  expect(stateOf(code, 'x')).toBe('plain')
})

test.each([
  ['a calculation', 'scene.button({ x: 1 * 2 })'],
  ['a variable', 'const x = 1; scene.button({ x })'],
  ['a template', 'scene.button({ x: `1mm` })'],
  ['an array with a variable', 'const a = 1; scene.button({ x: [a, 2] })'],
  ['a spread after the value', 'const o = { x: 1 }; scene.button({ x: 1, ...o })'],
  ['only a spread', 'const o = { x: 1 }; scene.button({ ...o })'],
  ['a computed name', 'scene.button({ x: 1, ["x"]: 1 })'],
  ['a getter', 'scene.button({ get x() { return 1 } })'],
])('locks a property with %s', (_name, code) => {
  expect(stateOf(code, 'x')).toBe('locked')
  expect(set(code, { x: '2', y: '2' })).toBeNull()
})

test('can add a property that is not written', () => {
  expect(stateOf('scene.button({ x: 1 })', 'y')).toBe('missing')
  expect(stateOf('const o = {}; scene.button({ ...o })', 'y')).toBe('missing')
})

test('locks calls that cannot be told apart or have no object', () => {
  const code = `for (let i = 0; i < 2; i++) scene.button({ x: 1 })
scene.button({ x: 1 }); const o = {}; scene.button(o)`
  expect(link(code).map((item) => item.locked && item.reason)).toEqual([
    'its call runs more than once',
    'its call runs more than once',
    false,
    'its properties are not written in the call',
  ])
})

test('does not trust a recorded position or value', () => {
  const code = 'scene.button({ x: 1, y: 1 })'
  const props = { x: 2, y: 1 }
  const position = { line: 1, column: 7 }
  const [differs, nowhere, beyond, empty] = linkCalls(code, [
    { method: 'button', props, position },
    { method: 'button', props },
    { method: 'button', props, position: { line: 99, column: 1 } },
    { method: 'button', props: null },
  ])
  expect(!differs.locked && findProperty(differs, 'x').state).toBe('locked')
  expect([nowhere, beyond, empty].every((item) => item.locked)).toBe(true)
})

function add(code: string) {
  const { edit, callFrom } = addCall(code, link(code), 'button', 'x: 1')
  const result = apply(code, [edit])
  expect(result.slice(callFrom)).toMatch(/^scene\.button\(\{ x: 1 \}\)/)
  runWorker(result)
  return result
}

test('adds a part after the last one, before the drawing code', () => {
  expect(
    add('scene.enclosure({}); // box\nconst a = scene.display({});\n\na.draw(() => {});\n'),
  ).toBe(
    'scene.enclosure({}); // box\nconst a = scene.display({});\nconst button1 = scene.button({ x: 1 });\n\na.draw(() => {});\n',
  )
  expect(add('scene.enclosure({}) // box')).toBe(
    'scene.enclosure({}) // box\nconst button1 = scene.button({ x: 1 });',
  )
  expect(add('scene.enclosure({}); /* a\nb */')).toBe(
    'scene.enclosure({});\nconst button1 = scene.button({ x: 1 }); /* a\nb */',
  )
})

test('adds a part to a file without any, under a free name', () => {
  expect(add('')).toBe('const button1 = scene.button({ x: 1 });\n')
  expect(add('// controls-prototyping v1\nlet button1\n')).toBe(
    '// controls-prototyping v1\nlet button1\nconst button2 = scene.button({ x: 1 });\n',
  )
})

function remove(code: string) {
  const { from } = link(code).at(-1)!
  const result = deleteCall(code, from!)
  return 'reason' in result ? result.reason : apply(code, result.edits)
}

test.each([
  ['a;\n'.replace('a', 'scene.button({})') + 'let b;', 'let b;'],
  ['let a;\n  const ok = scene.button({}); // the button\nlet b;', 'let a;\nlet b;'],
  ['let a; scene.button({}); let b;', 'let a;  let b;'],
  ['const d = scene.display({});\nlet t = 1;\nd.draw((x) => {\n  t;\n});\n', 'let t = 1;\n'],
  ['scene.display({}).draw(() => {});\nlet b;', 'let b;'],
  ['const e = scene.encoder({}); const o = { e: 1 }; o.e;', ' const o = { e: 1 }; o.e;'],
  ['function f() {\n  scene.button({});\n}\nf();', 'function f() {\n}\nf();'],
])('deletes the part from %j', (before, after) => {
  expect(remove(before)).toBe(after)
})

test.each([
  ['const ok = scene.button({});\nconst all = [ok];', '"ok" is also used on line 2'],
  ['const ok = scene.button({});\nif (ok) ok.onPress(() => {});', '"ok" is also used on line 2'],
  ['const d = scene.display({}), b = 1;', 'its call is part of a larger statement'],
  ['if (true) scene.button({});', 'its call is part of a larger statement'],
  ['const list = [scene.button({})];', 'its call is part of a larger statement'],
])('does not delete the part from %j', (code, reason) => {
  expect(remove(code)).toBe(reason)
})

test('adds a text without a variable, and deletes it again', () => {
  const code = 'scene.enclosure({});\n'
  const { edit, callFrom } = addCall(code, link(code), 'text', 'x: 1')
  const result = apply(code, [edit])
  expect(result).toBe('scene.enclosure({});\nscene.text({ x: 1 });\n')
  expect(link(result)[1]).toMatchObject({ from: callFrom })
  const deleted = deleteCall(result, callFrom)
  expect('edits' in deleted && apply(result, deleted.edits)).toBe(code)
})
