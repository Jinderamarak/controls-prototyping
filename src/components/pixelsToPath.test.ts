import { expect, test } from 'vitest'
import { pixelsToPath } from './pixelsToPath.ts'

test('makes one rectangle per run and never joins two rows', () => {
  const pixels = Uint8Array.of(0, 1, 1, 1, 0, 1)
  expect(pixelsToPath(pixels, 3)).toBe('M1 0h2v1h-2zM0 1h1v1h-1zM2 1h1v1h-1z')
})

test('is empty for a dark display', () => {
  expect(pixelsToPath(new Uint8Array(6), 3)).toBe('')
})
