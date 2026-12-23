/** How far the page is with the browser's permission to reach the bridge. */
export type LocalAccess =
  | 'checking'
  /** The browser is going to ask; the page explains why first. */
  | 'ask'
  /** Connecting; the browser may be asking now. */
  | 'waiting'
  /** The browser does not allow it, or did not let the connection through. */
  | 'blocked'
  /** Nothing stands in the way, as far as the page can tell. */
  | 'ok'

/** The newer name first. Browsers refuse names that they do not know. */
const PERMISSION_NAMES = ['loopback-network', 'local-network-access']

/** Pages from this computer may connect to it without a permission. */
export const isLoopback = (hostname: string) =>
  /^(localhost|.+\.localhost|127(\.\d+){3}|\[::1\])$/.test(hostname)

/** Null when the browser has no such permission or the page does not need it. */
export async function queryLocalAccess(
  hostname = location.hostname,
  permissions: Pick<Permissions, 'query'> | undefined = navigator.permissions,
): Promise<PermissionStatus | null> {
  if (isLoopback(hostname) || !permissions) return null
  for (const name of PERMISSION_NAMES) {
    try {
      return await permissions.query({ name: name as PermissionName })
    } catch {
      // Not known to this browser.
    }
  }
  return null
}

/** What to do on opening the page, or after a connection failed before the bridge answered. */
export function nextStep(
  permission: PermissionState | null,
  hasFailed: boolean,
): 'connect' | 'ask' | 'blocked' | 'unreachable' {
  if (permission === 'denied') return 'blocked'
  // Firefox may still report `prompt` after the user has blocked it.
  if (permission === 'prompt') return hasFailed ? 'blocked' : 'ask'
  return hasFailed ? 'unreachable' : 'connect'
}
