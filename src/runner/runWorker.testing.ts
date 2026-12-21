import { readRunResult } from './result.ts'
import type { IconBitmaps } from './sandbox.ts'
import { WORKER_SOURCE } from './workerSource.ts'

/** Runs the worker source without a worker; the isolation itself needs a browser. */
export function runWorker(code: string, icons: IconBitmaps = new Map()) {
  let result: unknown
  const self = {
    onmessage: (_event: { data: { code: string; icons: IconBitmaps } }) => {},
    postMessage: (data: unknown) => (result = structuredClone(data)),
  }
  new Function('self', WORKER_SOURCE)(self)
  self.onmessage({ data: { code, icons } })
  return readRunResult(result)
}
