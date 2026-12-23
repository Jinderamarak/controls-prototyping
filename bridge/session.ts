import { existsSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Problem } from '../src/scene/types.ts'
import { startPageServer, type PageServer } from './pageServer.ts'
import { formatLink, type PageMessage } from './protocol.ts'
import { openSceneFile, type SceneFile } from './sceneFile.ts'

const CHECK_TIMEOUT_MS = 15_000

export const NEW_SCENE = `// controls-prototyping v1
scene.enclosure({ width: "90mm", height: "50mm", radius: "4mm", color: "#222" });
`

export type CheckResult =
  | { state: 'checked'; problems: Problem[] }
  | { state: 'no-file' }
  | { state: 'no-page'; link: string }
  /** The page did not run the file's text in time, for example because the user is typing. */
  | { state: 'timeout'; link: string }

interface Options {
  /** The app's address; the page is opened there. */
  app: string
  firstPort?: number
  checkTimeoutMs?: number
}

/** The open scene file, the page that shows it, and what the page found. */
export function createSession({ app, firstPort, checkTimeoutMs = CHECK_TIMEOUT_MS }: Options) {
  const origin = new URL(app).origin
  let server: PageServer | null = null
  let file: SceneFile | null = null
  let lastCheck: { text: string; problems: Problem[] } | null = null
  const waiting = new Set<() => void>()

  const sendFile = (text: string | null) => {
    if (!file) return
    if (text === null) server?.send({ type: 'failed', message: 'The file cannot be read' })
    else server?.send({ type: 'file', path: file.path, text })
  }

  const onMessage = (message: PageMessage) => {
    if (!file) return
    if (message.type === 'checked') {
      lastCheck = { text: message.text, problems: message.problems }
      for (const wake of waiting) wake()
      return
    }
    try {
      const result = file.save(message.base, message.text)
      if (result.saved) server?.send({ type: 'saved', text: message.text })
      else sendFile(result.text)
    } catch (error) {
      server?.send({ type: 'failed', message: `Not saved: ${(error as Error).message}` })
    }
  }

  const link = () => {
    const url = new URL(app)
    url.hash = formatLink(server!.port, server!.token)
    return url.toString()
  }

  return {
    /** Starts serving the page on first use; a second file replaces the first. */
    async open(path: string): Promise<{ path: string; link: string; created: boolean }> {
      const absolute = resolve(path)
      const created = !existsSync(absolute)
      if (created) writeFileSync(absolute, NEW_SCENE, 'utf8')
      server ??= await startPageServer({
        origin,
        firstPort,
        onMessage,
        onConnect: () => sendFile(file?.refresh() ?? null),
      })
      if (file?.path !== absolute) lastCheck = null
      file?.dispose()
      file = openSceneFile(absolute, sendFile)
      sendFile(file.refresh())
      return { path: absolute, link: link(), created }
    },

    /** Waits until the page has run the text that is on disk now. */
    async check(): Promise<CheckResult> {
      if (!file || !server) return { state: 'no-file' }
      const text = file.refresh()
      if (text === null) return { state: 'no-file' }
      const isDone = () => lastCheck?.text === text
      if (isDone()) return { state: 'checked', problems: lastCheck!.problems }
      if (!server.isConnected) return { state: 'no-page', link: link() }

      await new Promise<void>((done) => {
        const finish = () => {
          clearTimeout(timer)
          waiting.delete(wake)
          done()
        }
        const wake = () => {
          if (isDone()) finish()
        }
        const timer = setTimeout(finish, checkTimeoutMs)
        waiting.add(wake)
      })
      if (isDone()) return { state: 'checked', problems: lastCheck!.problems }
      return server.isConnected
        ? { state: 'timeout', link: link() }
        : { state: 'no-page', link: link() }
    },

    get path() {
      return file?.path ?? null
    },

    async close() {
      file?.dispose()
      file = null
      await server?.close()
      server = null
    },
  }
}

export type Session = ReturnType<typeof createSession>
