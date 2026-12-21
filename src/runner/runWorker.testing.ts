import { readLiveMessage, readRunResult } from './result.ts'
import type { IconBitmaps, RunInput } from './sandbox.ts'
import { WORKER_SOURCE } from './workerSource.ts'

function start(code: string, icons: IconBitmaps, live: boolean) {
  const messages: unknown[] = []
  const self = {
    onmessage: (_event: { data: unknown }) => {},
    postMessage: (data: unknown) => messages.push(structuredClone(data)),
  }
  new Function('self', WORKER_SOURCE)(self)
  self.onmessage({ data: { code, icons, live } })
  return { result: readRunResult(messages.shift()), messages, self }
}

/** Runs the worker source without a worker; the isolation itself needs a browser. */
export function runWorker(code: string, icons: IconBitmaps = new Map()) {
  return start(code, icons, false).result
}

/** The same for a live run. `take` returns the messages since the last time. */
export function runLiveWorker(code: string) {
  const { result, messages, self } = start(code, new Map(), true)
  return {
    result,
    send: (input: RunInput) => self.onmessage({ data: input }),
    take: () => messages.splice(0).map(readLiveMessage),
  }
}
