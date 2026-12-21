import type { SceneCall, SourcePosition } from '../scene/types.ts'

export type RunResult =
  | { type: 'done'; calls: SceneCall[] }
  | { type: 'error'; message: string; position?: SourcePosition }

/**
 * Checks the shape of a message from the sandbox. Project code can post anything it likes, so only
 * `props` may stay unknown; `buildScene` checks those.
 */
export function readRunResult(data: unknown): RunResult {
  if (isObject(data)) {
    if (data.type === 'done' && Array.isArray(data.calls) && data.calls.every(isCall)) {
      return {
        type: 'done',
        calls: data.calls.map(({ method, props, position }) => ({
          method,
          props,
          position: readPosition(position),
        })),
      }
    }
    if (data.type === 'error' && typeof data.message === 'string') {
      return { type: 'error', message: data.message, position: readPosition(data.position) }
    }
  }
  return { type: 'error', message: 'The code gave an unreadable result' }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isCall(value: unknown): value is { method: string; props: unknown; position: unknown } {
  return isObject(value) && typeof value.method === 'string'
}

function readPosition(value: unknown): SourcePosition | undefined {
  if (!isObject(value)) return undefined
  const { line, column } = value
  return isCount(line) && isCount(column) ? { line, column } : undefined
}

function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) > 0
}
