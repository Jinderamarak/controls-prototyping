import { readRunResult } from './result.ts'
import workerSource from './worker.js?raw'

/** Runs the worker source without a worker; the isolation itself needs a browser. */
export function runWorker(code: string) {
  let result: unknown
  const self = {
    onmessage: (_event: { data: string }) => {},
    postMessage: (data: unknown) => (result = structuredClone(data)),
  }
  new Function('self', workerSource)(self)
  self.onmessage({ data: code })
  return readRunResult(result)
}
