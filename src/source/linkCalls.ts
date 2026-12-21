import type { CallExpression, Expression, Node, ObjectExpression } from 'acorn'
import type { SceneCall, SourcePosition } from '../scene/types.ts'
import { parseProject, walk } from './parse.ts'

/** One entry of the object given to a call. */
export interface PropertyLink {
  /** Null when only running the code tells the name: a spread or a computed name. */
  name: string | null
  from: number
  to: number
  valueFrom: number
  valueTo: number
  /** The source text of the value. */
  text: string
  /** What the text says, or undefined when it is not made of plain values only. */
  value: unknown
}

export interface EditableCall {
  locked: false
  /** Range of the call in the code. */
  from: number
  to: number
  /** Just after the `{` of its object. */
  objectStart: number
  properties: PropertyLink[]
  /** The values the call had when it ran. */
  recorded: Record<string, unknown>
}

/** A call that the view cannot change, and why. */
export interface LockedCall {
  locked: true
  reason: string
  /** Missing when the call was not found. */
  from?: number
  to?: number
}

export type CallLink = EditableCall | LockedCall

/**
 * Finds each recorded call in the code. The result has one link per call, in the same order. The
 * code must be free of syntax errors.
 */
export function linkCalls(code: string, calls: readonly SceneCall[]): CallLink[] {
  const expressions: CallExpression[] = []
  walk(parseProject(code), (node) => {
    if (node.type === 'CallExpression') expressions.push(node as CallExpression)
  })
  const nodes = calls.map(({ position }) => position && findCallAt(expressions, position))

  const runs = new Map<CallExpression, number>()
  for (const node of nodes) {
    if (node) runs.set(node, (runs.get(node) ?? 0) + 1)
  }

  return calls.map((call, index) => {
    const node = nodes[index]
    if (!node) return { locked: true, reason: 'its call was not found' }
    const range = { from: node.start, to: node.end }
    if (runs.get(node)! > 1) {
      return { locked: true, reason: 'its call runs more than once', ...range }
    }
    const [argument] = node.arguments
    if (argument?.type !== 'ObjectExpression' || !isRecord(call.props)) {
      return { locked: true, reason: 'its properties are not written in the call', ...range }
    }
    return {
      locked: false,
      ...range,
      objectStart: argument.start + 1,
      properties: argument.properties.map((property) => linkProperty(code, property)),
      recorded: call.props,
    }
  })
}

export type PropertyState =
  | { state: 'plain'; property: PropertyLink }
  /** Not written, but can be added. */
  | { state: 'missing' }
  | { state: 'locked' }

/** Tells whether a property of the call can be changed. */
export function findProperty(link: EditableCall, name: string): PropertyState {
  // Searched from the end, because the last one written wins.
  for (const property of link.properties.toReversed()) {
    if (property.name === null) {
      // It may set this property, and it did if the property is not written before it.
      return Object.hasOwn(link.recorded, name) || isWritten(link, name)
        ? { state: 'locked' }
        : { state: 'missing' }
    }
    if (property.name !== name) continue
    // The recorded value comes from the sandbox. If it differs, this is not the right place.
    const isSame = JSON.stringify(property.value) === JSON.stringify(link.recorded[name])
    return property.value !== undefined && isSame
      ? { state: 'plain', property }
      : { state: 'locked' }
  }
  return { state: 'missing' }
}

function isWritten(link: EditableCall, name: string): boolean {
  return link.properties.some((property) => property.name === name)
}

/**
 * Browsers put the position of a call on different characters, but always somewhere from the start
 * of `scene.button` to the bracket after it. The shortest match is the innermost call.
 */
function findCallAt(
  expressions: CallExpression[],
  position: SourcePosition,
): CallExpression | undefined {
  const line = position.line
  const column = position.column - 1
  let best: CallExpression | undefined
  for (const node of expressions) {
    const { start, end } = node.callee.loc!
    const startsAfter = start.line > line || (start.line === line && start.column > column)
    const endsBefore = end.line < line || (end.line === line && end.column < column)
    if (startsAfter || endsBefore) continue
    if (!best || length(node.callee) < length(best.callee)) best = node
  }
  return best
}

function length(node: Node): number {
  return node.end - node.start
}

type ObjectEntry = ObjectExpression['properties'][number]

function linkProperty(code: string, property: ObjectEntry): PropertyLink {
  const { start: from, end: to } = property
  if (property.type === 'SpreadElement') {
    return { name: null, from, to, valueFrom: from, valueTo: to, text: '', value: undefined }
  }
  const { key, value, computed, shorthand, kind, method } = property
  const keyName = key.type === 'Identifier' ? key.name : plainValue(key)
  const isPlain = !shorthand && !method && kind === 'init'
  return {
    name: computed ? null : String(keyName),
    from,
    to,
    valueFrom: value.start,
    valueTo: value.end,
    text: code.slice(value.start, value.end),
    value: isPlain ? plainValue(value) : undefined,
  }
}

/** The value of a string, number or boolean, or of an array or object of them. */
function plainValue(node: Node): unknown {
  const expression = node as Expression
  switch (expression.type) {
    case 'Literal':
      return ['string', 'number', 'boolean'].includes(typeof expression.value)
        ? expression.value
        : undefined
    case 'UnaryExpression': {
      const value = plainValue(expression.argument)
      return expression.operator === '-' && typeof value === 'number' ? -value : undefined
    }
    case 'ArrayExpression': {
      const items = expression.elements.map((item) => (item ? plainValue(item) : undefined))
      return items.includes(undefined) ? undefined : items
    }
    case 'ObjectExpression': {
      const entries: [string, unknown][] = []
      for (const property of expression.properties) {
        const { name, value } = linkProperty('', property)
        if (name === null || value === undefined) return undefined
        entries.push([name, value])
      }
      return Object.fromEntries(entries)
    }
    default:
      return undefined
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
