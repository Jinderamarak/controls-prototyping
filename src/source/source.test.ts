import { expect, test } from 'vitest'
import { runWorker } from '../runner/runWorker.testing.ts'
import { moveLength, readLengthLiteral } from './lengthLiteral.ts'
import { linkCalls } from './linkCalls.ts'

function link(code: string) {
  const result = runWorker(code)
  if (result.type === 'error') throw new Error(result.message)
  return linkCalls(code, result.calls)
}

/** Moves the only part in the code and returns the new code. */
function move(code: string, dx: number, dy: number) {
  const [placement] = link(code)
  if (placement.locked) return placement.reason
  const x = moveLength(placement.x, dx)
  const y = moveLength(placement.y, dy)
  return [x, y]
    .sort((a, b) => b.from - a.from)
    .reduce(
      (text, { from, to, text: insert }) => text.slice(0, from) + insert + text.slice(to),
      code,
    )
}

test.each([
  ['"10mm"', 2.54, '"12.5mm"'],
  ['"0.5in"', 25.4, '"1.5in"'],
  ['"500mil"', 1, '"539mil"'],
  ["'1 cm'", 1.23, "'1.12 cm'"],
  ['10', 1.26, '11.3'],
  ['10', -12, '-2'],
  ['-3', 3, '0'],
  ['"0.1mm"', -0.12, '"0mm"'],
  ['"10.25mm"', 0, '"10.25mm"'],
  ['"10.25mm"', 0.01, '"10.25mm"'],
])('moves %s by %d mm to %s', (text, delta, expected) => {
  // oxlint-disable-next-line no-eval -- the test's own literals
  const literal = readLengthLiteral(text, (0, eval)(text), 0)!
  expect(moveLength(literal, delta).text).toBe(expected)
})

test('changes nothing but the two values', () => {
  const code = `// héllo 😀
const ok = scene
  .button({ "x" : "50 mm",  /* why */ y: -5,size: 8 }) // end`
  expect(move(code, 1.5, 10)).toBe(code.replace('50 mm', '51.5 mm').replace('-5', '5'))
})

test.each([
  ['a call on the first line', 'scene.button({ x: 1, y: 1 })'],
  ['a function that runs once', 'const add = () => scene.button({ x: 1, y: 1 }); add()'],
  ['a loop that runs once', 'for (const _ of [1]) scene.button({ x: 1, y: 1 })'],
  ['another name for scene', 'const s = scene; s.button({ x: 1, y: 1 })'],
  ['a chained call', 'scene.display({ x: 1, y: 1 }).draw(() => {})'],
  ['a spread before the values', 'const o = { x: 5 }; scene.button({ ...o, x: 1, y: 1 })'],
  ['a repeated property', 'scene.button({ x: 9, y: 1, x: 1 })'],
])('can move %s', (_name, code) => {
  expect(link(code)).toMatchObject([{ locked: false, x: { mm: 1 }, y: { mm: 1 } }])
})

test.each([
  ['a calculation', 'scene.button({ x: 1 * 2, y: 1 })'],
  ['a variable', 'const x = 1; scene.button({ x, y: 1 })'],
  ['a template', 'scene.button({ x: `1mm`, y: 1 })'],
  ['escapes', String.raw`scene.button({ x: "\x31mm", y: 1 })`],
  ['a separate object', 'const o = { x: 1, y: 1 }; scene.button(o)'],
  ['a spread after the values', 'const o = { x: 1 }; scene.button({ x: 1, y: 1, ...o })'],
  ['a computed name', 'scene.button({ x: 1, y: 1, ["x"]: 1 })'],
])('locks a position with %s', (_name, code) => {
  expect(link(code)).toEqual([{ locked: true, reason: 'its position is not a plain value' }])
})

test('locks only the parts whose call runs more than once', () => {
  const code = `for (let i = 0; i < 2; i++) scene.button({ x: 1, y: 1 })
scene.button({ x: 1, y: 1 }); scene.button({ x: 2, y: 2 })`
  expect(link(code)).toMatchObject([
    { locked: true, reason: 'its call runs more than once' },
    { locked: true, reason: 'its call runs more than once' },
    { locked: false, x: { mm: 1 } },
    { locked: false, x: { mm: 2 } },
  ])
})

test('does not trust a recorded position or value', () => {
  const code = 'scene.button({ x: 1, y: 1 })'
  const props = { x: 2, y: 1 }
  const position = { line: 1, column: 7 }
  expect(linkCalls(code, [{ method: 'button', props, position }])[0].locked).toBe(true)
  expect(linkCalls(code, [{ method: 'button', props }])[0].locked).toBe(true)
  const beyond = { line: 99, column: 1 }
  expect(linkCalls(code, [{ method: 'button', props, position: beyond }])[0].locked).toBe(true)
  expect(linkCalls(code, [{ method: 'button', props: null, position }])[0].locked).toBe(true)
})
