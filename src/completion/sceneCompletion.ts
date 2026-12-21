import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import { syntaxTree } from '@codemirror/language'
import type { Text } from '@codemirror/state'
import type { IconLibrary } from '../icons/iconLibrary.ts'
import { COLOR_PRESETS, PANEL_PRESETS } from '../scene/presets.ts'
import { PROPERTIES } from '../scene/schema.ts'

type SyntaxNode = ReturnType<ReturnType<typeof syntaxTree>['resolveInner']>

const SCENE_METHODS: Record<string, string> = {
  enclosure: '({ width, height, … })',
  display: '({ x, y, preset, … })',
  button: '({ x, y, size, … })',
  encoder: '({ x, y, size, … })',
  text: '({ x, y, text, height, … })',
  note: '({ x, y, text, … })',
  every: '(ms, fn)',
  after: '(ms, fn)',
}

const PRESS_EVENTS = { onPress: '(fn)', onRelease: '(fn)' }
const PART_METHODS: Record<string, Record<string, string>> = {
  display: { draw: '((d) => { … })' },
  button: PRESS_EVENTS,
  encoder: { ...PRESS_EVENTS, onTurn: '((steps) => { … })' },
}

const DRAWING_METHODS: Record<string, string> = {
  width: 'pixels',
  height: 'pixels',
  pixel: '(x, y)',
  line: '(x1, y1, x2, y2)',
  rectangle: '(x, y, width, height)',
  filledRectangle: '(x, y, width, height)',
  circle: '(x, y, radius)',
  filledCircle: '(x, y, radius)',
  text: '(x, y, text)',
  icon: '(x, y, name)',
}

const DRAWING_OPTIONS: Record<string, string[]> = {
  text: ['color', 'font', 'align'],
  icon: ['color', 'size'],
}

/** Values by property name, for parts and for drawing options. */
const PART_VALUES: Record<string, string[]> = {
  shape: ['round', 'rect'],
  preset: Object.keys(PANEL_PRESETS),
  colors: Object.keys(COLOR_PRESETS),
  align: ['left', 'center', 'right'],
  font: ['sans', 'serif', 'mono'],
}
const NOTE_VALUES: Record<string, string[]> = { shape: ['point', 'round', 'rect'] }
const DRAWING_VALUES: Record<string, string[]> = {
  color: ['on', 'off'],
  font: ['small', 'medium', 'large'],
  align: ['left', 'center', 'right'],
}

/** Completes the scene language: methods, properties, presets and icon names. */
export function createSceneCompletion(icons: IconLibrary) {
  return async (context: CompletionContext): Promise<CompletionResult | null> => {
    const { doc } = context.state
    const node = syntaxTree(context.state).resolveInner(context.pos, -1)

    if (node.name === 'String') return completeString(node, context, icons)

    if (node.name === '.' || (node.name === 'PropertyName' && node.parent)) {
      const owner = node.parent?.firstChild
      if (node.parent?.name !== 'MemberExpression' || !owner) return null
      const members = findMembers(owner, doc)
      if (!members) return null
      return {
        from: node.name === '.' ? context.pos : node.from,
        options: Object.entries(members).map(([label, detail]) => ({
          label,
          detail,
          type: detail.startsWith('(') ? 'method' : 'property',
        })),
        validFor: /^\w*$/,
      }
    }

    const object = findObject(node)
    if (!object) return null
    // Only where a name goes: at the start, after a comma or in a name being written.
    const isName = node.name === 'PropertyDefinition'
    const before = doc.sliceString(object.from, isName ? node.from : context.pos)
    if (!/[{,]\s*$/.test(before) || (!isName && !context.explicit && /,$/.test(before))) return null
    const call = findCall(object, doc)
    const names = call && propertiesOf(call)
    if (!names) return null
    const written = object
      .getChildren('Property')
      .map((property) => property.firstChild!)
      .filter((name) => name.from !== node.from)
      .map((name) => doc.sliceString(name.from, name.to))
    return {
      from: isName ? node.from : context.pos,
      options: names
        .filter((name) => !written.includes(name))
        .map((label) => ({ label, type: 'property', apply: `${label}: ` })),
      validFor: /^\w*$/,
    }
  }
}

async function completeString(
  node: SyntaxNode,
  context: CompletionContext,
  icons: IconLibrary,
): Promise<CompletionResult | null> {
  const { doc } = context.state
  // Inside the quotes; the closing one may be missing.
  const from = node.from + 1
  if (context.pos < from) return null
  const quote = doc.sliceString(node.from, from)
  const isClosed = node.to > from && doc.sliceString(node.to - 1, node.to) === quote
  const to = isClosed ? node.to - 1 : node.to
  if (context.pos > to) return null
  const result = (options: Completion[]) => ({ from, to, options, validFor: /^[\w.:-]*$/ })
  const parent = node.parent

  if (parent?.name === 'ArgList') {
    const call = readCall(parent.parent, doc)
    if (call?.kind !== 'drawing' || call.method !== 'icon') return null
    try {
      await icons.load()
    } catch {
      return null
    }
    return result(icons.names.map((label) => ({ label, type: 'constant' })))
  }

  if (parent?.name !== 'Property' || !parent.parent) return null
  const call = findCall(parent.parent, doc)
  const name = parent.firstChild && doc.sliceString(parent.firstChild.from, parent.firstChild.to)
  const values = call && name && valuesOf(call)[name]
  return values ? result(values.map((label) => ({ label, type: 'constant' }))) : null
}

function findObject(node: SyntaxNode): SyntaxNode | null {
  if (node.name === 'ObjectExpression') return node
  const { parent } = node
  if (parent?.name === 'ObjectExpression') return parent
  if (node.name === 'PropertyDefinition') return parent?.parent ?? null
  return null
}

interface Call {
  kind: 'part' | 'drawing'
  method: string
}

function propertiesOf({ kind, method }: Call): string[] | null {
  if (kind === 'drawing') return DRAWING_OPTIONS[method] ?? ['color']
  return Object.hasOwn(PROPERTIES, method) ? PROPERTIES[method as keyof typeof PROPERTIES] : null
}

function valuesOf({ kind, method }: Call): Record<string, string[]> {
  if (kind === 'drawing') return DRAWING_VALUES
  return method === 'note' ? NOTE_VALUES : PART_VALUES
}

/** The call that an object is given to. */
function findCall(object: SyntaxNode, doc: Text): Call | null {
  return object.parent?.name === 'ArgList' ? readCall(object.parent.parent, doc) : null
}

function readCall(call: SyntaxNode | null, doc: Text): Call | null {
  const callee = call?.name === 'CallExpression' ? call.firstChild : null
  if (callee?.name !== 'MemberExpression' || !callee.firstChild || !callee.lastChild) return null
  const method = doc.sliceString(callee.lastChild.from, callee.lastChild.to)
  const owner = callee.firstChild
  if (owner.name !== 'VariableName') return null
  if (doc.sliceString(owner.from, owner.to) === 'scene') return { kind: 'part', method }
  return findMembers(owner, doc) === DRAWING_METHODS ? { kind: 'drawing', method } : null
}

/** What can follow the dot after a variable. */
function findMembers(owner: SyntaxNode, doc: Text): Record<string, string> | null {
  if (owner.name !== 'VariableName') return null
  const name = doc.sliceString(owner.from, owner.to)
  if (name === 'scene') return SCENE_METHODS

  // The parameter of a draw callback around this place.
  for (let node = owner.parent; node; node = node.parent) {
    if (node.name !== 'ArrowFunction' && node.name !== 'FunctionExpression') continue
    const parameters = node.getChild('ParamList')
    const call = node.parent?.name === 'ArgList' ? node.parent.parent : null
    const callee = call?.firstChild
    if (!parameters || !callee || !/\.\s*draw$/.test(doc.sliceString(callee.from, callee.to))) {
      continue
    }
    const text = doc.sliceString(parameters.from, parameters.to)
    if (text.replace(/[()\s]/g, '') === name) return DRAWING_METHODS
  }

  // A variable that holds a part. The name comes from the code, so it cannot hold special signs
  // other than `$`.
  const pattern = `\\b(?:const|let|var)\\s+${name.replaceAll('$', '\\$')}\\s*=\\s*scene\\.(\\w+)`
  const kind = new RegExp(pattern).exec(doc.toString())?.[1]
  return kind && Object.hasOwn(PART_METHODS, kind) ? PART_METHODS[kind] : null
}
