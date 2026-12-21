import { randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import { WebSocketServer, type WebSocket } from 'ws'
import { readPageMessage, type BridgeMessage, type PageMessage } from './protocol.ts'

export const FIRST_PORT = 4747
const PORTS_TRIED = 20
/** Sent to a page that another page has replaced. */
export const REPLACED = 4000

export interface PageServer {
  readonly port: number
  readonly token: string
  readonly isConnected: boolean
  /** Does nothing when no page is connected. */
  send(message: BridgeMessage): void
  close(): Promise<void>
}

interface Options {
  /** The only origin a page may connect from, such as `http://localhost:5173`. */
  origin: string
  /** A new page is connected and can be sent the file. */
  onConnect: () => void
  onMessage: (message: PageMessage) => void
  firstPort?: number
}

/**
 * Serves one page over a WebSocket on 127.0.0.1. Any website could try to reach this port, so a
 * page must come from the app's origin and know the token, which only its address carries.
 */
export async function startPageServer({
  origin,
  onConnect,
  onMessage,
  firstPort = FIRST_PORT,
}: Options): Promise<PageServer> {
  const token = randomBytes(18).toString('base64url')
  const expected = Buffer.from(token)
  let page: WebSocket | null = null

  const isAllowed = (request: IncomingMessage) => {
    if (request.headers.origin !== origin) return false
    const given = new URL(request.url ?? '/', 'http://127.0.0.1').searchParams.get('token') ?? ''
    const actual = Buffer.from(given)
    return actual.length === expected.length && timingSafeEqual(actual, expected)
  }

  const server = await listen(firstPort, (request) => isAllowed(request))
  server.on('connection', (socket) => {
    page?.close(REPLACED, 'Opened in another tab')
    page = socket
    socket.on('message', (data, isBinary) => {
      if (isBinary || socket !== page) return
      const message = readPageMessage(data.toString())
      if (message) onMessage(message)
    })
    socket.on('close', () => {
      if (page === socket) page = null
    })
    onConnect()
  })

  return {
    port: (server.address() as { port: number }).port,
    token,
    get isConnected() {
      return page !== null
    },
    send(message) {
      page?.send(JSON.stringify(message))
    },
    close: () =>
      new Promise((resolve) => {
        for (const client of server.clients) client.terminate()
        server.close(() => resolve())
      }),
  }
}

/** Takes the first free port from `firstPort` on. */
async function listen(
  firstPort: number,
  verify: (request: IncomingMessage) => boolean,
): Promise<WebSocketServer> {
  let lastError: unknown
  for (let port = firstPort; port < firstPort + PORTS_TRIED; port++) {
    try {
      return await new Promise<WebSocketServer>((resolve, reject) => {
        const server = new WebSocketServer({
          host: '127.0.0.1',
          port,
          maxPayload: 4 * 1024 * 1024,
          verifyClient: ({ req }: { req: IncomingMessage }) => verify(req),
        })
        server.once('listening', () => resolve(server))
        server.once('error', reject)
      })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw error
      lastError = error
    }
  }
  throw lastError
}
