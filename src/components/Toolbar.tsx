import { UNIT_NAMES, type Unit } from '../scene/units.ts'
import type { Settings } from '../storage.ts'
import type { PartKind } from '../view/newPart.ts'

const GRIDS = [
  { value: 0, label: 'Off' },
  { value: 0.5, label: '0.5 mm' },
  { value: 1, label: '1 mm' },
  { value: 2.5, label: '2.5 mm' },
  { value: 5, label: '5 mm' },
  { value: 1.27, label: '0.05 in' },
  { value: 2.54, label: '0.1 in' },
]

const KINDS: PartKind[] = ['button', 'encoder', 'display']

interface ToolbarProps {
  settings: Settings
  canAdd: boolean
  isTrying: boolean
  onTry: (isTrying: boolean) => void
  onRestart: () => void
  onAdd: (kind: PartKind) => void
  onSettings: (settings: Settings) => void
}

export function Toolbar(props: ToolbarProps) {
  const { settings, canAdd, isTrying, onTry, onRestart, onAdd, onSettings } = props
  const modes = (
    <div className="modes" role="group" aria-label="Mode">
      <button type="button" aria-pressed={!isTrying} onClick={() => onTry(false)}>
        Edit
      </button>
      <button type="button" aria-pressed={isTrying} onClick={() => onTry(true)}>
        Try
      </button>
    </div>
  )
  if (isTrying) {
    return (
      <div className="toolbar">
        {modes}
        <button type="button" onClick={onRestart}>
          Restart
        </button>
      </div>
    )
  }
  return (
    <div className="toolbar">
      {modes}
      {KINDS.map((kind) => (
        <button key={kind} type="button" disabled={!canAdd} onClick={() => onAdd(kind)}>
          Add {kind}
        </button>
      ))}
      <span className="spacer" />
      <label title="Hold Alt while dragging to place freely">
        Grid
        <select
          value={settings.grid}
          onChange={(event) => onSettings({ ...settings, grid: Number(event.target.value) })}
        >
          {GRIDS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label title="For rulers, measurements and new values">
        Unit
        <select
          value={settings.unit}
          onChange={(event) => onSettings({ ...settings, unit: event.target.value as Unit })}
        >
          {UNIT_NAMES.map((unit) => (
            <option key={unit}>{unit}</option>
          ))}
        </select>
      </label>
    </div>
  )
}
