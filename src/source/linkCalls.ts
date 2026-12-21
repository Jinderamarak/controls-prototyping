import { parse, type CallExpression, type Expression, type Node } from 'acorn'
import type { SceneCall, SourcePosition } from '../scene/types.ts'
import { readLengthLiteral, type LengthLiteral } from './lengthLiteral.ts'

/** Whether the view can move what a call created, and where its position is written. */
export type Placement =
  { locked: false; x: LengthLiteral; y: LengthLiteral } | { locked: true; reason: string }

/**
 * Finds each recorded call in the code. The result has one placement per call, in the same order.
 * The code must be free of syntax errors.
 */
export function linkCalls(code: string, calls: readonly SceneCall[]): Placement[] {
  const program = parse(code, { ecmaVersion: 'latest', sourceType: 'module', locations: true })
  const expressions = findCallExpressions(program)
  const nodes = calls.map(({ position }) => position && findCallAt(expressions, position))

  const runs = new Map<CallExpression, number>()
  for (const node of nodes) {
    if (node) runs.set(node, (runs.get(node) ?? 0) + 1)
  }

  return calls.map((call, index) => {
    const node = nodes[index]
    if (!node) return { locked: true, reason: 'its call was not found' }
    if (runs.get(node)! > 1) return { locked: true, reason: 'its call runs more than once' }
    const x = findLength(code, node, call, 'x')
    const y = findLength(code, node, call, 'y')
    if (!x || !y) return { locked: true, reason: 'its position is not a plain value' }
    return { locked: false, x, y }
  })
}

function findCallExpressions(root: Node): CallExpression[] {
  const found: CallExpression[] = []
  const visit = (value: unknown) => {
    if (Array.isArray(value)) value.forEach(visit)
    else if (isNode(value)) {
      if (value.type === 'CallExpression') found.push(value as CallExpression)
      Object.values(value).forEach(visit)
    }
  }
  visit(root)
  return found
}

function isNode(value: unknown): value is Node {
  return typeof value === 'object' && value !== null && 'type' in value && 'start' in value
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

/** The property's value in the call's object, if it is a plain string or number. */
function findLength(
  code: string,
  node: CallExpression,
  call: SceneCall,
  name: string,
): LengthLiteral | null {
  const [argument] = node.arguments
  if (argument?.type !== 'ObjectExpression') return null

  // Searched from the end, because the last one written wins.
  for (const property of argument.properties.toReversed()) {
    // Either may set the property under a name that only running the code tells.
    if (property.type === 'SpreadElement' || property.computed) return null
    const key = property.key.type === 'Identifier' ? property.key.name : literalValue(property.key)
    if (key !== name) continue

    const { value } = property
    const written = literalValue(value)
    // The recorded value comes from the sandbox. If it differs, this is not the right place.
    if (
      written === undefined ||
      written !== (call.props as Record<string, unknown> | null)?.[name]
    ) {
      return null
    }
    return readLengthLiteral(code.slice(value.start, value.end), written, value.start)
  }
  return null
}

function literalValue(node: Expression): unknown {
  if (node.type === 'Literal') return node.value
  if (
    node.type === 'UnaryExpression' &&
    node.operator === '-' &&
    node.argument.type === 'Literal' &&
    typeof node.argument.value === 'number'
  ) {
    return -node.argument.value
  }
  return undefined
}
