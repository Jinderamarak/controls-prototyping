import { isolateHistory, redo, undo } from '@codemirror/commands'
import { javascript } from '@codemirror/lang-javascript'
import { lintGutter, setDiagnostics, type Diagnostic } from '@codemirror/lint'
import { Compartment, type Text } from '@codemirror/state'
import { oneDark } from '@codemirror/theme-one-dark'
import { basicSetup, EditorView } from 'codemirror'
import { useEffect, useEffectEvent, useImperativeHandle, useRef, type Ref } from 'react'
import type { Problem, SourcePosition } from '../scene/types.ts'
import type { TextEdit } from '../source/lengthLiteral.ts'

export interface CodeEditorHandle {
  /** Puts the cursor at the position and scrolls to it. */
  reveal(position: SourcePosition): void
  /** Makes the edits as one undo step; returns false if the text is no longer `code`. */
  edit(code: string, edits: TextEdit[]): boolean
}

interface CodeEditorProps {
  initialCode: string
  problems: Problem[]
  onChange: (code: string) => void
  ref?: Ref<CodeEditorHandle>
}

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
        lintGutter(),
        theme.of(currentTheme()),
        EditorView.contentAttributes.of({ 'aria-label': 'Project code' }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) handleChange(update.state.doc.toString())
        }),
      ],
    })
    editor.current = view

    const updateTheme = () => view.dispatch({ effects: theme.reconfigure(currentTheme()) })
    // A drag leaves the focus outside the editor, where undo has to work as well.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || view.hasFocus) return
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return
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
