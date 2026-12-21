import { useEffect, useRef, useState } from 'react'
import { IconLibrary } from './icons/iconLibrary.ts'
import { evaluate, type Picture } from './runner/evaluate.ts'
import { createSandbox, type Sandbox } from './runner/sandbox.ts'
import type { Problem } from './scene/types.ts'

const TYPING_PAUSE_MS = 150

const ICONS_NOT_LOADED: Problem = { severity: 'warning', message: 'The icons could not be loaded' }

const icons = new IconLibrary()

interface SceneState {
  /** The last picture without errors, which may be older than the code. */
  picture: Picture | null
  problems: Problem[]
}

/** Runs the code whenever it changes and typing pauses. */
export function useScene(code: string): SceneState {
  const [state, setState] = useState<SceneState>({ picture: null, problems: [] })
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

    const update = async () => {
      if (!sandbox.current) return
      const { picture, problems, needsIcons } = await evaluate(code, sandbox.current, icons)
      if (outdated) return
      setState((last) => ({ picture: picture ?? last.picture, problems }))
      if (!needsIcons) return

      try {
        await icons.load()
      } catch {
        if (!outdated) setState((last) => ({ ...last, problems: [...problems, ICONS_NOT_LOADED] }))
        return
      }
      if (!outdated) await update()
    }

    const timer = setTimeout(update, TYPING_PAUSE_MS)
    return () => {
      outdated = true
      clearTimeout(timer)
    }
  }, [code])

  return state
}
