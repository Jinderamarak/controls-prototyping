import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import WebSocket from 'ws'
import { parseLink, readBridgeMessage, type BridgeMessage, type PageMessage } from './protocol.ts'
import { NEW_SCENE, createSession, type Session } from './session.ts'

const APP = 'http://localhost:5173/'
const ORIGIN = 'http://localhost:5173'

let folder: string
let session: Session
const sockets: WebSocket[] = []

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'controls-prototyping-'))
  // Away from the default port, so that a running bridge does not get in the way.
  session = createSession({
    app: APP,
    firstPort: 14747 + Math.floor(Math.random() * 1000),
    checkTimeoutMs: 500,
  })
})
afterEach(async () => {
  for (const socket of sockets) socket.terminate()
  sockets.length = 0
  await session.close()
  rmSync(folder, { recursive: true, force: true })
})

/** A page that records what the bridge sends it. */
async function connect(
  link: string,
  { origin = ORIGIN, token }: { origin?: string; token?: string } = {},
) {
  const address = parseLink(new URL(link).hash)!
  const socket = new WebSocket(`ws://127.0.0.1:${address.port}/?token=${token ?? address.token}`, {
    origin,
  })
  sockets.push(socket)
  const received: BridgeMessage[] = []
  socket.on('message', (data) => {
    const message = readBridgeMessage(data.toString())
    if (message) received.push(message)
  })
  await new Promise<void>((resolve, reject) => {
    socket.once('open', () => resolve())
    socket.once('error', reject)
  })
  const next = async (count: number) => {
    const deadline = Date.now() + 2000
    while (received.length < count && Date.now() < deadline)
      await new Promise((r) => setTimeout(r, 10))
    return received[count - 1]
  }
  const send = (message: PageMessage) => socket.send(JSON.stringify(message))
  return { socket, received, next, send }
}

test('creates a missing file and sends it to the page', async () => {
  const path = join(folder, 'new.js')
  const { link, created } = await session.open(path)

  expect(created).toBe(true)
  expect(link.startsWith(`${APP}#bridge=`)).toBe(true)
  const page = await connect(link)
  expect(await page.next(1)).toEqual({ type: 'file', path, text: NEW_SCENE })
})

test('refuses pages from another origin or without the token', async () => {
  const { link } = await session.open(join(folder, 'scene.js'))

  await expect(connect(link, { origin: 'https://example.com' })).rejects.toThrow()
  await expect(connect(link, { token: 'x'.repeat(24) })).rejects.toThrow()
  await expect(connect(link)).resolves.toBeDefined()
})

test('writes saves from the page, and sends the disk text when it changed meanwhile', async () => {
  const path = join(folder, 'scene.js')
  writeFileSync(path, 'one\n')
  const page = await connect((await session.open(path)).link)
  await page.next(1)

  page.send({ type: 'save', base: 'one\n', text: 'two\n' })
  expect(await page.next(2)).toEqual({ type: 'saved', text: 'two\n' })
  expect(readFileSync(path, 'utf8')).toBe('two\n')

  writeFileSync(path, 'agent\n')
  page.send({ type: 'save', base: 'two\n', text: 'page\n' })
  const messages = [await page.next(3), await page.next(4)]
  expect(messages).toContainEqual({ type: 'file', path, text: 'agent\n' })
  expect(readFileSync(path, 'utf8')).toBe('agent\n')
})

test('a check waits for the page to run the text on disk', async () => {
  const path = join(folder, 'scene.js')
  writeFileSync(path, 'one\n')
  const { link } = await session.open(path)

  expect(await session.check()).toEqual({ state: 'no-page', link })

  const page = await connect(link)
  await page.next(1)
  const checking = session.check()
  const problems = [
    { severity: 'error' as const, message: 'Bad', position: { line: 1, column: 1 } },
  ]
  page.send({ type: 'checked', text: 'other\n', problems: [] })
  page.send({ type: 'checked', text: 'one\n', problems })
  expect(await checking).toEqual({ state: 'checked', problems })

  writeFileSync(path, 'two\n')
  expect(await session.check()).toEqual({ state: 'timeout', link })
})

test('a newer page replaces the older one', async () => {
  const { link } = await session.open(join(folder, 'scene.js'))
  const first = await connect(link)
  const closed = new Promise<number>((resolve) => first.socket.once('close', resolve))
  await connect(link)

  expect(await closed).toBe(4000)
})
