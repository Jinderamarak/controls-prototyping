import { expect, test } from 'vitest'
import { IconLibrary } from './iconLibrary.ts'

const createLibrary = () =>
  new IconLibrary(undefined, (path, size) => Uint8Array.of(path.length > 0 ? 1 : 0, size))

test('knows nothing about icons until loaded', async () => {
  const library = createLibrary()
  const icons = [{ name: 'mdi:nonsense', size: 24 }]
  expect(library.isLoaded).toBe(false)
  expect(library.add(icons)).toBe(false)
  expect(library.check(icons)).toEqual([])
  await library.load()
  expect(library.isLoaded).toBe(true)
  expect(library.check(icons)).toHaveLength(1)
})

test('finds icons by their ESPHome names', async () => {
  const library = createLibrary()
  await library.load()
  const names = ['mdi:thermometer', 'mdi:arrow-up-bold', 'mdi:numeric-1-box', 'mdi:wifi-strength-1']
  expect(library.add(names.map((name) => ({ name, size: 16 })))).toBe(true)
  expect([...library.bitmaps.keys()]).toEqual(names.map((name) => `${name}@16`))
  expect(library.bitmaps.get('mdi:thermometer@16')).toEqual(Uint8Array.of(1, 16))
})

test.each([
  ['mdi:thermometr', 'did you mean "mdi:thermometer"?'],
  ['mdi:wifi-strenght-1', 'did you mean "mdi:wifi-strength-1"?'],
  ['thermometer', 'did you mean "mdi:thermometer"?'],
  ['some picture', 'names look like "mdi:thermometer"'],
  ['mdi:default', 'Unknown icon'],
])('reports the unknown icon %s', async (name, hint) => {
  const library = createLibrary()
  await library.load()
  const position = { line: 2, column: 5 }
  expect(library.add([{ name, size: 24 }])).toBe(false)
  expect(library.check([{ name, size: 24, position }])).toEqual([
    { severity: 'error', message: expect.stringContaining(hint), position },
  ])
})
