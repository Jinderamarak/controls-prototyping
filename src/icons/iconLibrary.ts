import type { MissingIcon } from '../runner/result.ts'
import { suggest } from '../scene/suggest.ts'
import type { Problem } from '../scene/types.ts'

/** Path data by export name, e.g. `mdiThermometer`; all icons are 24 x 24. */
type IconPaths = Record<string, string>

/** Draws path data to one byte (0 or 1) per pixel. */
type Rasterize = (path: string, size: number) => Uint8Array

/** The Material Design Icons; the ones used so far also as bitmaps. */
export class IconLibrary {
  /** By `name@size`. */
  readonly bitmaps = new Map<string, Uint8Array>()
  private paths: IconPaths | null = null
  private knownNames: string[] | null = null
  private readonly importPaths: () => Promise<IconPaths>
  private readonly rasterize: Rasterize

  constructor(
    importPaths: () => Promise<IconPaths> = importAllIcons,
    rasterize: Rasterize = rasterizeOnCanvas,
  ) {
    this.importPaths = importPaths
    this.rasterize = rasterize
  }

  get isLoaded() {
    return this.paths !== null
  }

  /** All icons come in one file of a few megabytes, so it is only loaded when a project has any. */
  async load() {
    this.paths ??= await this.importPaths()
  }

  /** All names, once loaded. */
  get names(): string[] {
    this.knownNames ??=
      this.paths &&
      Object.keys(this.paths)
        .map((name) => `mdi:${toIconName(name)}`)
        // The way back from an export name is a guess, so a wrong one is left out.
        .filter((name) => this.findPath(name))
    return this.knownNames ?? []
  }

  /** Makes bitmaps for the icons that exist and returns whether there were any. */
  add(icons: readonly MissingIcon[]): boolean {
    let added = false
    for (const { name, size } of icons) {
      const path = this.findPath(name)
      if (!path) continue
      this.bitmaps.set(`${name}@${size}`, this.rasterize(path, size))
      added = true
    }
    return added
  }

  /** Reports the icons that do not exist, which is only known once loaded. */
  check(icons: readonly MissingIcon[]): Problem[] {
    if (!this.paths) return []
    return icons
      .filter(({ name }) => !this.findPath(name))
      .map(({ name, position }) => ({
        severity: 'error',
        message: `Unknown icon ${JSON.stringify(name.slice(0, 60))}${this.hint(name)}`,
        position,
      }))
  }

  private findPath(name: string): string | undefined {
    const key = toExportName(name)
    return this.paths && key && Object.hasOwn(this.paths, key) ? this.paths[key] : undefined
  }

  private hint(name: string): string {
    const match = suggest(name.startsWith('mdi:') ? name : `mdi:${name}`, this.names)
    if (match) return `; did you mean "${match}"?`
    return name.startsWith('mdi:') ? '' : '; names look like "mdi:thermometer"'
  }
}

async function importAllIcons(): Promise<IconPaths> {
  const exported = Object.entries(await import('@mdi/js'))
  return Object.fromEntries(
    exported.filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  )
}

function toExportName(name: string): string | null {
  const match = /^mdi:([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(name)
  if (!match) return null
  return `mdi${match[1].replace(/(?:^|-)(.)/g, (_, first: string) => first.toUpperCase())}`
}

function toIconName(exportName: string): string {
  return exportName
    .slice('mdi'.length)
    .replace(/(?<=[a-z0-9])(?=[A-Z])|(?<=[a-zA-Z])(?=\d)/g, '-')
    .toLowerCase()
}

function rasterizeOnCanvas(path: string, size: number): Uint8Array {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.scale(size / 24, size / 24)
  context.fill(new Path2D(path))
  const { data } = context.getImageData(0, 0, size, size)
  // A pixel is lit when at least half of it is covered.
  return Uint8Array.from({ length: size * size }, (_, index) =>
    data[index * 4 + 3] >= 128 ? 1 : 0,
  )
}

/** The one library of the app, because loading it is expensive. */
export const icons = new IconLibrary()
