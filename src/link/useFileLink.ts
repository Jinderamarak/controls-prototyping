import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { parseLink } from '../../bridge/protocol.ts'
import type { Problem } from '../scene/types.ts'
import { createFileLink, type FileEvent, type FileLink, type LinkState } from './fileLink.ts'
import { nextStep, queryLocalAccess, type LocalAccess } from './localAccess.ts'

const CONNECTING: LinkState = { status: 'connecting', path: null, message: '', isDirty: false }

/** The bridge named in the page's address, if any. It is read once, when the page opens. */
export function readLinkAddress() {
  return typeof location === 'undefined' ? null : parseLink(location.hash)
}

/**
 * Connects to the agent's bridge when the page was opened with its link; otherwise does nothing.
 * When the browser is going to ask for access or refuses it, this waits for `connect`, so that the
 * page can explain it first.
 */
export function useFileLink(
  address: ReturnType<typeof readLinkAddress>,
  onFile: (event: FileEvent) => void,
) {
  const [state, setState] = useState<LinkState>(CONNECTING)
  const [access, setAccess] = useState<LocalAccess>(address ? 'checking' : 'ok')
  const link = useRef<FileLink>(null)
  const connectAgain = useRef<() => void>(null)
  const handleFile = useEffectEvent(onFile)
  const port = address?.port
  const token = address?.token

  useEffect(() => {
    if (port === undefined || token === undefined) return
    let isOver = false
    let isTrying = false
    /** Whether the bridge has answered, so the browser allows the connection. */
    let hasAnswered = false
    let permission: PermissionStatus | null = null

    const connect = (nextAccess: LocalAccess) => {
      if (isOver || isTrying || hasAnswered) return
      isTrying = true
      setState(CONNECTING)
      setAccess(nextAccess)
      const created = createFileLink({
        port,
        token,
        onFile: (event) => {
          if (link.current === created) handleFile(event)
        },
        onState: (next) => {
          if (link.current !== created) return
          setState(next)
          if (next.status !== 'disconnected') {
            hasAnswered = true
            setAccess('ok')
          } else if (!hasAnswered) {
            isTrying = false
            void explainFailure()
          }
        },
      })
      link.current = created
    }

    const explainFailure = async () => {
      const current = await queryLocalAccess()
      if (isOver || isTrying) return
      setAccess(nextStep(current?.state ?? null, true) === 'blocked' ? 'blocked' : 'ok')
    }

    // The user may allow it in the browser's settings while the page waits.
    const onPermission = () => {
      if (permission?.state === 'granted') connect('waiting')
    }

    const start = async () => {
      permission = await queryLocalAccess()
      if (isOver) return
      permission?.addEventListener('change', onPermission)
      const step = nextStep(permission?.state ?? null, false)
      if (step === 'connect') connect('ok')
      else setAccess(step === 'ask' ? 'ask' : 'blocked')
    }

    connectAgain.current = () => connect('waiting')
    void start()
    return () => {
      isOver = true
      permission?.removeEventListener('change', onPermission)
      const last = link.current
      link.current = null
      connectAgain.current = null
      last?.close()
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
    connect: () => connectAgain.current?.(),
    save: (text: string, delay?: number) => link.current?.save(text, delay),
    checked: (text: string, problems: Problem[]) => link.current?.checked(text, problems),
  }))
  return { state, access, ...actions }
}
