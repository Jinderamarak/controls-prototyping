import { expect, test } from 'vitest'
import type { IconBitmaps } from './sandbox.ts'
import { runWorker } from './runWorker.testing.ts'

function run(body: string, width: number, height: number, icons?: IconBitmaps) {
  return runWorker(
    `scene.display({ resolution: [${width}, ${height}] }).draw((d) => {\n${body}\n})`,
    icons,
  )
}

/** Draws on a small display and returns its rows, `#` for a lit pixel. */
function draw(body: string, width = 7, height = 5, icons?: IconBitmaps) {
  const result = run(body, width, height, icons)
  if (result.type === 'error') throw new Error(result.message)
  if (result.drawError) throw new Error(result.drawError.message)
  const pixels = result.calls[0].pixels as Uint8Array
  return Array.from({ length: height }, (_, y) =>
    Array.from(pixels.slice(y * width, (y + 1) * width), (bit) => (bit ? '#' : '.')).join(''),
  )
}

test('draws lines with both ends included', () => {
  expect(draw('d.line(0, 0, d.width - 1, 0); d.line(4, 4, 0, 2); d.pixel(6, 4)')).toEqual([
    '#######',
    '.......',
    '##.....',
    '..##...',
    '....#.#',
  ])
})

test('draws rectangles', () => {
  const body = 'd.rectangle(0, 0, 4, 4); d.filledRectangle(5, 1, 2, 3); d.rectangle(1, 1, 0, 9)'
  expect(draw(body)).toEqual(['####...', '#..#.##', '#..#.##', '####.##', '.......'])
})

test('draws circles around the centre', () => {
  expect(draw('d.circle(3, 2, 2)')).toEqual(['..###..', '.#...#.', '.#...#.', '.#...#.', '..###..'])
  expect(draw('d.filledCircle(3, 2, 2); d.pixel(3, 2, { color: "off" })')).toEqual([
    '..###..',
    '.#####.',
    '.##.##.',
    '.#####.',
    '..###..',
  ])
  expect(draw('d.circle(3, 2, 0)')[2]).toBe('...#...')
})

test('cuts off what is outside and rounds coordinates', () => {
  expect(draw('d.filledRectangle(-5, 3.6, 100, 100)')).toEqual([
    ...Array(4).fill('.......'),
    '#######',
  ])
  expect(draw('d.line(-3, -3, 3, 3); d.circle(100, 100, 5)')[3]).toBe('...#...')
})

test('writes text with its top at y', () => {
  expect(draw('d.text(0, 0, "Hi", { font: "small" })', 8, 9)).toEqual([
    '........',
    '.....#..',
    '#..#....',
    '#..#.#..',
    '####.#..',
    '#..#.#..',
    '#..#.#..',
    '........',
    '........',
  ])
})

test('aligns text by its visible width', () => {
  const columns = (align: string) => {
    const rows = draw(`d.text(10, 0, "H", { font: "small", align: "${align}" })`, 20, 9)
    return [rows[2].indexOf('#'), rows[2].lastIndexOf('#')]
  }
  expect(columns('left')).toEqual([10, 13])
  expect(columns('center')).toEqual([8, 11])
  expect(columns('right')).toEqual([6, 9])
})

test('has Czech letters and units in all fonts, and a box for the rest', () => {
  const box = (font: string) => draw(`d.text(0, 0, "\\u4e2d", { font: "${font}" })`, 30, 27).join()
  for (const font of ['small', 'medium', 'large']) {
    for (const character of 'ěščřžýáíéúůďťňóĚŠČŘŽÝÁÍÉÚŮĎŤŇÓ°%€²³µ±–…') {
      const drawn = draw(`d.text(0, 0, "${character}", { font: "${font}" })`, 30, 27).join()
      expect(drawn, `${character} in ${font}`).toContain('#')
      expect(drawn, `${character} in ${font}`).not.toBe(box(font))
    }
  }
})

test('writes a decomposed letter like a composed one', () => {
  expect(draw('d.text(0, 0, "e\\u030c")', 9, 13)).toEqual(draw('d.text(0, 0, "ě")', 9, 13))
})

test('uses the variables as they are after the whole file has run', () => {
  const result = runWorker(`let x = 0
scene.display({ preset: "oled-0.91" }).draw((d) => d.pixel(x, 0))
x = 5`)
  const [call] = result.type === 'done' ? result.calls : []
  const pixels = call.pixels as Uint8Array
  expect(pixels).toHaveLength(128 * 32)
  expect(pixels.indexOf(1)).toBe(5)
})

test('asks for icons it does not have, once each', () => {
  const body =
    'for (let i = 0; i < 2; i++) d.icon(i, 0, "mdi:home", { size: 2 }); d.icon(0, 0, "x")'
  expect(run(body, 7, 5)).toMatchObject({
    missingIcons: [
      { name: 'mdi:home', size: 2, position: { line: 2 } },
      { name: 'x', size: 24, position: { line: 2 } },
    ],
  })
  const icons = new Map([['mdi:home@2', Uint8Array.of(1, 0, 1, 1)]])
  expect(draw('d.icon(1, 0, "mdi:home", { size: 2 })', 4, 2, icons)).toEqual(['.#..', '.##.'])
})

test.each([
  ['d.text(0, 0)', 'needs a string or a number'],
  ['d.text("1", 0, "a")', 'needs a number for x'],
  ['d.pixel(0)', 'needs a number for y'],
  ['d.text(0, 0, "a", "small")', 'options must be an object'],
  ['d.text(0, 0, "a", { font: "tiny" })', 'font must be one of "medium", "small", "large"'],
  ['d.line(0, 0, 1, 1, { colour: "on" })', 'no option "colour"; it has color'],
  ['d.circle(0, 0, -1)', 'radius must not be negative'],
  ['d.icon(0, 0, "mdi:home", { size: 0 })', 'size must be a whole number'],
  ['d.triangle()', 'd.triangle is not a function'],
])('reports %s at its line', (body, message) => {
  expect(run(`\n${body}`, 7, 5)).toMatchObject({
    type: 'done',
    drawError: { message: expect.stringContaining(message), position: { line: 3 } },
  })
})

test('refuses an async callback', () => {
  const code = 'scene.display({ resolution: [1, 1] }).draw(async () => {})'
  expect(runWorker(code)).toMatchObject({
    drawError: { message: expect.stringContaining('must not be async') },
  })
})

test('does not draw on a display with a wrong resolution', () => {
  for (const props of ['{}', '{ resolution: [1e9, 1] }', '{ preset: "x" }', 'null']) {
    const result = runWorker(`scene.display(${props}).draw(() => { throw 1 })`)
    expect(result).toMatchObject({ type: 'done', drawError: undefined })
  }
})
