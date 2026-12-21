import { isolateHistory, redo, undo } from '@codemirror/commands'
import { javascript, javascriptLanguage } from '@codemirror/lang-javascript'
import { lintGutter, setDiagnostics, type Diagnostic } from '@codemirror/lint'
import { Compartment, type Text } from '@codemirror/state'
import { oneDark } from '@codemirror/theme-one-dark'
import { basicSetup, EditorView } from 'codemirror'
import { useEffect, useEffectEvent, useImperativeHandle, useRef, type Ref } from 'react'
import type { Problem, SourcePosition } from '../scene/types.ts'
import { createSceneCompletion } from '../completion/sceneCompletion.ts'
import { icons } from '../icons/iconLibrary.ts'
import { difference } from '../source/difference.ts'
import type { TextEdit } from '../source/edits.ts'

export interface CodeEditorHandle {
  /** Puts the cursor at the position and scrolls to it. */
  reveal(position: SourcePosition): void
  /** Makes the edits as one undo step; returns false if the text is no longer `code`. */
  edit(code: string, edits: TextEdit[]): boolean
  /** Replaces the whole text, which can be undone. */
  replace(code: string): void
  /** Takes over text changed elsewhere; only what differs is replaced, so the cursor stays. */
  sync(code: string): void
}

interface CodeEditorProps {
  initialCode: string
  problems: Problem[]
  /** `isTyped` is false for changes that come from the view and for undo. */
  onChange: (code: string, isTyped: boolean) => void
  ref?: Ref<CodeEditorHandle>
}

const sceneCompletion = createSceneCompletion(icons)

/** The editor owns the text; `initialCode` is only read once. */
export function CodeEditor({ initialCode, problems, onChange, ref }: CodeEditorProps) {
  const container = useRef<HTMLDivElement>(null)
  const editor = useRef<EditorView>(null)
  const handleChange = useEffectEvent(onChange)
  const getInitialCode = useEffectEvent(() => initialCode)

  useEffect(() => {
    const dark = window.matchMedia('(prefers-color-scheme: dark)')
    const theme = new Compartment()
    const currentTheme = () => (dark.matches ? oneDark : [])

    const view = new EditorView({
      parent: container.current!,
      doc: getInitialCode(),
      extensions: [
        basicSetup,
        javascript(),
        javascriptLanguage.data.of({ autocomplete: sceneCompletion }),
        lintGutter(),
        theme.of(currentTheme()),
        EditorView.contentAttributes.of({ 'aria-label': 'Project code' }),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return
          const isTyped = update.transactions.some(
            (transaction) => transaction.isUserEvent('input') || transaction.isUserEvent('delete'),
          )
          handleChange(update.state.doc.toString(), isTyped)
        }),
      ],
    })
    editor.current = view

    const updateTheme = () => view.dispatch({ effects: theme.reconfigure(currentTheme()) })
    // A drag leaves the focus outside the editor, where undo has to work as well.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || view.hasFocus) return
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return
      // A field with a value that is not in the code yet has an undo of its own.
      if (event.target instanceof HTMLInputElement && event.target.dataset.draft === 'true') return
      const key = event.key.toLowerCase()
      const command = key === 'y' || (key === 'z' && event.shiftKey) ? redo : key === 'z' && undo
      if (command && command(view)) event.preventDefault()
    }
    dark.addEventListener('change', updateTheme)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      dark.removeEventListener('change', updateTheme)
      view.destroy()
      editor.current = null
    }
  }, [])

  useEffect(() => {
    const view = editor.current
    if (!view) return
    const diagnostics = problems.flatMap((problem) => toDiagnostic(problem, view.state.doc))
    view.dispatch(setDiagnostics(view.state, diagnostics))
  }, [problems])

  useImperativeHandle(ref, () => ({
    reveal(position) {
      const view = editor.current
      if (!view) return
      const anchor = toOffset(position, view.state.doc)
      view.dispatch({ selection: { anchor }, scrollIntoView: true })
      view.focus()
    },
    edit(code, edits) {
      const view = editor.current
      if (view?.state.doc.toString() !== code) return false
      view.dispatch({
        changes: edits,
        annotations: isolateHistory.of('full'),
        userEvent: 'move.part',
      })
      return true
    },
    replace(code) {
      const view = editor.current
      view?.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: code },
        selection: { anchor: 0 },
        annotations: isolateHistory.of('full'),
        scrollIntoView: true,
      })
    },
    sync(code) {
      const view = editor.current
      if (!view) return
      const change = difference(view.state.doc.toString(), code)
      if (!change) return
      view.dispatch({ changes: change, annotations: isolateHistory.of('full'), userEvent: 'sync' })
    },
  }))

  return <div className="code-editor" ref={container} />
}

/** The text may have changed since the position was found, so it is kept within the document. */
function toOffset({ line, column }: SourcePosition, doc: Text): number {
  const { from, to } = doc.line(Math.min(line, doc.lines))
  return Math.min(from + column - 1, to)
}

function toDiagnostic({ position, severity, message }: Problem, doc: Text): Diagnostic[] {
  if (!position) return []
  const from = toOffset(position, doc)
  return [{ from, to: doc.lineAt(from).to, severity, message }]
}
