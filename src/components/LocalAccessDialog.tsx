import { useEffect, useRef } from 'react'
import type { LocalAccess } from '../link/localAccess.ts'

interface LocalAccessDialogProps {
  access: Extract<LocalAccess, 'ask' | 'waiting' | 'blocked'>
  onConnect: () => void
}

/** Without the fragment that names the bridge, the page opens the browser's own project. */
export const BrowserProjectLink = () => (
  <a href={typeof location === 'undefined' ? '.' : location.pathname + location.search}>
    Open the project kept in this browser
  </a>
)

/** Fills the window to explain why the browser asks for access to the local network. */
export function LocalAccessDialog({ access, onConnect }: LocalAccessDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  const isBlocked = access === 'blocked'
  return (
    <dialog
      ref={dialog}
      className="local-access"
      aria-labelledby="local-access-title"
      // Closing it would leave a page that is not connected; the link is the way out.
      {...{ closedby: 'none' }}
      onCancel={(event) => event.preventDefault()}
    >
      <div>
        <h1 id="local-access-title">
          {isBlocked
            ? 'The browser may be blocking the connection'
            : 'Connect to the agent on this computer'}
        </h1>
        <p>
          The scene is a file on your computer. To show it and save your changes, this page connects
          to the bridge, a small program that your agent runs there.
        </p>
        {isBlocked ? (
          <>
            <p>Browsers call this local network access. To allow it for this page:</p>
            <ul>
              <li>
                <strong>Claude's built-in browser:</strong> open the menu at the top right and allow{' '}
                <em>Local network access</em>.
              </li>
              <li>
                <strong>Chrome, Edge, Firefox, Zen:</strong> open the site permissions next to the
                address and allow access to the local network or to apps on this device.
              </li>
            </ul>
            <p>
              Then try again. If it is allowed already, the agent's session may have ended: ask the
              agent for a new link. Otherwise, open the link in another browser.
            </p>
          </>
        ) : (
          <p>
            Browsers call this local network access and ask you first. The page connects only to the
            bridge, at 127.0.0.1, and does not look for other devices on your network.
          </p>
        )}
        <div className="local-access-actions">
          <button type="button" disabled={access === 'waiting'} onClick={onConnect}>
            {isBlocked ? 'Try again' : 'Connect'}
          </button>
          <BrowserProjectLink />
        </div>
        <p role="status">
          {access === 'waiting' && 'Connecting… If the browser asks for access, choose Allow.'}
        </p>
      </div>
    </dialog>
  )
}
