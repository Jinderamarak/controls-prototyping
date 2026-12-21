import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { parseLink } from '../../bridge/protocol.ts'
import type { Problem } from '../scene/types.ts'
import { createFileLink, type FileEvent, type FileLink, type LinkState } from './fileLink.ts'

const CONNECTING: LinkState = { status: 'connecting', path: null, message: '', isDirty: false }

/** The bridge named in the page's address, if any. It is read once, when the page opens. */
export function readLinkAddress() {
  return typeof location === 'undefined' ? null : parseLink(location.hash)
}

/** Connects to the agent's bridge when the page was opened with its link; otherwise does nothing. */
export function useFileLink(
  address: ReturnType<typeof readLinkAddress>,
  onFile: (event: FileEvent) => void,
) {
  const [state, setState] = useState<LinkState>(CONNECTING)
  const link = useRef<FileLink>(null)
  const handleFile = useEffectEvent(onFile)
  const port = address?.port
  const token = address?.token

  useEffect(() => {
    if (port === undefined || token === undefined) return
    const created = createFileLink({
      port,
      token,
      onFile: (event) => handleFile(event),
      onState: setState,
    })
    link.current = created
    return () => {
      created.close()
      link.current = null
    }
  }, [port, token])

  // Changes that are not on disk would be lost with the page.
  useEffect(() => {
    if (!state.isDirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [state.isDirty])

  // The same functions on every render, so that effects need not depend on them.
  const [actions] = useState(() => ({
    save: (text: string, delay?: number) => link.current?.save(text, delay),
    checked: (text: string, problems: Problem[]) => link.current?.checked(text, problems),
  }))
  return { state, ...actions }
}
