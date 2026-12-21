import frameSource from './frame.js?raw'
import { readRunResult, type RunResult } from './result.ts'
import workerSource from './worker.js?raw'

/**
 * No network at all: the policy also applies to the worker, because a blob worker inherits it.
 * Together with the opaque origin of a sandboxed iframe, a project file can reach neither the page
 * nor its storage.
 */
const POLICY = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; worker-src blob:"

const inlineString = (text: string) => JSON.stringify(text).replaceAll('<', '\\u003c')

const FRAME_HTML = `<!doctype html>
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<script>const WORKER_SOURCE = ${inlineString(workerSource)}</script>
<script>${frameSource}</script>`

export interface Sandbox {
  /** Runs a project file. A newer run replaces the older one, whose promise then never settles. */
  run(code: string): Promise<RunResult>
  dispose(): void
}

export function createSandbox(): Sandbox {
  const frame = document.createElement('iframe')
  frame.setAttribute('sandbox', 'allow-scripts')
  frame.hidden = true
  frame.srcdoc = FRAME_HTML

  let ready = false
  let lastId = 0
  let current: { id: number; code: string; resolve: (result: RunResult) => void } | undefined

  const send = () => {
    if (ready && current) {
      // A sandboxed frame has an opaque origin, which cannot be named as the target.
      frame.contentWindow?.postMessage({ id: current.id, code: current.code }, '*')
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
    run: (code) =>
      new Promise((resolve) => {
        current = { id: ++lastId, code, resolve }
        send()
      }),
    dispose() {
      window.removeEventListener('message', onMessage)
      frame.remove()
    },
  }
}
