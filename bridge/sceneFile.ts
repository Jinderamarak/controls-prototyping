import { readFileSync, unwatchFile, watchFile, writeFileSync } from 'node:fs'

/** Often enough to feel immediate; polling also notices files that editors replace. */
const POLL_MS = 250
const BOM = '\uFEFF'

export interface SceneFile {
  readonly path: string
  /** The text on disk with LF line endings, or null when it cannot be read. Reports a change. */
  refresh(): string | null
  /** Writes `text` if the disk still holds `base`; otherwise returns what the disk holds. */
  save(base: string, text: string): { saved: true } | { saved: false; text: string | null }
  dispose(): void
}

/**
 * The one scene file the page edits. The page always gets LF, because its editor normalises line
 * endings; writes keep the file's own line endings and byte order mark.
 */
export function openSceneFile(path: string, onChange: (text: string | null) => void): SceneFile {
  let eol = '\n'
  let bom = ''
  /** The last text read or written, so that the bridge's own writes are not reported. */
  let known: string | null = null

  const read = (): string | null => {
    let raw: string
    try {
      raw = readFileSync(path, 'utf8')
    } catch {
      return null
    }
    bom = raw.startsWith(BOM) ? BOM : ''
    if (bom) raw = raw.slice(1)
    if (raw.includes('\r\n')) eol = '\r\n'
    else if (raw.includes('\n')) eol = '\n'
    return raw.replaceAll('\r\n', '\n')
  }

  const refresh = () => {
    const text = read()
    if (text !== known) {
      known = text
      onChange(text)
    }
    return text
  }

  known = read()
  watchFile(path, { interval: POLL_MS, persistent: false }, () => refresh())

  return {
    path,
    refresh,
    save(base, text) {
      const current = refresh()
      if (current !== base) return { saved: false, text: current }
      writeFileSync(path, bom + text.replaceAll('\n', eol), 'utf8')
      known = text
      return { saved: true }
    },
    dispose: () => unwatchFile(path),
  }
}
