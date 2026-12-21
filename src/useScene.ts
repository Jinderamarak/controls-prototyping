import { useEffect, useRef, useState } from 'react'
import { evaluate, type Picture } from './runner/evaluate.ts'
import { createSandbox, type Sandbox } from './runner/sandbox.ts'
import type { Problem } from './scene/types.ts'

const TYPING_PAUSE_MS = 150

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
    const timer = setTimeout(async () => {
      if (!sandbox.current) return
      const { picture, problems } = await evaluate(code, sandbox.current)
      if (!outdated) setState((last) => ({ picture: picture ?? last.picture, problems }))
    }, TYPING_PAUSE_MS)
    return () => {
      outdated = true
      clearTimeout(timer)
    }
  }, [code])

  return state
}
