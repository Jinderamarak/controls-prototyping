import frameSource from './frame.js?raw'
import { readRunResult, type RunResult } from './result.ts'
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

export interface Sandbox {
  /** Runs a project file. A newer run replaces the older one, whose promise then never settles. */
  run(run: Run): Promise<RunResult>
  dispose(): void
}

export function createSandbox(): Sandbox {
  const frame = document.createElement('iframe')
  frame.setAttribute('sandbox', 'allow-scripts')
  frame.hidden = true
  frame.srcdoc = FRAME_HTML

  let ready = false
  let lastId = 0
  let current: { id: number; run: Run; resolve: (result: RunResult) => void } | undefined

  const send = () => {
    if (ready && current) {
      // A sandboxed frame has an opaque origin, which cannot be named as the target.
      frame.contentWindow?.postMessage({ id: current.id, run: current.run }, '*')
    }
  }

  const onMessage = (event: MessageEvent) => {
    if (event.source === null || event.source !== frame.contentWindow) return
    if (event.data.ready) {
      ready = true
      send()
    } else if (event.data.id === current?.id) {
      current?.resolve(readRunResult(event.data.result))
      current = undefined
    }
  }

  window.addEventListener('message', onMessage)
  document.body.append(frame)

  return {
    run: (run) =>
      new Promise((resolve) => {
        current = { id: ++lastId, run, resolve }
        send()
      }),
    dispose() {
      window.removeEventListener('message', onMessage)
      frame.remove()
    },
  }
}
