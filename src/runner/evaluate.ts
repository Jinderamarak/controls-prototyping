import type { IconLibrary } from '../icons/iconLibrary.ts'
import { buildScene } from '../scene/buildScene.ts'
import { isCssColor } from '../scene/isCssColor.ts'
import type { Problem, Scene } from '../scene/types.ts'
import { linkCalls, type Placement } from '../source/linkCalls.ts'
import { checkSyntax } from './checkSyntax.ts'
import type { Sandbox } from './sandbox.ts'

export interface Picture {
  scene: Scene
  /** One for each part of the scene, in the same order. */
  placements: Placement[]
  /** The code it was made from, which the placements refer to. */
  code: string
}

interface Evaluation {
  /** Null when there is any error. */
  picture: Picture | null
  problems: Problem[]
  /** Whether icons are left out because the library is not loaded yet. */
  needsIcons: boolean
}

/** Turns a project file into a picture. */
export async function evaluate(
  code: string,
  sandbox: Sandbox,
  icons: IconLibrary,
): Promise<Evaluation> {
  const failed = (problems: Problem[]) => ({ picture: null, problems, needsIcons: false })

  const syntaxError = checkSyntax(code)
  if (syntaxError) return failed([syntaxError])

  let result = await sandbox.run({ code, icons: icons.bitmaps })
  if (result.type === 'done' && icons.add(result.missingIcons)) {
    result = await sandbox.run({ code, icons: icons.bitmaps })
  }
  if (result.type === 'error') {
    const { message, position } = result
    return failed([{ severity: 'error', message, position }])
  }

  const { calls, missingIcons, drawError } = result
  const { scene, problems } = buildScene(calls, isCssColor)
  problems.push(...icons.check(missingIcons))
  if (drawError) problems.push({ severity: 'error', ...drawError })
  if (!scene || problems.some(({ severity }) => severity === 'error')) return failed(problems)

  const links = linkCalls(code, calls)
  return {
    picture: { scene, placements: scene.parts.map((part) => links[part.callIndex]), code },
    problems,
    needsIcons: missingIcons.length > 0 && !icons.isLoaded,
  }
}
