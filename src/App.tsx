import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { CodeEditor, type CodeEditorHandle } from './components/CodeEditor.tsx'
import { FileBar } from './components/FileBar.tsx'
import { PanelView } from './components/PanelView.tsx'
import { ProblemList } from './components/ProblemList.tsx'
import { SidePanel } from './components/SidePanel.tsx'
import { Toolbar, type Mode } from './components/Toolbar.tsx'
import { EXAMPLE } from './example.ts'
import { addCall, deleteCall, setProperties, type PropertyChanges } from './source/edits.ts'
import { loadProject, loadSettings, saveProject, saveSettings, type Settings } from './storage.ts'
import { useScene, type Source } from './useScene.ts'
import { getLink, type Item } from './view/item.ts'
import { newPartProperties, type PartKind } from './view/newPart.ts'

const Preview3D = lazy(() =>
  import('./components/Preview3D.tsx').catch(() => ({
    default: () => <p className="stage message">The 3D view could not be loaded</p>,
  })),
)

export function App() {
  const [initialCode] = useState(() => loadProject() ?? EXAMPLE)
  const [source, setSource] = useState<Source>({ code: initialCode, isTyped: false })
  const [isSaved, setIsSaved] = useState(true)
  const [settings, setSettings] = useState(loadSettings)
  const [selection, setSelection] = useState<Item | null>(null)
  const [notice, setNotice] = useState('')
  const [mode, setMode] = useState<Mode>('edit')
  const isTrying = mode === 'try'
  /** Counts the restarts while trying. */
  const [attempt, setAttempt] = useState(0)
  /** Where the call of a part just added starts, until there is a picture with it. */
  const added = useRef<{ code: string; callFrom: number }>(null)
  const editor = useRef<CodeEditorHandle>(null)

  const { picture, problems, sendEvent } = useScene(source, isTrying ? attempt : null)
  const isCurrent = picture?.code === source.code
  const hasErrors = problems.some(({ severity }) => severity === 'error')
  // The selected part may have been removed in the code.
  const selected =
    selection === 'enclosure' || (selection !== null && picture?.scene.parts[selection])
      ? selection
      : null
  // The panel is always there, because the view would move under the pointer if it came and went.
  const shown = selected ?? 'enclosure'

  useEffect(() => {
    const expected = added.current
    if (!expected || picture?.code !== expected.code) return
    added.current = null
    const index = picture.scene.parts.findIndex(
      ({ callIndex }) => picture.links[callIndex].from === expected.callFrom,
    )
    if (index >= 0) setSelection(index)
  }, [picture])

  const select = (item: Item | null) => {
    setSelection(item)
    setNotice('')
  }

  const change = (item: Item, changes: PropertyChanges): boolean => {
    if (!picture) return false
    const link = getLink(picture, item)
    const edits = link.locked ? null : setProperties(link, changes)
    if (!edits || edits.length === 0) return false
    return editor.current?.edit(picture.code, edits) ?? false
  }

  const add = (kind: PartKind) => {
    if (!picture) return
    const { scene, links, code } = picture
    const properties = newPartProperties(scene, kind, settings.unit, settings.grid)
    const { edit, callFrom } = addCall(code, links, kind, properties)
    if (!editor.current?.edit(code, [edit])) return
    const newCode = code.slice(0, edit.from) + edit.insert + code.slice(edit.to)
    added.current = { code: newCode, callFrom }
    setNotice('')
  }

  const remove = (item: Item) => {
    if (!picture) return
    const link = getLink(picture, item)
    if (item === 'enclosure') return setNotice('The enclosure cannot be deleted')
    if (link.locked) return setNotice(`This part is edited in code, because ${link.reason}`)
    const result = deleteCall(picture.code, link.from)
    if ('reason' in result) {
      setNotice(`This part has to be deleted in code, because ${result.reason}`)
    } else if (editor.current?.edit(picture.code, result.edits)) select(null)
  }

  const reveal = (item: Item) => {
    if (!picture) return
    const { from } = getLink(picture, item)
    if (from === undefined) return
    const lines = picture.code.slice(0, from).split('\n')
    editor.current?.reveal({ line: lines.length, column: lines.at(-1)!.length + 1 })
  }

  return (
    <main className="layout">
      <section className="pane" aria-label="Code">
        <FileBar
          code={source.code}
          isSaved={isSaved}
          onImport={(code) => {
            editor.current?.replace(code)
            select(null)
          }}
        />
        <CodeEditor
          ref={editor}
          initialCode={initialCode}
          problems={problems}
          onChange={(code, isTyped) => {
            setSource({ code, isTyped })
            setIsSaved(saveProject(code))
          }}
        />
        <ProblemList
          problems={problems}
          onSelect={(position) => editor.current?.reveal(position)}
        />
      </section>
      <section className="pane" aria-label="Preview">
        <Toolbar
          settings={settings}
          canAdd={picture !== null && !hasErrors}
          mode={mode}
          onMode={(next) => {
            setMode(next)
            setNotice('')
          }}
          onRestart={() => setAttempt((last) => last + 1)}
          onAdd={add}
          onSettings={(next: Settings) => {
            setSettings(next)
            saveSettings(next)
          }}
        />
        {picture && (
          <div className="workspace">
            {notice && (
              <p className="notice" role="alert">
                {notice}
              </p>
            )}
            <div className="view">
              {mode === '3d' ? (
                <Suspense fallback={<p className="stage message">Loading the 3D view…</p>}>
                  <Preview3D scene={picture.scene} />
                </Suspense>
              ) : (
                <PanelView
                  picture={picture}
                  editable={isCurrent}
                  selected={selected}
                  unit={settings.unit}
                  grid={settings.grid}
                  onSelect={select}
                  onChange={change}
                  onDelete={remove}
                  trial={isTrying ? { isStopped: hasErrors, onEvent: sendEvent } : null}
                />
              )}
            </div>
            {!isTrying && (
              <SidePanel
                key={shown}
                picture={picture}
                item={shown}
                unit={settings.unit}
                hasErrors={hasErrors}
                onChange={(changes) => change(shown, changes)}
                onReveal={() => reveal(shown)}
                onDelete={() => remove(shown)}
              />
            )}
          </div>
        )}
      </section>
    </main>
  )
}
