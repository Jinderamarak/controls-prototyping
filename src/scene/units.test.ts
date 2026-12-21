import { expect, test } from 'vitest'
import { parseLength } from './units.ts'

test.each([
  ['10mm', 10],
  ['10 mm', 10],
  ['1cm', 10],
  ['0.5in', 12.7],
  ['.5in', 12.7],
  ['500mil', 12.7],
  ['-3mm', -3],
  [10, 10],
])('%j is %d mm', (value, mm) => {
  expect(parseLength(value)).toBeCloseTo(mm)
})

test.each(['10mm5', '10', 'mm', '', '10px', '1e3mm', NaN, Infinity, null, undefined, [10]])(
  '%j is not a length',
  (value) => {
    expect(parseLength(value)).toBeNull()
  },
)
