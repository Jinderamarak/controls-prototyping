import type { Picture } from '../runner/evaluate.ts'
import { COLOR_PRESETS, PANEL_PRESETS } from '../scene/presets.ts'
import type { Button, Display, Enclosure, Encoder, Note, PrintedText } from '../scene/types.ts'
import { UNITS, type Unit } from '../scene/units.ts'
import type { PropertyChanges } from '../source/edits.ts'
import { findProperty, type CallLink, type PropertyState } from '../source/linkCalls.ts'
import { writeAmount, writeLength } from '../source/writeLength.ts'
import { centrePart, getLink, getTarget, lockReason, type Item } from '../view/item.ts'
import {
  ColorField,
  DraftInput,
  DraftTextArea,
  Field,
  LengthField,
  SelectField,
} from './fields.tsx'
import { parseNumber } from './parseNumber.ts'

const CUSTOM = 'custom'
const NONE = 'none'
/** Size that a point gets when it becomes a circle or a rectangle, in millimetres. */
const POINT_TO_SHAPE = 10

interface SidePanelProps {
  picture: Picture
  item: Item
  unit: Unit
  /** While the code has an error, there is nothing reliable to change. */
  hasErrors: boolean
  onChange: (changes: PropertyChanges) => void
  onReveal: () => void
  onDelete: () => void
}

/** Exact values of the selected item, as the code says them. */
export function SidePanel(props: SidePanelProps) {
  const { picture, item, unit, hasErrors, onChange, onReveal, onDelete } = props
  const target = getTarget(picture, item)
  const link = getLink(picture, item)
  const editor: Editor = {
    link,
    unit,
    disabled: hasErrors,
    find: (name) => (link.locked ? { state: 'locked' } : findProperty(link, name)),
    onChange,
  }

  const centre = (axis: 'x' | 'y') => {
    const changes = item === 'enclosure' ? null : centrePart(picture, item, axis, unit)
    if (changes) onChange(changes)
  }

  return (
    <aside className="side-panel" aria-label="Properties">
      <h2>{'kind' in target ? target.kind : 'enclosure'}</h2>
      {hasErrors && <p>Fix the error in the code to change values here.</p>}
      {link.locked && <p>Edited in code, because {lockReason(link)}.</p>}

      {'kind' in target ? (
        <>
          <Length editor={editor} label="X" name="x" effective={target.x} />
          <Length editor={editor} label="Y" name="y" effective={target.y} />
          {target.kind === 'display' && <DisplayFields editor={editor} display={target} />}
          {(target.kind === 'button' || target.kind === 'encoder') && (
            <ControlFields editor={editor} control={target} />
          )}
          {target.kind === 'text' && <TextFields editor={editor} text={target} />}
          {target.kind === 'note' && <NoteFields editor={editor} note={target} />}
        </>
      ) : (
        <EnclosureFields editor={editor} enclosure={target} />
      )}

      <div className="actions">
        {item !== 'enclosure' && (
          <>
            <button
              type="button"
              disabled={hasErrors || editor.find('x').state !== 'plain'}
              onClick={() => centre('x')}
            >
              Centre left to right
            </button>
            <button
              type="button"
              disabled={hasErrors || editor.find('y').state !== 'plain'}
              onClick={() => centre('y')}
            >
              Centre top to bottom
            </button>
          </>
        )}
        <button type="button" onClick={onReveal}>
          Show in code
        </button>
        {item !== 'enclosure' && (
          <button type="button" disabled={hasErrors || link.locked} onClick={onDelete}>
            Delete
          </button>
        )}
      </div>
    </aside>
  )
}

interface Editor {
  link: CallLink
  unit: Unit
  disabled: boolean
  find: (name: string) => PropertyState
  onChange: (changes: PropertyChanges) => void
}

const isLocked = (editor: Editor, ...names: string[]) =>
  names.some((name) => editor.find(name).state === 'locked')

const textOf = (state: PropertyState) => (state.state === 'plain' ? state.property.text : undefined)

interface LengthProps {
  editor: Editor
  label: string
  name: string
  effective: number
  min?: 'zero' | 'positive'
  isOptional?: boolean
}

function Length({ editor, label, name, effective, min, isOptional }: LengthProps) {
  return (
    <LengthField
      label={label}
      property={editor.find(name)}
      effective={effective}
      defaultUnit={editor.unit}
      min={min}
      isOptional={isOptional}
      disabled={editor.disabled}
      onCommit={(text) => editor.onChange({ [name]: text })}
    />
  )
}

function Color({ editor, effective }: { editor: Editor; effective: string }) {
  const property = editor.find('color')
  return (
    <ColorField
      label="Colour"
      value={property.state === 'plain' ? String(property.property.value) : ''}
      effective={effective}
      isLocked={property.state === 'locked'}
      isOptional
      disabled={editor.disabled}
      onCommit={(color) => editor.onChange({ color: color && JSON.stringify(color) })}
    />
  )
}

function EnclosureFields({ editor, enclosure }: { editor: Editor; enclosure: Enclosure }) {
  const { width, height, radius, depth, color } = enclosure
  return (
    <>
      <Length editor={editor} label="Width" name="width" effective={width} min="positive" />
      <Length editor={editor} label="Height" name="height" effective={height} min="positive" />
      <Length
        editor={editor}
        label="Corner radius"
        name="radius"
        effective={radius}
        min="zero"
        isOptional
      />
      <Length
        editor={editor}
        label="Depth (3D)"
        name="depth"
        effective={depth}
        min="positive"
        isOptional
      />
      <Color editor={editor} effective={color} />
    </>
  )
}

function ControlFields({ editor, control }: { editor: Editor; control: Button | Encoder }) {
  const { shape, depth, color } = control

  return (
    <>
      <ShapeFields editor={editor} shape={shape} />
      <Length
        editor={editor}
        label="Depth (3D)"
        name="depth"
        effective={depth}
        min="zero"
        isOptional
      />
      <Color editor={editor} effective={color} />
      {control.kind === 'encoder' && (
        <Field label="Steps per turn" isLocked={isLocked(editor, 'steps')}>
          {(id) => (
            <DraftInput
              id={id}
              isNumber
              value={textOf(editor.find('steps')) ?? ''}
              placeholder={String(control.steps)}
              disabled={editor.disabled || isLocked(editor, 'steps')}
              onCommit={(text) => {
                const steps = parseNumber(text)
                if (text === '') editor.onChange({ steps: null })
                else if (isCount(steps)) editor.onChange({ steps: String(steps) })
              }}
            />
          )}
        </Field>
      )}
    </>
  )
}

interface ShapeFieldsProps {
  editor: Editor
  shape: Note['shape']
  canBePoint?: boolean
}

function ShapeFields({ editor, shape, canBePoint }: ShapeFieldsProps) {
  const changeShape = (type: string) => {
    if (type === shape.type) return
    const side =
      shape.type === 'point'
        ? writeLength(POINT_TO_SHAPE, undefined, editor.unit).text
        : (textOf(editor.find(shape.type === 'round' ? 'size' : 'width')) ?? null)
    const changes = { shape: JSON.stringify(type), size: null, width: null, height: null }
    editor.onChange({
      ...changes,
      radius: null,
      ...(type === 'round' && { size: side }),
      ...(type === 'rect' && { width: side, height: side }),
    })
  }

  return (
    <>
      <SelectField
        label="Shape"
        value={shape.type}
        options={[
          ...(canBePoint ? [{ value: 'point', label: 'Point' }] : []),
          { value: 'round', label: 'Round' },
          { value: 'rect', label: 'Rectangle' },
        ]}
        isLocked={isLocked(editor, 'shape', 'size', 'width', 'height', 'radius')}
        disabled={editor.disabled}
        onChange={changeShape}
      />
      {shape.type === 'round' && (
        <Length
          editor={editor}
          label="Diameter"
          name="size"
          effective={shape.size}
          min="positive"
        />
      )}
      {shape.type === 'rect' && (
        <>
          <Length
            editor={editor}
            label="Width"
            name="width"
            effective={shape.width}
            min="positive"
          />
          <Length
            editor={editor}
            label="Height"
            name="height"
            effective={shape.height}
            min="positive"
          />
          <Length
            editor={editor}
            label="Corner radius"
            name="radius"
            effective={shape.radius}
            min="zero"
            isOptional
          />
        </>
      )}
    </>
  )
}

function TextFields({ editor, text }: { editor: Editor; text: PrintedText }) {
  return (
    <>
      <Field label="Text" isLocked={isLocked(editor, 'text')}>
        {(id) => (
          <DraftInput
            id={id}
            value={text.text}
            disabled={editor.disabled || isLocked(editor, 'text')}
            onCommit={(value) => {
              if (value) editor.onChange({ text: JSON.stringify(value) })
            }}
          />
        )}
      </Field>
      <Length
        editor={editor}
        label="Height of capitals"
        name="height"
        effective={text.height}
        min="positive"
      />
      <SelectField
        label="X is its"
        value={text.align}
        options={[
          { value: 'left', label: 'Left end' },
          { value: 'center', label: 'Centre' },
          { value: 'right', label: 'Right end' },
        ]}
        isLocked={isLocked(editor, 'align')}
        disabled={editor.disabled}
        onChange={(align) => editor.onChange({ align: JSON.stringify(align) })}
      />
      <SelectField
        label="Font"
        value={text.font}
        options={[
          { value: 'sans', label: 'Sans' },
          { value: 'serif', label: 'Serif' },
          { value: 'mono', label: 'Monospace' },
        ]}
        isLocked={isLocked(editor, 'font')}
        disabled={editor.disabled}
        onChange={(font) => editor.onChange({ font: JSON.stringify(font) })}
      />
      <Color editor={editor} effective={text.color} />
    </>
  )
}

function NoteFields({ editor, note }: { editor: Editor; note: Note }) {
  return (
    <>
      <Field label="Text" isLocked={isLocked(editor, 'text')}>
        {(id) => (
          <DraftTextArea
            id={id}
            value={note.text}
            disabled={editor.disabled || isLocked(editor, 'text')}
            onCommit={(value) => editor.onChange({ text: value ? JSON.stringify(value) : null })}
          />
        )}
      </Field>
      <ShapeFields editor={editor} shape={note.shape} canBePoint />
      <Color editor={editor} effective={note.color} />
    </>
  )
}

function DisplayFields({ editor, display }: { editor: Editor; display: Display }) {
  const { width, height, resolution, colors, bezel } = display
  const diagonal = Math.hypot(width, height)
  const preset = editor.find('preset')
  const presetName = preset.state === 'plain' ? String(preset.property.value) : NONE
  const written = editor.find('colors')
  const colorsValue = written.state === 'plain' ? written.property.value : undefined
  const presetColors = PANEL_PRESETS[presetName]?.colors ?? 'oled-white'
  const isCustom = typeof colorsValue === 'object'

  const writeColors = ({ fg, bg }: { fg: string; bg: string }) =>
    `{ fg: ${JSON.stringify(fg)}, bg: ${JSON.stringify(bg)} }`

  const changePreset = (name: string) => {
    if (name !== NONE) {
      // The preset is meant to be seen, so what would win over it goes away.
      const covered = { diagonal: null, resolution: null, colors: null }
      return editor.onChange({ preset: JSON.stringify(name), ...covered })
    }
    const inches = Number((diagonal / UNITS.in.size).toFixed(3))
    editor.onChange({
      preset: null,
      diagonal: textOf(editor.find('diagonal')) ?? writeAmount(inches, 'in'),
      resolution: textOf(editor.find('resolution')) ?? `[${resolution.join(', ')}]`,
      colors: textOf(written) ?? JSON.stringify(presetColors),
    })
  }

  const changeSide = (index: 0 | 1, text: string) => {
    const side = parseNumber(text)
    if (!isCount(side)) return
    const [columns, rows] = index === 0 ? [side, resolution[1]] : [resolution[0], side]
    editor.onChange({ resolution: `[${columns}, ${rows}]` })
  }

  return (
    <>
      <SelectField
        label="Panel"
        value={presetName}
        options={[
          { value: NONE, label: 'Own size' },
          ...Object.keys(PANEL_PRESETS).map((name) => ({ value: name, label: name })),
        ]}
        isLocked={isLocked(editor, 'preset', 'diagonal', 'resolution', 'colors')}
        disabled={editor.disabled}
        onChange={changePreset}
      />
      <Length
        editor={editor}
        label="Diagonal"
        name="diagonal"
        effective={diagonal}
        min="positive"
        isOptional={presetName !== NONE}
      />
      <Field label="Resolution" isLocked={isLocked(editor, 'resolution')}>
        {(id) => (
          <>
            <DraftInput
              id={id}
              isNumber
              value={String(resolution[0])}
              disabled={editor.disabled || isLocked(editor, 'resolution')}
              onCommit={(text) => changeSide(0, text)}
            />
            ×
            <DraftInput
              label="Resolution, height"
              isNumber
              value={String(resolution[1])}
              disabled={editor.disabled || isLocked(editor, 'resolution')}
              onCommit={(text) => changeSide(1, text)}
            />
          </>
        )}
      </Field>
      <SelectField
        label="Colours"
        value={isCustom ? CUSTOM : String(colorsValue ?? presetColors)}
        options={[
          ...Object.keys(COLOR_PRESETS).map((name) => ({ value: name, label: name })),
          { value: CUSTOM, label: 'Own colours' },
        ]}
        isLocked={isLocked(editor, 'colors')}
        disabled={editor.disabled}
        onChange={(name) =>
          editor.onChange({ colors: name === CUSTOM ? writeColors(colors) : JSON.stringify(name) })
        }
      />
      {isCustom &&
        (['fg', 'bg'] as const).map((name) => (
          <ColorField
            key={name}
            label={name === 'fg' ? 'Foreground' : 'Background'}
            value={colors[name]}
            effective={colors[name]}
            isLocked={false}
            disabled={editor.disabled}
            onCommit={(color) => {
              if (color) editor.onChange({ colors: writeColors({ ...colors, [name]: color }) })
            }}
          />
        ))}
      <Length editor={editor} label="Bezel" name="bezel" effective={bezel} min="zero" isOptional />
    </>
  )
}

function isCount(value: number | null): value is number {
  return value !== null && Number.isInteger(value) && value > 0
}
