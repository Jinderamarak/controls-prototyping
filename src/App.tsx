import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { CodeEditor, type CodeEditorHandle } from './components/CodeEditor.tsx'
import { FileBar, type Storage } from './components/FileBar.tsx'
import { BrowserProjectLink, LocalAccessDialog } from './components/LocalAccessDialog.tsx'
import { PanelView } from './components/PanelView.tsx'
import { ProblemList } from './components/ProblemList.tsx'
import { SidePanel } from './components/SidePanel.tsx'
import { Toolbar, type Mode } from './components/Toolbar.tsx'
import { EXAMPLE } from './example.ts'
import type { FileEvent } from './link/fileLink.ts'
import { readLinkAddress, useFileLink } from './link/useFileLink.ts'
import { addCall, deleteCall, setProperties, type PropertyChanges } from './source/edits.ts'
import { loadProject, loadSettings, saveProject, saveSettings, type Settings } from './storage.ts'
import { useScene, type Source } from './useScene.ts'
import { getLink, type Item } from './view/item.ts'
import { newPartProperties, type PartKind } from './view/newPart.ts'

/** Typing is written to the linked file after this pause. */
const FILE_SAVE_PAUSE_MS = 300

const Preview3D = lazy(() =>
  import('./components/Preview3D.tsx').catch(() => ({
    default: () => <p className="stage message">The 3D view could not be loaded</p>,
  })),
)

export function App() {
  /** The agent's bridge, when the page was opened with its link. */
  const [linkAddress] = useState(readLinkAddress)
  /** What the editor starts with; a new key starts it again, with a fresh undo history. */
  const [opened, setOpened] = useState(() =>
    linkAddress ? null : { key: 'browser', code: loadProject() ?? EXAMPLE },
  )
  const [source, setSource] = useState<Source>({ code: opened?.code ?? '', isTyped: false })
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

  const { picture, problems, checkedCode, sendEvent } = useScene(source, isTrying ? attempt : null)
  const isCurrent = picture?.code === source.code
  const hasErrors = problems.some(({ severity }) => severity === 'error')
  const selectedPart = typeof selection === 'number' ? picture?.scene.parts[selection] : undefined
  // The selected part may have been removed in the code, and the 3D view has no notes.
  const isShown = selectedPart && !(mode === '3d' && selectedPart.kind === 'note')
  const selected = selection === 'enclosure' || isShown ? selection : null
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

  const onFile = ({ path, text, isNewPath, hadUnsaved }: FileEvent) => {
    if (isNewPath) {
      setOpened({ key: path, code: text })
      setSource({ code: text, isTyped: false })
      select(null)
      return
    }
    editor.current?.sync(text)
    if (hadUnsaved) {
      setNotice('The file changed while you were editing it. Undo brings your last change back.')
    }
  }
  const fileLink = useFileLink(linkAddress, onFile)
  const { access } = fileLink
  const storage: Storage = linkAddress
    ? { kind: 'file', link: fileLink.state }
    : { kind: 'browser', isSaved }

  // Tells the agent what is wrong with the file it wrote.
  // Sent again for another file, even when its text is the same.
  const { checked } = fileLink
  const openedKey = opened?.key
  useEffect(() => {
    if (openedKey && checkedCode !== null && checkedCode === source.code) {
      checked(checkedCode, problems)
    }
  }, [checked, checkedCode, problems, source.code, openedKey])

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
      {(access === 'ask' || access === 'waiting' || access === 'blocked') && (
        <LocalAccessDialog access={access} onConnect={fileLink.connect} />
      )}
      <section className="pane" aria-label="Code">
        <FileBar
          code={source.code}
          storage={storage}
          onImport={(code) => {
            editor.current?.replace(code)
            select(null)
          }}
        />
        {opened ? (
          <CodeEditor
            key={opened.key}
            ref={editor}
            initialCode={opened.code}
            problems={problems}
            onChange={(code, isTyped) => {
              setSource({ code, isTyped })
              if (linkAddress) fileLink.save(code, isTyped ? FILE_SAVE_PAUSE_MS : 0)
              else setIsSaved(saveProject(code))
            }}
          />
        ) : (
          <LinkMessage status={fileLink.state.status} />
        )}
        {opened && (
          <ProblemList
            problems={problems}
            onSelect={(position) => editor.current?.reveal(position)}
          />
        )}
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
                  <Preview3D scene={picture.scene} selected={selected} onSelect={select} />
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

/** Shown instead of the code until the agent's bridge sends the file. */
function LinkMessage({ status }: { status: string }) {
  if (status === 'connecting')
    return <p className="code-editor message">Connecting to the agent…</p>
  return (
    <div className="code-editor message">
      <p>
        The agent's bridge cannot be reached. It runs only while the agent's session is open, and
        each session has its own link: ask the agent for a new one.
      </p>
      <p>
        Some browsers, such as Safari, may also block connections from a website to this computer.
        If a new link does not help, open it in another browser.
      </p>
      <p>
        <BrowserProjectLink />
      </p>
    </div>
  )
}
