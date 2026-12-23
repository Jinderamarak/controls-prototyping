import { useRef } from 'react'
import type { LinkState } from '../link/fileLink.ts'

const FILE_NAME = 'controls-prototyping.js'

/** Where the code is kept: in this browser, or in a file through the agent's bridge. */
export type Storage = { kind: 'browser'; isSaved: boolean } | { kind: 'file'; link: LinkState }

interface FileBarProps {
  code: string
  storage: Storage
  onImport: (code: string) => void
}

const fileName = (path: string | null) => path?.split(/[\\/]/).at(-1) ?? 'the file'

function describe(storage: Storage): { text: string; isFailed: boolean; title?: string } {
  if (storage.kind === 'browser') {
    return storage.isSaved
      ? { text: 'Saved in this browser', isFailed: false }
      : { text: 'Not saved: the browser refused. Export the file.', isFailed: true }
  }
  const { status, path, message } = storage.link
  const name = fileName(path)
  const title = path ?? undefined
  switch (status) {
    case 'connecting':
      return { text: 'Connecting to the agent…', isFailed: false }
    case 'linked':
      return { text: `Linked to ${name}`, isFailed: false, title }
    case 'saving':
      return { text: `Saving to ${name}…`, isFailed: false, title }
    case 'failed':
      return { text: message, isFailed: true, title }
    case 'disconnected':
      if (path === null) return { text: 'Not connected to the agent', isFailed: true }
      return {
        text: 'Disconnected from the agent: changes are not saved. Export the file.',
        isFailed: true,
      }
    case 'replaced':
      return { text: 'Opened in another tab: changes here are not saved.', isFailed: true }
  }
}

/** Export and import of the project file, and where it is kept. */
export function FileBar({ code, storage, onImport }: FileBarProps) {
  const input = useRef<HTMLInputElement>(null)
  const { text, isFailed, title } = describe(storage)

  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
    const link = document.createElement('a')
    link.href = url
    link.download = storage.kind === 'file' ? fileName(storage.link.path) : FILE_NAME
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="toolbar">
      <button type="button" onClick={() => input.current?.click()}>
        Import
      </button>
      <button type="button" onClick={exportFile}>
        Export
      </button>
      <input
        ref={input}
        type="file"
        accept=".js,text/javascript"
        aria-label="Project file"
        hidden
        onChange={async (event) => {
          const element = event.currentTarget
          const text = await element.files?.[0]?.text()
          // So that the same file can be chosen again.
          element.value = ''
          if (text !== undefined) onImport(text)
        }}
      />
      <span className="spacer" />
      <span className="saved" data-failed={isFailed} title={title}>
        {text}
      </span>
    </div>
  )
}
