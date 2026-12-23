import { expect, test } from 'vitest'
import { isLoopback, nextStep, queryLocalAccess } from './localAccess.ts'

const HOSTED = 'jinderamarak.github.io'

/** A browser that knows only these permissions. */
const browser = (states: Record<string, PermissionState>) => ({
  query: async ({ name }: { name: string }) => {
    if (!(name in states)) throw new TypeError(`Unknown permission ${name}`)
    return { state: states[name] } as PermissionStatus
  },
})

test('the newer permission name is preferred over the older one', async () => {
  const both = browser({ 'loopback-network': 'granted', 'local-network-access': 'prompt' })
  expect((await queryLocalAccess(HOSTED, both))?.state).toBe('granted')
  const older = browser({ 'local-network-access': 'prompt' })
  expect((await queryLocalAccess(HOSTED, older))?.state).toBe('prompt')
})

test('a browser without the permission is not asked for it', async () => {
  expect(await queryLocalAccess(HOSTED, browser({}))).toBeNull()
})

test('a page from this computer does not need the permission', async () => {
  const denied = browser({ 'loopback-network': 'denied' })
  expect(await queryLocalAccess('localhost', denied)).toBeNull()
  expect(['app.localhost', '127.0.0.1', '[::1]'].every(isLoopback)).toBe(true)
  expect(['localhost.example.com', '127.0.0.1.example.com', HOSTED].some(isLoopback)).toBe(false)
})

test.each([
  ['granted', false, 'connect'],
  [null, false, 'connect'],
  ['prompt', false, 'ask'],
  ['denied', false, 'blocked'],
  ['granted', true, 'unreachable'],
  [null, true, 'unreachable'],
  ['prompt', true, 'blocked'],
  ['denied', true, 'blocked'],
] as const)('permission %s, failed %s: %s', (permission, hasFailed, step) => {
  expect(nextStep(permission, hasFailed)).toBe(step)
})
