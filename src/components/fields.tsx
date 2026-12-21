import { useEffect, useEffectEvent, useId, useRef, useState, type ReactNode } from 'react'
import { isCssColor, toHexColor } from '../scene/isCssColor.ts'
import { readLength, toUnit, UNIT_NAMES, UNITS, type Unit } from '../scene/units.ts'
import type { PropertyState } from '../source/linkCalls.ts'
import { writeAmount } from '../source/writeLength.ts'
import { parseNumber } from './parseNumber.ts'

interface FieldProps {
  label: string
  isLocked?: boolean
  children: (id: string) => ReactNode
}

export function Field({ label, isLocked, children }: FieldProps) {
  const id = useId()
  return (
    <div className="field" title={isLocked ? 'Edited in code' : undefined}>
      <label htmlFor={id}>{label}</label>
      <div className="field-inputs">{children(id)}</div>
    </div>
  )
}

interface DraftInputProps {
  id?: string
  label?: string
  value: string
  placeholder?: string
  disabled: boolean
  isNumber?: boolean
  onCommit: (text: string) => void
}

/** Text that is only taken over on Enter or when leaving the field; Escape gives it up. */
export function DraftInput(props: DraftInputProps) {
  const { id, label, value, placeholder, disabled, isNumber, onCommit } = props
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft !== null && draft.trim() !== value) onCommit(draft.trim())
    // What was not accepted goes back to what the code says.
    setDraft(null)
  }
  return (
    <input
      id={id}
      aria-label={label}
      type="text"
      inputMode={isNumber ? 'decimal' : undefined}
      data-draft={draft !== null}
      value={draft ?? value}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit()
        if (event.key === 'Escape') setDraft(null)
      }}
    />
  )
}

interface DraftTextAreaProps {
  id: string
  value: string
  disabled: boolean
  onCommit: (text: string) => void
}

/** Like `DraftInput` for several lines; taken over on Ctrl+Enter or when leaving the field. */
export function DraftTextArea({ id, value, disabled, onCommit }: DraftTextAreaProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft)
    setDraft(null)
  }
  return (
    <textarea
      id={id}
      rows={3}
      data-draft={draft !== null}
      value={draft ?? value}
      disabled={disabled}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) commit()
        if (event.key === 'Escape') setDraft(null)
      }}
    />
  )
}

interface LengthFieldProps {
  label: string
  property: PropertyState
  /** What the scene uses, shown when the code does not say. */
  effective: number
  defaultUnit: Unit
  min?: 'zero' | 'positive'
  /** Whether emptying the field removes the property. */
  isOptional?: boolean
  disabled: boolean
  onCommit: (text: string | null) => void
}

export function LengthField(props: LengthFieldProps) {
  const { label, property, effective, defaultUnit, min, isOptional, disabled, onCommit } = props
  const written = property.state === 'plain' ? property.property : undefined
  const length = readLength(written?.value)
  const unit = length?.unit ?? defaultUnit
  const isLocked = property.state === 'locked'

  const commit = (text: string) => {
    if (text === '' && isOptional && written) return onCommit(null)
    const amount = parseNumber(text)
    if (amount === null || (min && amount < 0) || (min === 'positive' && amount === 0)) return
    onCommit(writeAmount(amount, unit, written))
  }
  const changeUnit = (next: Unit) => {
    const mm = length ? length.amount * UNITS[unit].size : effective
    // Finer than usual, so that only the unit changes and not the length.
    onCommit(writeAmount(Number((mm / UNITS[next].size).toPrecision(6)), next, written))
  }

  return (
    <Field label={label} isLocked={isLocked}>
      {(id) => (
        <>
          <DraftInput
            id={id}
            isNumber
            value={length ? String(length.amount) : ''}
            placeholder={String(toUnit(effective, unit))}
            disabled={disabled || isLocked}
            onCommit={commit}
          />
          <select
            aria-label={`Unit of ${label.toLowerCase()}`}
            value={unit}
            disabled={disabled || isLocked}
            onChange={(event) => changeUnit(event.target.value as Unit)}
          >
            {UNIT_NAMES.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </>
      )}
    </Field>
  )
}

interface ColorFieldProps {
  label: string
  /** What the code says; empty when it does not. */
  value: string
  effective: string
  isLocked: boolean
  isOptional?: boolean
  disabled: boolean
  onCommit: (color: string | null) => void
}

export function ColorField(props: ColorFieldProps) {
  const { label, value, effective, isLocked, isOptional, disabled, onCommit } = props
  const commit = (text: string) => {
    if (text === '' && isOptional) onCommit(null)
    else if (isCssColor(text)) onCommit(text)
  }
  return (
    <Field label={label} isLocked={isLocked}>
      {(id) => (
        <>
          <DraftInput
            id={id}
            value={value}
            placeholder={effective}
            disabled={disabled || isLocked}
            onCommit={commit}
          />
          <Swatch
            label={`Pick ${label.toLowerCase()}`}
            color={toHexColor(effective)}
            disabled={disabled || isLocked}
            onPick={onCommit}
          />
        </>
      )}
    </Field>
  )
}

interface SwatchProps {
  label: string
  color: string
  disabled: boolean
  onPick: (color: string) => void
}

function Swatch({ label, color, disabled, onPick }: SwatchProps) {
  const input = useRef<HTMLInputElement>(null)
  const pick = useEffectEvent(onPick)

  useEffect(() => {
    // React's onChange fires all the time while picking; this one fires once, at the end.
    const element = input.current!
    const listener = () => pick(element.value)
    element.addEventListener('change', listener)
    return () => element.removeEventListener('change', listener)
  }, [])

  useEffect(() => {
    input.current!.value = color
  }, [color])

  return (
    <input ref={input} type="color" aria-label={label} defaultValue={color} disabled={disabled} />
  )
}

interface SelectFieldProps {
  label: string
  value: string
  options: { value: string; label: string }[]
  isLocked: boolean
  disabled: boolean
  onChange: (value: string) => void
}

export function SelectField(props: SelectFieldProps) {
  const { label, value, options, isLocked, disabled, onChange } = props
  return (
    <Field label={label} isLocked={isLocked}>
      {(id) => (
        <select
          id={id}
          value={value}
          disabled={disabled || isLocked}
          onChange={(event) => onChange(event.target.value)}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  )
}
