import type { SceneCall, SourcePosition } from '../scene/types.ts'

interface RunError {
  message: string
  position?: SourcePosition
}

export interface MissingIcon {
  name: string
  size: number
  position?: SourcePosition
}

export type RunResult =
  | {
      type: 'done'
      calls: SceneCall[]
      /** Icons the code draws whose bitmaps were not given to the run. */
      missingIcons: MissingIcon[]
      /** Thrown by a draw callback, after all calls were recorded. */
      drawError?: RunError
    }
  | ({ type: 'error' } & RunError)

/** What a live run reports after its first result. */
export type LiveMessage =
  | {
      type: 'update'
      /** The displays that changed; the pixels are unchecked. */
      displays: { callIndex: number; pixels: unknown }[]
      /** Only those that were not reported before. */
      missingIcons: MissingIcon[]
    }
  | ({ type: 'error' } & RunError)

const MAX_ICON_SIZE = 512
const MAX_ICONS = 500

/**
 * Checks the shape of a message from the sandbox. Project code can post anything it likes, so only
 * `props` and `pixels` may stay unknown; `buildScene` checks those.
 */
export function readRunResult(data: unknown): RunResult {
  if (isObject(data)) {
    const { type, calls, missingIcons } = data
    if (type === 'done' && isArrayOf(calls, isCall) && isArrayOf(missingIcons, isMissingIcon)) {
      return {
        type,
        calls: calls.map(({ method, props, pixels, clickable, position }) => ({
          method,
          props,
          pixels,
          clickable: clickable === true,
          position: readPosition(position),
        })),
        missingIcons: copyIcons(missingIcons),
        drawError: readError(data.drawError),
      }
    }
  }
  return readErrorMessage(data)
}

/** Checks a later message of a live run in the same way; `applyUpdate` checks the pixels. */
export function readLiveMessage(data: unknown): LiveMessage {
  if (isObject(data)) {
    const { type, displays, missingIcons } = data
    if (
      type === 'update' &&
      isArrayOf(displays, isDisplayUpdate) &&
      isArrayOf(missingIcons, isMissingIcon)
    ) {
      return {
        type,
        displays: displays.map(({ callIndex, pixels }) => ({ callIndex, pixels })),
        missingIcons: copyIcons(missingIcons),
      }
    }
  }
  return readErrorMessage(data)
}

function readErrorMessage(data: unknown): { type: 'error' } & RunError {
  const error = isObject(data) && data.type === 'error' ? readError(data) : undefined
  return { type: 'error', ...(error ?? { message: 'The code gave an unreadable result' }) }
}

function copyIcons(icons: MissingIcon[]): MissingIcon[] {
  return icons
    .slice(0, MAX_ICONS)
    .map(({ name, size, position }) => ({ name, size, position: readPosition(position) }))
}

function isDisplayUpdate(value: unknown): value is { callIndex: number; pixels: unknown } {
  return isObject(value) && typeof value.callIndex === 'number'
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isArrayOf<T>(value: unknown, isItem: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every(isItem)
}

function isCall(value: unknown): value is SceneCall {
  return isObject(value) && typeof value.method === 'string'
}

function isMissingIcon(value: unknown): value is MissingIcon {
  return (
    isObject(value) &&
    typeof value.name === 'string' &&
    isCount(value.size) &&
    value.size <= MAX_ICON_SIZE
  )
}

function readError(value: unknown): RunError | undefined {
  if (!isObject(value) || typeof value.message !== 'string') return undefined
  return { message: value.message, position: readPosition(value.position) }
}

function readPosition(value: unknown): SourcePosition | undefined {
  if (!isObject(value)) return undefined
  const { line, column } = value
  return isCount(line) && isCount(column) ? { line, column } : undefined
}

function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) > 0
}
