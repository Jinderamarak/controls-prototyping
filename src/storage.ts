import { UNITS, type Unit } from './scene/units.ts'

const PROJECT_KEY = 'controls-prototyping:project'
const SETTINGS_KEY = 'controls-prototyping:settings'

export interface Settings {
  /** For rulers, measurements and values that the view adds. */
  unit: Unit
  /** Distance between grid lines in millimetres; 0 for no grid. */
  grid: number
}

const DEFAULTS: Settings = { unit: 'mm', grid: 1 }

/** Null when nothing is saved or the browser does not allow storage. */
function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** Returns whether it worked; storage can be full or not allowed. */
function write(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

export const loadProject = () => read(PROJECT_KEY)
export const saveProject = (code: string) => write(PROJECT_KEY, code)
export const saveSettings = (settings: Settings) => write(SETTINGS_KEY, JSON.stringify(settings))

export function loadSettings(): Settings {
  let saved: Partial<Settings> | null = null
  try {
    saved = JSON.parse(read(SETTINGS_KEY) ?? 'null')
  } catch {
    // Not written by this version.
  }
  const { unit, grid } = { ...DEFAULTS, ...saved }
  return {
    unit: Object.hasOwn(UNITS, unit) ? unit : DEFAULTS.unit,
    grid: Number.isFinite(grid) && grid >= 0 ? grid : DEFAULTS.grid,
  }
}
