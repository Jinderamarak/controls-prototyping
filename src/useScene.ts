import { useEffect, useRef, useState } from 'react'
import { icons } from './icons/iconLibrary.ts'
import { applyUpdate, evaluate, type Picture } from './runner/evaluate.ts'
import type { LiveMessage, MissingIcon } from './runner/result.ts'
import { createSandbox, type ControlEvent, type Sandbox } from './runner/sandbox.ts'
import type { Problem } from './scene/types.ts'

const TYPING_PAUSE_MS = 150
/** Between two updates of a live run, about one frame. */
const UPDATE_PAUSE_MS = 16

const ICONS_NOT_LOADED: Problem = { severity: 'warning', message: 'The icons could not be loaded' }

export interface Source {
  code: string
  /** Changes made in the view are run at once, and typing after a pause. */
  isTyped: boolean
}

interface SceneState {
  /** The last picture without errors, which may be older than the code. */
  picture: Picture | null
  problems: Problem[]
  /** The code that the problems are complete for; null while it is still being run. */
  checkedCode: string | null
}

/**
 * Runs the code whenever it changes. A live run then goes on, with events and timers; `attempt`
 * numbers the live runs of the same code, and null draws the code only once.
 */
export function useScene({ code, isTyped }: Source, attempt: number | null) {
  const [state, setState] = useState<SceneState>({
    picture: null,
    problems: [],
    checkedCode: null,
  })
  const sandbox = useRef<Sandbox>(null)

  useEffect(() => {
    const created = createSandbox()
    sandbox.current = created
    return () => {
      created.dispose()
      sandbox.current = null
    }
  }, [])

  useEffect(() => {
    let outdated = false

    const report = (added: Problem[]) =>
      setState((last) => ({ ...last, problems: [...last.problems, ...added] }))

    /** Icons that a live run draws for the first time. */
    const sendIcons = async (missing: MissingIcon[]) => {
      try {
        await icons.load()
      } catch {
        if (!outdated) report([ICONS_NOT_LOADED])
        return
      }
      if (outdated) return
      const unknown = icons.check(missing)
      if (unknown.length > 0) {
        report(unknown)
        sandbox.current?.stop()
      } else if (icons.add(missing)) {
        sandbox.current?.send({ type: 'icons', icons: icons.bitmaps })
      }
    }

    const onMessage = (message: LiveMessage) => {
      if (outdated) return
      if (message.type === 'error') {
        const { message: text, position } = message
        report([{ severity: 'error', message: text, position }])
        return
      }
      const { displays, missingIcons } = message
      setState((last) => ({
        ...last,
        picture: last.picture && applyUpdate(last.picture, displays),
      }))
      if (missingIcons.length > 0) void sendIcons(missingIcons)
      setTimeout(() => {
        if (!outdated) sandbox.current?.send({ type: 'shown' })
      }, UPDATE_PAUSE_MS)
    }

    const update = async () => {
      if (!sandbox.current) return
      const { picture, problems, needsIcons } = await evaluate(
        code,
        sandbox.current,
        icons,
        attempt === null ? undefined : onMessage,
      )
      if (outdated) return
      setState((last) => ({
        picture: picture ?? last.picture,
        problems,
        checkedCode: needsIcons ? null : code,
      }))
      if (!needsIcons) return

      try {
        await icons.load()
      } catch {
        if (!outdated)
          setState((last) => ({
            ...last,
            problems: [...problems, ICONS_NOT_LOADED],
            checkedCode: code,
          }))
        return
      }
      if (!outdated) await update()
    }

    const timer = setTimeout(update, isTyped ? TYPING_PAUSE_MS : 0)
    return () => {
      outdated = true
      clearTimeout(timer)
      sandbox.current?.stop()
    }
  }, [code, isTyped, attempt])

  return {
    ...state,
    /** Does nothing unless a live run is going on. */
    sendEvent: (event: ControlEvent) => sandbox.current?.send({ type: 'event', ...event }),
  }
}
