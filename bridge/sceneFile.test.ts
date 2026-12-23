import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { openSceneFile, type SceneFile } from './sceneFile.ts'

let folder: string
let file: SceneFile | undefined

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'controls-prototyping-'))
})
afterEach(() => {
  file?.dispose()
  rmSync(folder, { recursive: true, force: true })
})

test('gives LF text and keeps CRLF and the byte order mark when writing', () => {
  const path = join(folder, 'scene.js')
  writeFileSync(path, '\uFEFFa\r\nb\r\n')
  file = openSceneFile(path, () => {})

  expect(file.refresh()).toBe('a\nb\n')
  expect(file.save('a\nb\n', 'a\nc\n')).toEqual({ saved: true })
  expect(readFileSync(path, 'utf8')).toBe('\uFEFFa\r\nc\r\n')
})

test('refuses a save based on text that is no longer on disk', () => {
  const path = join(folder, 'scene.js')
  writeFileSync(path, 'old\n')
  file = openSceneFile(path, () => {})
  writeFileSync(path, 'agent\n')

  expect(file.save('old\n', 'page\n')).toEqual({ saved: false, text: 'agent\n' })
  expect(readFileSync(path, 'utf8')).toBe('agent\n')
})

test('reports changes by others but not its own writes', async () => {
  const path = join(folder, 'scene.js')
  writeFileSync(path, 'one\n')
  const onChange = vi.fn()
  file = openSceneFile(path, onChange)

  file.save('one\n', 'two\n')
  expect(file.refresh()).toBe('two\n')
  expect(onChange).not.toHaveBeenCalled()

  writeFileSync(path, 'three\n')
  await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith('three\n'), { timeout: 2000 })
  expect(onChange).toHaveBeenCalledTimes(1)
})

test('reports a file that cannot be read as null', () => {
  const path = join(folder, 'scene.js')
  writeFileSync(path, 'x\n')
  const onChange = vi.fn()
  file = openSceneFile(path, onChange)
  rmSync(path)

  expect(file.refresh()).toBeNull()
  expect(onChange).toHaveBeenCalledWith(null)
  expect(file.save('x\n', 'y\n')).toEqual({ saved: false, text: null })
})
