import { useRef } from 'react'

const FILE_NAME = 'controls-sim.js'

interface FileBarProps {
  code: string
  isSaved: boolean
  onImport: (code: string) => void
}

/** Export and import of the project file, and whether the browser keeps it. */
export function FileBar({ code, isSaved, onImport }: FileBarProps) {
  const input = useRef<HTMLInputElement>(null)

  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
    const link = document.createElement('a')
    link.href = url
    link.download = FILE_NAME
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
      <span className="saved" data-failed={!isSaved}>
        {isSaved ? 'Saved in this browser' : 'Not saved: the browser refused. Export the file.'}
      </span>
    </div>
  )
}
