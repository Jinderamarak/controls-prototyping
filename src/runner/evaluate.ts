import type { IconLibrary } from '../icons/iconLibrary.ts'
import { buildScene } from '../scene/buildScene.ts'
import { isCssColor } from '../scene/isCssColor.ts'
import { measureText } from '../scene/textFont.ts'
import type { Part, Problem, Scene } from '../scene/types.ts'
import { linkCalls, type CallLink } from '../source/linkCalls.ts'
import { checkSyntax } from './checkSyntax.ts'
import type { LiveMessage } from './result.ts'
import type { Sandbox } from './sandbox.ts'

export interface Picture {
  scene: Scene
  /** By `callIndex` of the enclosure and the parts. The same array for all pictures of one run. */
  links: CallLink[]
  /** The code it was made from, which the links refer to. */
  code: string
}

interface Evaluation {
  /** Null when there is any error. */
  picture: Picture | null
  problems: Problem[]
  /** Whether icons are left out because the library is not loaded yet. */
  needsIcons: boolean
}

/** Turns a project file into a picture. With `onMessage` the code then goes on running. */
export async function evaluate(
  code: string,
  sandbox: Sandbox,
  icons: IconLibrary,
  onMessage?: (message: LiveMessage) => void,
): Promise<Evaluation> {
  const failed = (problems: Problem[]) => {
    sandbox.stop()
    return { picture: null, problems, needsIcons: false }
  }

  const syntaxError = checkSyntax(code)
  if (syntaxError) return failed([syntaxError])

  let result = await sandbox.run({ code, icons: icons.bitmaps }, onMessage)
  if (result.type === 'done' && icons.add(result.missingIcons)) {
    result = await sandbox.run({ code, icons: icons.bitmaps }, onMessage)
  }
  if (result.type === 'error') {
    const { message, position } = result
    return failed([{ severity: 'error', message, position }])
  }

  const { calls, missingIcons, drawError } = result
  const { scene, problems } = buildScene(calls, isCssColor, measureText)
  problems.push(...icons.check(missingIcons))
  if (drawError) problems.push({ severity: 'error', ...drawError })
  if (!scene || problems.some(({ severity }) => severity === 'error')) return failed(problems)

  return {
    picture: { scene, links: linkCalls(code, calls), code },
    problems,
    needsIcons: missingIcons.length > 0 && !icons.isLoaded,
  }
}

/** Puts new pixels on the displays that changed; all other parts stay the same objects. */
export function applyUpdate(
  picture: Picture,
  displays: readonly { callIndex: number; pixels: unknown }[],
): Picture {
  const pixelsOf = new Map(displays.map(({ callIndex, pixels }) => [callIndex, pixels]))
  const parts = picture.scene.parts.map((part): Part => {
    const pixels = pixelsOf.get(part.callIndex)
    if (part.kind !== 'display' || !(pixels instanceof Uint8Array)) return part
    const [width, height] = part.resolution
    return pixels.length === width * height ? { ...part, pixels } : part
  })
  return { ...picture, scene: { ...picture.scene, parts } }
}
