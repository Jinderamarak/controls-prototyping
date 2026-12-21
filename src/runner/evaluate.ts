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

/** Turns a project file into a picture, which is null when there is any error. */
export async function evaluate(
  code: string,
  sandbox: Sandbox,
): Promise<{ picture: Picture | null; problems: Problem[] }> {
  const syntaxError = checkSyntax(code)
  if (syntaxError) return { picture: null, problems: [syntaxError] }

  const result = await sandbox.run(code)
  if (result.type === 'error') {
    const { message, position } = result
    return { picture: null, problems: [{ severity: 'error', message, position }] }
  }

  const { scene, problems } = buildScene(result.calls, isCssColor)
  if (!scene) return { picture: null, problems }
  const placements = linkCalls(code, result.calls)
  return {
    picture: { scene, placements: scene.parts.map((part) => placements[part.callIndex]), code },
    problems,
  }
}
