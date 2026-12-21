import type { AnyNode, Identifier, Node, Statement } from 'acorn'
import { findProperty, type CallLink, type EditableCall } from './linkCalls.ts'
import { parseProject, walk } from './parse.ts'

/** The calls that return nothing, so a variable for them would be of no use. */
const WITHOUT_RESULT = ['text', 'note']

export interface TextEdit {
  from: number
  to: number
  insert: string
}

/** New source text by property name; null removes the property. */
export type PropertyChanges = Record<string, string | null>

/** Changes properties of one call and nothing around them. Null when one of them is locked. */
export function setProperties(link: EditableCall, changes: PropertyChanges): TextEdit[] | null {
  const edits: TextEdit[] = []
  const added: string[] = []
  const removed = new Set<string>()

  for (const [name, text] of Object.entries(changes)) {
    const found = findProperty(link, name)
    if (found.state === 'locked') return null
    if (text === null) removed.add(name)
    else if (found.state === 'missing') added.push(`${name}: ${text}`)
    else if (found.property.text !== text) {
      const { valueFrom, valueTo } = found.property
      edits.push({ from: valueFrom, to: valueTo, insert: text })
    }
  }

  const { properties } = link
  const isRemoved = ({ name }: { name: string | null }) => name !== null && removed.has(name)
  const firstKept = properties.findIndex((property) => !isRemoved(property))
  properties.forEach((property, index) => {
    if (!isRemoved(property)) return
    // The comma goes with it: the one before, or the one after when nothing is left before.
    const isLeading = firstKept === -1 || index < firstKept
    const from = isLeading ? property.from : properties[index - 1].to
    const to = isLeading ? (properties[index + 1]?.from ?? property.to) : property.to
    edits.push({ from, to, insert: '' })
  })

  if (added.length > 0) {
    const last = properties.at(-1)
    const list = added.join(', ')
    if (!last) edits.push({ from: link.objectStart, to: link.objectStart, insert: ` ${list} ` })
    else {
      const insert = firstKept === -1 ? list : `, ${list}`
      edits.push({ from: last.to, to: last.to, insert })
    }
  }
  return edits.sort((a, b) => a.from - b.from || a.to - b.to)
}

/**
 * Inserts a call after the last statement that made a part, so before the drawing code. Returns
 * where the new call will start as well.
 */
export function addCall(
  code: string,
  links: readonly CallLink[],
  kind: string,
  properties: string,
): { edit: TextEdit; callFrom: number } {
  const starts = links.flatMap(({ from }) => (from === undefined ? [] : [from]))
  const statement = parseProject(code).body.findLast(({ start, end }) =>
    starts.some((from) => from >= start && from < end),
  )
  let at = statement?.end ?? code.length
  if (statement) {
    // A comment behind the statement stays with it.
    const comment = /^[^\S\n]*(?:\/\/[^\n]*)?(?=\n|$)/.exec(code.slice(at))
    if (comment) at += comment[0].length
  }

  let number = 1
  while (new RegExp(`\\b${kind}${number}\\b`).test(code)) number++
  const newline = at === 0 || (!statement && code.endsWith('\n')) ? '' : '\n'
  const variable = WITHOUT_RESULT.includes(kind) ? '' : `const ${kind}${number} = `
  const declaration = newline + variable
  const insert = `${declaration}scene.${kind}({ ${properties} });${statement ? '' : '\n'}`
  return { edit: { from: at, to: at, insert }, callFrom: at + declaration.length }
}

/**
 * Removes the statement with the call that starts at `callFrom`, and the ones that only use its
 * variable, such as `main.draw(...)`.
 */
export function deleteCall(
  code: string,
  callFrom: number,
): { edits: TextEdit[] } | { reason: string } {
  const program = parseProject(code)
  let own: Statement | undefined
  let variable: string | undefined
  walk(program, (node, ancestors) => {
    if (node.type !== 'CallExpression' || node.start !== callFrom || own) return
    const statement = findOwnStatement(node, ancestors)
    if (!statement) return
    own = statement.node
    variable = statement.variable
  })
  if (!own) return { reason: 'its call is part of a larger statement' }

  const statements = [own]
  let otherLine: number | undefined
  if (variable !== undefined) {
    walk(program, (node, ancestors) => {
      if (node.type !== 'Identifier' || (node as Identifier).name !== variable) return
      if (isPropertyName(node, ancestors)) return
      if (statements.some(({ start, end }) => node.start >= start && node.end <= end)) return
      const user = findOwnStatement(node, ancestors)
      if (user && user.variable === undefined && ancestors.at(-1)?.type === 'MemberExpression') {
        statements.push(user.node)
      } else otherLine ??= node.loc!.start.line
    })
  }
  if (otherLine !== undefined) return { reason: `"${variable}" is also used on line ${otherLine}` }
  return {
    edits: statements.map((node) => wholeLines(code, node)).sort((a, b) => a.from - b.from),
  }
}

/**
 * The statement that does nothing but this: `scene.button()`, `const a = scene.button()`, also with
 * further calls behind it. Undefined when more depends on it.
 */
function findOwnStatement(
  start: Node,
  ancestors: readonly Node[],
): { node: Statement; variable?: string } | undefined {
  let child = start
  let variable: string | undefined
  for (let index = ancestors.length - 1; index >= 0; index--) {
    // The parser's types do not narrow by a plain node's `type`.
    const node = ancestors[index] as AnyNode
    const parent = ancestors[index - 1] as AnyNode | undefined
    if (node.type === 'MemberExpression' && node.object === child) child = node
    else if (node.type === 'CallExpression' && node.callee === child) child = node
    else if (node.type === 'VariableDeclarator' && node.init === child) {
      if (node.id.type !== 'Identifier') return undefined
      variable = node.id.name
      child = node
    } else if (
      node.type === 'ExpressionStatement' ||
      (node.type === 'VariableDeclaration' && node.declarations.length === 1)
    ) {
      // Elsewhere, such as after `if (...)`, a statement cannot simply be missing.
      const inList = parent?.type === 'Program' || parent?.type === 'BlockStatement'
      return inList ? { node, variable } : undefined
    } else return undefined
  }
  return undefined
}

function isPropertyName(node: Node, ancestors: readonly Node[]): boolean {
  const parent = ancestors.at(-1) as AnyNode | undefined
  if (parent?.type === 'MemberExpression') return parent.property === node && !parent.computed
  if (parent?.type === 'Property') {
    return parent.key === node && !parent.computed && !parent.shorthand
  }
  return false
}

/** Takes the lines of a statement completely, with a comment behind it, if nothing else is there. */
function wholeLines(code: string, { start, end }: Node): TextEdit {
  const before = /(?:^|\n)([^\S\n]*)$/.exec(code.slice(0, start))
  const after = /^[^\S\n]*(?:\/\/[^\n]*)?(\n|$)/.exec(code.slice(end))
  if (!before || !after) return { from: start, to: end, insert: '' }
  return { from: start - before[1].length, to: end + after[0].length, insert: '' }
}
