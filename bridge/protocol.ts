// Messages between the bridge and the page, as JSON over a WebSocket. Shared by both, so it uses
// neither Node nor DOM types.
import type { Problem } from '../src/scene/types.ts'

export type BridgeMessage =
  /** The file's text with LF line endings: on connect, when it changes and when a save is refused. */
  | { type: 'file'; path: string; text: string }
  /** The text of the last save is on disk. */
  | { type: 'saved'; text: string }
  /** The file could not be written or read, for example because it was deleted. */
  | { type: 'failed'; message: string }

export type PageMessage =
  /** Writes `text` only if the disk still holds `base`. */
  | { type: 'save'; base: string; text: string }
  /** The page has run `text` and found these problems. */
  | { type: 'checked'; text: string; problems: Problem[] }

/** The part of the page's address that tells it which bridge to connect to. */
export const LINK_KEY = 'bridge'

export const formatLink = (port: number, token: string) => `${LINK_KEY}=${port}:${token}`

/** Reads `bridge=<port>:<token>` from the fragment of the page's address. */
export function parseLink(hash: string): { port: number; token: string } | null {
  const value = new URLSearchParams(hash.replace(/^#/, '')).get(LINK_KEY)
  const match = value?.match(/^(\d{1,5}):([\w-]{16,})$/)
  if (!match) return null
  const port = Number(match[1])
  return port > 0 && port < 65536 ? { port, token: match[2] } : null
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isProblem = (value: unknown): value is Problem =>
  isObject(value) &&
  (value.severity === 'error' || value.severity === 'warning') &&
  typeof value.message === 'string' &&
  (value.position === undefined ||
    (isObject(value.position) &&
      typeof value.position.line === 'number' &&
      typeof value.position.column === 'number'))

function parse(data: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(data)
    return isObject(value) ? value : null
  } catch {
    return null
  }
}

/** Null for anything that is not a known message. */
export function readBridgeMessage(data: string): BridgeMessage | null {
  const message = parse(data)
  if (
    message?.type === 'file' &&
    typeof message.path === 'string' &&
    typeof message.text === 'string'
  ) {
    return { type: 'file', path: message.path, text: message.text }
  }
  if (message?.type === 'saved' && typeof message.text === 'string') {
    return { type: 'saved', text: message.text }
  }
  if (message?.type === 'failed' && typeof message.message === 'string') {
    return { type: 'failed', message: message.message }
  }
  return null
}

export function readPageMessage(data: string): PageMessage | null {
  const message = parse(data)
  if (
    message?.type === 'save' &&
    typeof message.base === 'string' &&
    typeof message.text === 'string'
  ) {
    return { type: 'save', base: message.base, text: message.text }
  }
  if (
    message?.type === 'checked' &&
    typeof message.text === 'string' &&
    Array.isArray(message.problems) &&
    message.problems.every(isProblem)
  ) {
    return { type: 'checked', text: message.text, problems: message.problems }
  }
  return null
}
