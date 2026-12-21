import frameSource from './frame.js?raw'
import { readLiveMessage, readRunResult, type LiveMessage, type RunResult } from './result.ts'
import { WORKER_SOURCE } from './workerSource.ts'

/**
 * No network at all: the policy also applies to the worker, because a blob worker inherits it.
 * Together with the opaque origin of a sandboxed iframe, a project file can reach neither the page
 * nor its storage.
 */
const POLICY = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; worker-src blob:"

const inlineString = (text: string) => JSON.stringify(text).replaceAll('<', '\\u003c')

const FRAME_HTML = `<!doctype html>
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<script>const WORKER_SOURCE = ${inlineString(WORKER_SOURCE)}</script>
<script>${frameSource}</script>`

/** Bitmaps by `name@size`, one byte per pixel. */
export type IconBitmaps = ReadonlyMap<string, Uint8Array>

interface Run {
  code: string
  icons: IconBitmaps
}

/** What happens to a control; `args` go to the handlers. */
export interface ControlEvent {
  callIndex: number
  name: 'onPress' | 'onRelease' | 'onTurn'
  args: number[]
}

export type RunInput =
  | ({ type: 'event' } & ControlEvent)
  | { type: 'icons'; icons: IconBitmaps }
  /** The last update is on the screen, so the next one may come. */
  | { type: 'shown' }

export interface Sandbox {
  /**
   * Runs a project file. A newer run replaces the older one, whose promise then never settles.
   * With `onMessage` the run is live: it goes on after its result, until it fails or is stopped.
   */
  run(run: Run, onMessage?: (message: LiveMessage) => void): Promise<RunResult>
  /** Does nothing when no live run is going on. */
  send(input: RunInput): void
  stop(): void
  dispose(): void
}

export function createSandbox(): Sandbox {
  const frame = document.createElement('iframe')
  frame.setAttribute('sandbox', 'allow-scripts')
  frame.hidden = true
  frame.srcdoc = FRAME_HTML

  let ready = false
  let lastId = 0
  let current:
    | {
        id: number
        run: Run
        resolve: (result: RunResult) => void
        onMessage?: (message: LiveMessage) => void
        hasResult: boolean
      }
    | undefined

  // A sandboxed frame has an opaque origin, which cannot be named as the target.
  const post = (message: object) => frame.contentWindow?.postMessage(message, '*')

  const start = () => {
    if (!ready || !current) return
    const { id, run, onMessage } = current
    post({ id, run: { ...run, live: onMessage !== undefined } })
  }

  const stop = () => {
    if (current && ready) post({ stop: true })
    current = undefined
  }

  const receive = (from: NonNullable<typeof current>, data: unknown) => {
    if (from.hasResult) {
      const message = readLiveMessage(data)
      if (message.type === 'error') stop()
      from.onMessage?.(message)
    } else {
      from.hasResult = true
      const result = readRunResult(data)
      if (result.type === 'error' || !from.onMessage) stop()
      from.resolve(result)
    }
  }

  const onMessage = (event: MessageEvent) => {
    if (event.source === null || event.source !== frame.contentWindow) return
    if (event.data.ready) {
      ready = true
      start()
    } else if (current && event.data.id === current.id) {
      receive(current, event.data.message)
    }
  }

  window.addEventListener('message', onMessage)
  document.body.append(frame)

  return {
    run: (run, onMessage) =>
      new Promise((resolve) => {
        current = { id: ++lastId, run, resolve, onMessage, hasResult: false }
        start()
      }),
    send(input) {
      if (current?.hasResult) post({ id: current.id, input })
    },
    stop,
    dispose() {
      window.removeEventListener('message', onMessage)
      frame.remove()
    },
  }
}
