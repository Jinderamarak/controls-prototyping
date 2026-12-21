import { readBridgeMessage, type BridgeMessage, type PageMessage } from '../../bridge/protocol.ts'
import type { Problem } from '../scene/types.ts'

export type LinkStatus =
  | 'connecting'
  | 'linked'
  | 'saving'
  /** The bridge refused to write, or the file cannot be read. */
  | 'failed'
  /** The bridge is gone, usually because the agent's session ended. */
  | 'disconnected'
  /** The same link was opened in another tab. */
  | 'replaced'

export interface LinkState {
  status: LinkStatus
  /** The file, once the bridge has sent it. */
  path: string | null
  /** For `failed`. */
  message: string
  /** Whether the page has text that is not on disk. */
  isDirty: boolean
}

export interface FileEvent {
  path: string
  text: string
  /** A different file than before, or the first one. */
  isNewPath: boolean
  /** The page had changes that are now lost, because the file changed at the same time. */
  hadUnsaved: boolean
}

interface Options {
  port: number
  token: string
  onFile: (event: FileEvent) => void
  onState: (state: LinkState) => void
  createSocket?: (url: string) => WebSocket
}

/** Must match the bridge's REPLACED close code. */
const REPLACED = 4000

/**
 * Keeps the page's text and the scene file on disk the same, through the bridge. One save is on its
 * way at a time; a newer text waits for it. When both sides change at once, the disk wins.
 */
export function createFileLink({
  port,
  token,
  onFile,
  onState,
  createSocket = (url) => new WebSocket(url),
}: Options) {
  const socket = createSocket(`ws://127.0.0.1:${port}/?token=${encodeURIComponent(token)}`)
  let status: LinkStatus = 'connecting'
  let path: string | null = null
  let message = ''
  /** The last text known to be on disk. */
  let base: string | null = null
  let inFlight: string | null = null
  let pending: string | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  const isOpen = () => status === 'linked' || status === 'saving' || status === 'failed'
  const isDirty = () =>
    (pending !== null && pending !== base) || (inFlight !== null && inFlight !== base)

  const report = () => onState({ status, path, message, isDirty: isDirty() })

  const send = (data: PageMessage) => socket.send(JSON.stringify(data))

  const flush = () => {
    clearTimeout(timer)
    if (!isOpen() || inFlight !== null || base === null || pending === null) return
    if (pending === base) {
      pending = null
      return
    }
    inFlight = pending
    pending = null
    status = 'saving'
    send({ type: 'save', base, text: inFlight })
  }

  const receive = (data: BridgeMessage) => {
    if (data.type === 'file') {
      clearTimeout(timer)
      const hadUnsaved = isDirty()
      const isNewPath = data.path !== path
      path = data.path
      base = data.text
      inFlight = null
      pending = null
      status = 'linked'
      message = ''
      onFile({ path: data.path, text: data.text, isNewPath, hadUnsaved: hadUnsaved && !isNewPath })
    } else if (data.type === 'saved') {
      base = data.text
      inFlight = null
      status = 'linked'
      message = ''
      flush()
    } else {
      // Saved again with the next change.
      pending ??= inFlight
      inFlight = null
      status = 'failed'
      message = data.message
    }
    report()
  }

  socket.addEventListener('message', (event) => {
    if (typeof event.data !== 'string') return
    const data = readBridgeMessage(event.data)
    if (data) receive(data)
  })
  socket.addEventListener('close', (event) => {
    clearTimeout(timer)
    status = event.code === REPLACED ? 'replaced' : 'disconnected'
    // Text on its way may not have arrived.
    pending ??= inFlight
    inFlight = null
    report()
  })

  return {
    /** Saves the text after `delay` ms, so that typing is not written on every key. */
    save(text: string, delay = 0) {
      pending = text
      clearTimeout(timer)
      if (isOpen()) {
        if (delay > 0) timer = setTimeout(flush, delay)
        else flush()
      }
      report()
    },
    /** Tells the bridge which problems the page found in `text`. */
    checked(text: string, problems: Problem[]) {
      if (isOpen()) send({ type: 'checked', text, problems })
    },
    close() {
      clearTimeout(timer)
      socket.close()
    },
  }
}

export type FileLink = ReturnType<typeof createFileLink>
