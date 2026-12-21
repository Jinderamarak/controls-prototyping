import { expect, test } from 'vitest'
import { difference } from './difference.ts'

const apply = (text: string, edit: ReturnType<typeof difference>) =>
  edit ? text.slice(0, edit.from) + edit.insert + text.slice(edit.to) : text

test.each([
  ['abc', 'abc'],
  ['x: "10mm"', 'x: "12mm"'],
  ['aaa', 'aaaa'],
  ['abcabc', 'abc'],
  ['', 'new'],
  ['old', ''],
])('turns %j into %j', (before, after) => {
  expect(apply(before, difference(before, after))).toBe(after)
})

test('replaces only the part that differs', () => {
  expect(difference('x: "10mm", y: 5', 'x: "12mm", y: 5')).toEqual({ from: 5, to: 6, insert: '2' })
})
