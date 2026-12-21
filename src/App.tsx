import { useRef, useState } from 'react'
import { CodeEditor, type CodeEditorHandle } from './components/CodeEditor.tsx'
import { PanelView } from './components/PanelView.tsx'
import { ProblemList } from './components/ProblemList.tsx'
import { EXAMPLE } from './example.ts'
import { useScene } from './useScene.ts'

export function App() {
  const [code, setCode] = useState(EXAMPLE)
  const { picture, problems } = useScene(code)
  const editor = useRef<CodeEditorHandle>(null)

  return (
    <main className="layout">
      <section className="pane" aria-label="Code">
        <CodeEditor ref={editor} initialCode={EXAMPLE} problems={problems} onChange={setCode} />
        <ProblemList
          problems={problems}
          onSelect={(position) => editor.current?.reveal(position)}
        />
      </section>
      <section className="pane" aria-label="Preview">
        {picture && (
          <PanelView
            picture={picture}
            editable={picture.code === code}
            onEdit={(edits) => editor.current?.edit(picture.code, edits) ?? false}
          />
        )}
      </section>
    </main>
  )
}
