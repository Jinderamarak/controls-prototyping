import { expect, test } from 'vitest'
import { turnBetween, wheelSteps } from './turning.ts'

test.each([
  [-100, 1],
  [100, -1],
  [-99, 1],
  [80, -1],
  [-125, 1],
  [300, -3],
])('a notch of %d turns by %d', (distance, steps) => {
  expect(wheelSteps(distance, 0)).toEqual({ steps, rest: 0 })
})

test('small scrolls of a touchpad add up', () => {
  const first = wheelSteps(-30, 0)
  expect(first).toEqual({ steps: 0, rest: 30 })
  expect(wheelSteps(-30, first.rest)).toEqual({ steps: 1, rest: 20 })
})

test('turning is clockwise on the screen, across any direction', () => {
  expect(turnBetween({ x: 0, y: -1 }, { x: 1, y: 0 })).toBeCloseTo(90)
  expect(turnBetween({ x: -1, y: 0.1 }, { x: -1, y: -0.1 })).toBeCloseTo(11.42)
})
