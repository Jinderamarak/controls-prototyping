import { boxOf } from './geometry.ts'
import { COLOR_PRESETS, PANEL_PRESETS } from './presets.ts'
import { PROPERTIES } from './schema.ts'
import { suggest } from './suggest.ts'
import type { MeasureText } from './textFont.ts'
import type {
  Display,
  DisplayColors,
  Enclosure,
  Note,
  Part,
  PrintedText,
  Problem,
  Scene,
  SceneCall,
  Shape,
} from './types.ts'
import { parseLength } from './units.ts'

/** Only the 3D view shows depths, so they are typical values unless written. */
const DEPTHS = { enclosure: 20, button: 2, encoder: 12 }

type IsColor = (value: string) => boolean

/** Also in worker.js. */
const MAX_RESOLUTION = 2048
/** Longer texts would not be sharp in 3D. */
const MAX_TEXT_LENGTH = 200

/** Rounding tolerance, so that a part exactly at the edge is not reported. */
const EPSILON = 1e-6

/**
 * Checks the recorded calls and turns them into a scene. The scene is null when there is any error.
 */
export function buildScene(
  calls: readonly SceneCall[],
  isColor: IsColor,
  measureText: MeasureText,
): { scene: Scene | null; problems: Problem[] } {
  const problems: Problem[] = []
  const placed: { part: Part; call: SceneCall }[] = []
  let enclosure: Enclosure | undefined
  let enclosures = 0

  for (const [callIndex, call] of calls.entries()) {
    const props = new Props(call, isColor, problems)
    switch (call.method) {
      case 'enclosure':
        if (++enclosures > 1) props.error('Only one enclosure is allowed per file')
        else enclosure = { callIndex, ...readEnclosure(props) }
        break
      case 'display':
        placed.push({ part: { callIndex, ...readDisplay(props) }, call })
        break
      case 'button':
        placed.push({
          part: { callIndex, kind: 'button', ...readControl(props, 'button') },
          call,
        })
        break
      case 'encoder':
        placed.push({
          part: {
            callIndex,
            kind: 'encoder',
            ...readControl(props, 'encoder'),
            steps: props.steps(),
            clickable: call.clickable ?? false,
          },
          call,
        })
        break
      case 'text':
        placed.push({ part: { callIndex, ...readText(props, measureText) }, call })
        break
      case 'note':
        placed.push({ part: { callIndex, ...readNote(props) }, call })
        break
      default:
        props.error(`Unknown scene method ${quote(call.method)}`)
    }
  }

  if (enclosures === 0) {
    problems.push({
      severity: 'error',
      message: 'The file has no enclosure; add scene.enclosure({ width: "90mm", height: "50mm" })',
    })
  }
  if (!enclosure || problems.some((problem) => problem.severity === 'error')) {
    return { scene: null, problems }
  }

  for (const { part, call } of placed) {
    if (reachesOutside(part, enclosure)) {
      problems.push({
        severity: 'warning',
        message: `The ${part.kind} reaches outside the enclosure`,
        position: call.position,
      })
    }
  }
  return { scene: { enclosure, parts: placed.map(({ part }) => part) }, problems }
}

function readEnclosure(props: Props) {
  props.allow(PROPERTIES.enclosure)
  const width = props.length('width', { min: 'positive' })
  const height = props.length('height', { min: 'positive' })
  return {
    width,
    height,
    radius: cornerRadius(props, width, height),
    depth: props.length('depth', { min: 'positive', fallback: DEPTHS.enclosure }),
    color: props.color('color', '#222'),
  }
}

function readDisplay(props: Props): Display {
  props.allow(PROPERTIES.display)
  const preset = props.preset()
  const diagonal = props.length('diagonal', { min: 'positive', fallback: preset?.diagonal })
  const resolution = props.resolution(preset?.resolution)
  const mmPerPixel = diagonal / Math.hypot(...resolution)
  return {
    kind: 'display',
    x: props.length('x'),
    y: props.length('y'),
    width: resolution[0] * mmPerPixel,
    height: resolution[1] * mmPerPixel,
    bezel: props.length('bezel', { min: 'zero', fallback: 0 }),
    resolution,
    colors: props.displayColors(preset?.colors ?? 'oled-white'),
    pixels: props.pixels(resolution),
  }
}

function readControl(props: Props, kind: 'button' | 'encoder') {
  props.allow(PROPERTIES[kind])
  return {
    x: props.length('x'),
    y: props.length('y'),
    shape: readShape(props),
    depth: props.length('depth', { min: 'zero', fallback: DEPTHS[kind] }),
    color: props.color('color', '#888'),
  }
}

function readText(props: Props, measureText: MeasureText): PrintedText {
  props.allow(PROPERTIES.text)
  const text = props.printedText()
  const height = props.length('height', { min: 'positive' })
  const font = props.choice('font', ['sans', 'serif', 'mono'], 'sans')
  const measured = measureText(text, font)
  const fontSize = height / measured.capital
  return {
    kind: 'text',
    x: props.length('x'),
    y: props.length('y'),
    text,
    height,
    align: props.choice('align', ['left', 'center', 'right'], 'center'),
    font,
    color: props.color('color', '#fff'),
    width: measured.width * fontSize,
    fontSize,
  }
}

function readNote(props: Props): Note {
  props.allow(PROPERTIES.note)
  return {
    kind: 'note',
    x: props.length('x'),
    y: props.length('y'),
    shape: readNoteShape(props),
    text: props.string('text', ''),
    color: props.color('color', 'red'),
  }
}

function readNoteShape(props: Props): Note['shape'] {
  const type = props.get('shape') ?? 'point'
  if (type !== 'point') return readShape(props, '"point", "round" or "rect"')
  const names = ['size', 'width', 'height', 'radius']
  props.reject(names, 'is not for a point; set "shape" to "round" or "rect"')
  return { type }
}

function readShape(props: Props, allowed = '"round" or "rect"'): Shape {
  const type = props.get('shape') ?? 'round'
  if (type === 'round') {
    props.reject(['width', 'height', 'radius'], 'is only for shape "rect"; use "size"')
    return { type, size: props.length('size', { min: 'positive' }) }
  }
  if (type === 'rect') {
    props.reject(['size'], 'is only for shape "round"; use "width" and "height"')
    const width = props.length('width', { min: 'positive' })
    const height = props.length('height', { min: 'positive' })
    return { type, width, height, radius: cornerRadius(props, width, height) }
  }
  props.error(`Invalid shape ${quote(type)}; use ${allowed}`)
  return { type: 'round', size: 0 }
}

/** A corner cannot be rounder than a half circle. */
function cornerRadius(props: Props, width: number, height: number): number {
  return Math.min(props.length('radius', { min: 'zero', fallback: 0 }), width / 2, height / 2)
}

function reachesOutside(part: Part, enclosure: Enclosure): boolean {
  // A remark can also stand next to the device.
  if (part.kind === 'note') return false
  const box = boxOf(part)
  const bezel = part.kind === 'display' ? part.bezel : 0
  return (
    box.left - bezel < -EPSILON ||
    box.top - bezel < -EPSILON ||
    box.left + box.width + bezel > enclosure.width + EPSILON ||
    box.top + box.height + bezel > enclosure.height + EPSILON
  )
}

/**
 * Reads the properties of one call. A bad value is reported and replaced by a placeholder, so that
 * all mistakes in a file are found at once.
 */
class Props {
  private readonly values: Record<string, unknown>
  private readonly call: SceneCall
  private readonly isColor: IsColor
  private readonly problems: Problem[]
  private muted = false

  constructor(call: SceneCall, isColor: IsColor, problems: Problem[]) {
    this.call = call
    this.isColor = isColor
    this.problems = problems
    this.values = isRecord(call.props) ? call.props : {}
    if (!isRecord(call.props)) {
      this.error(`scene.${call.method} takes one object with named properties`)
      // Every property would be reported as missing too.
      this.muted = true
    }
  }

  error(message: string) {
    if (this.muted) return
    this.problems.push({ severity: 'error', message, position: this.call.position })
  }

  get(name: string): unknown {
    return Object.hasOwn(this.values, name) ? this.values[name] : undefined
  }

  allow(names: string[]) {
    for (const name of Object.keys(this.values)) {
      if (names.includes(name)) continue
      this.error(`Unknown property ${quote(name)} of ${this.call.method}${didYouMean(name, names)}`)
    }
  }

  reject(names: string[], reason: string) {
    for (const name of names) {
      if (this.get(name) !== undefined) this.error(`"${name}" ${reason}`)
    }
  }

  length(name: string, options: { min?: 'zero' | 'positive'; fallback?: unknown } = {}): number {
    const value = this.get(name) ?? options.fallback
    if (value === undefined) {
      this.missing(name)
      return 0
    }
    const mm = parseLength(value)
    if (mm === null) {
      this.error(`Invalid length ${quote(value)} for "${name}"; write e.g. "10mm", "0.5in" or 10`)
      return 0
    }
    if (options.min === 'positive' && mm <= 0) this.error(`"${name}" must be greater than zero`)
    if (options.min === 'zero' && mm < 0) this.error(`"${name}" must not be negative`)
    return mm
  }

  color(name: string, fallback: string): string {
    const value = this.get(name) ?? fallback
    if (typeof value === 'string' && this.isColor(value)) return value
    this.error(`Invalid colour ${quote(value)} for "${name}"`)
    return fallback
  }

  string(name: string, fallback?: string): string {
    const value = this.get(name) ?? fallback
    if (typeof value === 'string') return value
    if (value === undefined) this.missing(name)
    else this.error(`"${name}" must be a string, not ${quote(value)}`)
    return ''
  }

  printedText(): string {
    const before = this.problems.length
    const text = this.string('text')
    if (this.problems.length > before) return text
    if (text.trim() === '') this.error('"text" must not be empty')
    if (/[\n\r\u2028\u2029]/.test(text)) {
      this.error('"text" must be one line; write one scene.text for each line')
    }
    if (text.length > MAX_TEXT_LENGTH) {
      this.error(`"text" can have at most ${MAX_TEXT_LENGTH} characters`)
    }
    return text
  }

  choice<T extends string>(name: string, values: T[], fallback: T): T {
    const value = this.get(name) ?? fallback
    const found = values.find((known) => known === value)
    if (found) return found
    const list = values.map(quote).join(', ')
    this.error(`Invalid value ${quote(value)} for "${name}"; use one of ${list}`)
    return fallback
  }

  steps(): number {
    const value = this.get('steps') ?? 20
    if (isPositiveInteger(value)) return value
    this.error('"steps" must be a whole number greater than zero')
    return 20
  }

  preset() {
    const name = this.get('preset')
    if (name === undefined) return undefined
    if (typeof name === 'string' && Object.hasOwn(PANEL_PRESETS, name)) return PANEL_PRESETS[name]
    this.error(
      `Unknown display preset ${quote(name)}${didYouMean(name, Object.keys(PANEL_PRESETS))}`,
    )
    // Avoids follow-up errors about properties that the intended preset would have filled in.
    return PANEL_PRESETS['oled-0.96']
  }

  resolution(fallback?: [number, number]): [number, number] {
    const value = this.get('resolution') ?? fallback
    if (value === undefined) {
      this.missing('resolution')
    } else if (Array.isArray(value) && value.length === 2 && value.every(isPositiveInteger)) {
      if (Math.max(...value) <= MAX_RESOLUTION) return [value[0], value[1]]
      this.error(`"resolution" can be at most ${MAX_RESOLUTION} pixels per side`)
    } else {
      this.error('"resolution" must be [width, height] in whole pixels, e.g. [128, 64]')
    }
    return [1, 1]
  }

  pixels([width, height]: [number, number]): Uint8Array | null {
    const { pixels } = this.call
    return pixels instanceof Uint8Array && pixels.length === width * height ? pixels : null
  }

  displayColors(fallback: string): DisplayColors {
    const value = this.get('colors') ?? fallback
    if (typeof value === 'string' && Object.hasOwn(COLOR_PRESETS, value))
      return COLOR_PRESETS[value]
    if (!isRecord(value)) {
      const hint = didYouMean(value, Object.keys(COLOR_PRESETS))
      this.error(`Unknown colour preset ${quote(value)}${hint}`)
      return COLOR_PRESETS['oled-white']
    }
    const colors = new Props({ ...this.call, props: value }, this.isColor, this.problems)
    for (const name of Object.keys(value)) {
      if (name !== 'fg' && name !== 'bg') this.error(`Unknown property ${quote(name)} of colors`)
    }
    for (const name of ['fg', 'bg']) {
      if (colors.get(name) === undefined) this.error(`"colors" needs both "fg" and "bg"`)
    }
    return { fg: colors.color('fg', '#fff'), bg: colors.color('bg', '#000') }
  }

  private missing(name: string) {
    this.error(`Missing property "${name}" of ${this.call.method}`)
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

function didYouMean(name: unknown, known: string[]): string {
  const match = typeof name === 'string' ? suggest(name, known) : undefined
  return match ? `; did you mean "${match}"?` : ''
}

/** Shows a value from the project file in a message, cut to a readable length. */
function quote(value: unknown): string {
  const text = typeof value === 'number' ? String(value) : (JSON.stringify(value) ?? String(value))
  return text.length > 40 ? `${text.slice(0, 39)}…` : text
}
