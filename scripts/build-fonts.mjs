// Turns pixel fonts (outlines on a pixel grid) into the bitmaps in src/runner/fonts.json.
// Run with `npm run fonts` after changing anything here.
import { readFileSync, writeFileSync } from 'node:fs'
import opentype from 'opentype.js'

const FONTS = {
  small: { source: 'tiny5', pixel: 128, ascent: 7, descent: 2 },
  // The accents and some symbols of this font are not on its pixel grid, so they are drawn here.
  medium: {
    source: 'pixelify-sans',
    pixel: 1000 / 11,
    left: 60,
    ascent: 10,
    descent: 3,
    capHeight: 7,
    xHeight: 5,
  },
  large: { source: 'jersey-15', pixel: 50, ascent: 21, descent: 6 },
}

const range = (from, to) =>
  Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i))
const CHARACTERS = [
  ...range(0x20, 0x7e),
  ...range(0xa0, 0x17f),
  ...'–—‘’‚“”„†•…‰€™←↑→↓−≈≤≥Ω',
].filter((character) => character !== '\u00ad')

const MARKS = {
  '\u0300': ['# ', ' #'],
  '\u0301': [' #', '# '],
  '\u0302': [' # ', '# #'],
  '\u0303': [' # #', '# # '],
  '\u0304': ['###'],
  '\u0306': ['# #', ' # '],
  '\u0307': ['#'],
  '\u0308': ['# #'],
  '\u030a': [' # ', '# #', ' # '],
  '\u030b': [' # #', '# # '],
  '\u030c': ['# #', ' # '],
}
/** Also off the grid; they hang from the height of a capital. */
const SYMBOLS = {
  '°': [' # ', '# #', ' # '],
  '¹': [' #', '##', ' #', ' #'],
  '²': ['## ', '  #', ' # ', '###'],
  '³': ['###', ' ##', '  #', '## '],
}
/** Tall letters whose caron is written as an apostrophe. */
const APOSTROPHE = { ď: 'd', ť: 't', ľ: 'l', Ľ: 'L' }

const isLit = (rows, x, y) => rows[y]?.[x] === '#'

function segments(commands) {
  const result = []
  let start, last
  for (const command of commands) {
    if (command.type === 'M') start = last = command
    else {
      const next = command.type === 'Z' ? start : command
      result.push([last.x, last.y, next.x, next.y])
      last = next
    }
  }
  return result
}

/** Nonzero winding rule at one point. */
function isInside(lines, x, y) {
  let winding = 0
  for (const [x1, y1, x2, y2] of lines) {
    if (y1 <= y === y2 <= y) continue
    if (x1 + ((y - y1) / (y2 - y1)) * (x2 - x1) > x) winding += y2 > y1 ? 1 : -1
  }
  return winding !== 0
}

function outlineRows(glyph, { pixel, left = 0, ascent, descent }) {
  const lines = segments(glyph.path.commands)
  const width = Math.max(1, Math.round(glyph.advanceWidth / pixel))
  // Slightly off the centre, so that a sample never falls exactly on a corner.
  const at = (x, y) =>
    isInside(lines, left + (x + 0.501) * pixel, (ascent - y - 0.501) * pixel) ? '#' : ' '
  const height = ascent + descent
  for (let y = 0; y < height; y++) {
    for (const x of [-2, -1, width, width + 1]) {
      if (at(x, y) === '#') console.warn(`  ${glyph.name} is cut off at column ${x}, row ${y}`)
    }
  }
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => at(x, y)).join(''),
  )
}

function put(rows, mark, left, top) {
  return rows.map((row, y) =>
    [...row].map((cell, x) => (isLit(mark, x - left, y - top) ? '#' : cell)).join(''),
  )
}

/** Width without the empty columns on the right. */
const inkWidth = (rows) => Math.max(0, ...rows.map((row) => row.trimEnd().length))

function handDrawnRows(character, find, font) {
  const symbol = SYMBOLS[character]
  if (symbol) {
    const empty = ' '.repeat(symbol[0].length + 1)
    const rows = Array(font.ascent + font.descent).fill(empty)
    return put(rows, symbol, 0, font.ascent - font.capHeight)
  }
  const plain = APOSTROPHE[character]
  if (plain) {
    const rows = find(plain).map((row) => row.trimEnd().padEnd(inkWidth(find(plain)) + 3))
    return put(rows, ['#', '#'], inkWidth(rows) + 1, font.ascent - font.capHeight)
  }
  const [letter, mark, ...rest] = character.normalize('NFD')
  if (!MARKS[mark] || rest.length > 0) return null
  const base = find({ i: 'ı', j: 'ȷ' }[letter] ?? letter)
  if (!base) return null
  const pattern = MARKS[mark]
  // A letter narrower than its mark is made wider.
  const extra = Math.max(0, pattern[0].length - inkWidth(base))
  const before = ' '.repeat(Math.floor(extra / 2))
  const after = ' '.repeat(extra - before.length)
  const rows = base.map((row) => before + row + after)
  const top = base.findIndex((row) => row.includes('#'))
  const left = Math.floor((inkWidth(rows) + before.length - pattern[0].length) / 2)
  const gap = pattern.length === 3 ? 0 : 1
  return put(rows, pattern, Math.max(0, left), Math.max(0, top - gap - pattern.length))
}

function build(name, font) {
  const sources = ['latin', 'latin-ext'].map((subset) => {
    const file = `../node_modules/@fontsource/${font.source}/files/${font.source}-${subset}-400-normal.woff`
    const { buffer, byteOffset, length } = readFileSync(new URL(file, import.meta.url))
    return opentype.parse(buffer.slice(byteOffset, byteOffset + length))
  })
  const find = (character) => {
    const source = sources.find((candidate) => candidate.charToGlyphIndex(character) > 0)
    return source ? outlineRows(source.charToGlyph(character), font) : null
  }

  const glyphs = {}
  const missing = []
  for (const character of CHARACTERS) {
    const rows = (font.capHeight && handDrawnRows(character, find, font)) || find(character)
    if (!rows) {
      missing.push(character)
      continue
    }
    // The width, then each row as a number whose highest bit is the leftmost pixel.
    const bits = rows.map((row) => parseInt(row.replaceAll('#', '1').replaceAll(' ', '0'), 2))
    while (bits.at(-1) === 0) bits.pop()
    glyphs[character] = [rows[0].length, ...bits]
  }
  console.log(`${name}: ${Object.keys(glyphs).length} characters, without ${missing.join('')}`)
  return { height: font.ascent + font.descent, glyphs }
}

/** Fills in the characters that a font lacks from one of half the size. */
function addDoubled(font, ascent, smaller, smallerAscent) {
  const double = (row) => parseInt([...row.toString(2)].map((bit) => bit + bit).join(''), 2)
  const padding = Array(ascent - 2 * smallerAscent).fill(0)
  for (const [character, [width, ...rows]] of Object.entries(smaller.glyphs)) {
    font.glyphs[character] ??= [
      width * 2,
      ...padding,
      ...rows.map(double).flatMap((row) => [row, row]),
    ]
  }
}

const fonts = Object.fromEntries(
  Object.entries(FONTS).map(([name, font]) => [name, build(name, font)]),
)
addDoubled(fonts.large, FONTS.large.ascent, fonts.medium, FONTS.medium.ascent)
writeFileSync(new URL('../src/runner/fonts.json', import.meta.url), `${JSON.stringify(fonts)}\n`)
