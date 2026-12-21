import { useId, useRef, type KeyboardEvent } from 'react'
import type { PartKind } from '../view/newPart.ts'

/** What is part of the device, and what is only written on it or about it. */
const GROUPS: { kind: PartKind; label: string }[][] = [
  [
    { kind: 'display', label: 'Display' },
    { kind: 'button', label: 'Button' },
    { kind: 'encoder', label: 'Encoder' },
  ],
  [
    { kind: 'text', label: 'Text' },
    { kind: 'note', label: 'Note' },
  ],
]

interface AddMenuProps {
  disabled: boolean
  onAdd: (kind: PartKind) => void
}

export function AddMenu({ disabled, onAdd }: AddMenuProps) {
  const id = useId()
  const menu = useRef<HTMLDivElement>(null)

  function onKeyDown(event: KeyboardEvent) {
    const items = [...menu.current!.querySelectorAll('button')]
    const at = items.indexOf(document.activeElement as HTMLButtonElement)
    const next = {
      ArrowDown: (at + 1) % items.length,
      ArrowUp: (at - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    }[event.key]
    if (event.key === 'Tab') menu.current!.hidePopover()
    if (next === undefined) return
    items[next].focus()
    event.preventDefault()
  }

  return (
    <>
      <button type="button" popoverTarget={id} aria-haspopup="menu" disabled={disabled}>
        Add ▾
      </button>
      <div
        ref={menu}
        id={id}
        className="add-menu"
        popover="auto"
        role="menu"
        aria-label="Add"
        onKeyDown={onKeyDown}
        onToggle={(event) => {
          if (event.newState === 'open') menu.current!.querySelector('button')!.focus()
        }}
      >
        {GROUPS.map((group, index) => [
          index > 0 && <hr key={`line${index}`} />,
          ...group.map(({ kind, label }) => (
            <button
              key={kind}
              type="button"
              role="menuitem"
              onClick={() => {
                menu.current!.hidePopover()
                onAdd(kind)
              }}
            >
              {label}
            </button>
          )),
        ])}
      </div>
    </>
  )
}
