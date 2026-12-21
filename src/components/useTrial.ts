import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { Picture } from '../runner/evaluate.ts'
import type { ControlEvent } from '../runner/sandbox.ts'
import { turnBetween, wheelSteps } from '../view/turning.ts'
import { wheelDistance } from './useViewport.ts'

/** Movement in screen pixels from which holding an encoder turns it. */
const THRESHOLD = 4
/** How long an encoder is held still until it counts as pressed. */
const HOLD_MS = 200
/** Nearer to the centre, in screen pixels, the direction is too uncertain. */
const MIN_DISTANCE = 5

export interface Trial {
  /** After an error, when the controls no longer do anything. */
  isStopped: boolean
  onEvent: (event: ControlEvent) => void
}

interface Point {
  x: number
  y: number
}

/** A pointer that holds a control. */
interface Contact {
  index: number
  start: Point
  /** Of the control, on the screen. */
  centre: Point
  /** Last direction from the centre; null while too near to it. */
  direction: Point | null
  /** Degrees that do not make a whole step yet. */
  rest: number
  isTurning: boolean
  isPressed: boolean
  hold?: number
}

/** What only the view knows about the controls, by index. */
interface State {
  /** Every run has its own, so this tells whether the state is from an earlier one. */
  links: Picture['links']
  steps: Record<number, number>
  pressed: Record<number, boolean>
}

/** Lets the pointer and the wheel work the buttons and encoders. */
export function useTrial(picture: Picture, trial: Trial | null) {
  const { scene, links } = picture
  const isTrying = trial !== null
  const [stored, setState] = useState<State | null>(null)
  const state = isTrying && stored?.links === links ? stored : null
  /** By pointer, because several fingers can press at once. */
  const contacts = useRef(new Map<number, Contact>())
  const wheel = useRef({ index: -1, rest: 0 })

  // A new run knows nothing of what is held.
  useEffect(() => {
    const held = contacts.current
    return () => {
      for (const { hold } of held.values()) clearTimeout(hold)
      held.clear()
    }
  }, [links, isTrying])

  const update = (change: (last: State) => State) =>
    setState((last) => change(last?.links === links ? last : { links, steps: {}, pressed: {} }))

  const send = (index: number, name: ControlEvent['name'], ...args: number[]) =>
    trial?.onEvent({ callIndex: scene.parts[index].callIndex, name, args })

  function turn(index: number, steps: number) {
    if (steps === 0) return
    update((last) => ({
      ...last,
      steps: { ...last.steps, [index]: (last.steps[index] ?? 0) + steps },
    }))
    send(index, 'onTurn', steps)
  }

  function setPressed(contact: Contact, isPressed: boolean) {
    if (contact.isPressed === isPressed) return
    contact.isPressed = isPressed
    const { index } = contact
    update((last) => ({ ...last, pressed: { ...last.pressed, [index]: isPressed } }))
    send(index, isPressed ? 'onPress' : 'onRelease')
  }

  function release(event: PointerEvent): Contact | undefined {
    const contact = contacts.current.get(event.pointerId)
    contacts.current.delete(event.pointerId)
    clearTimeout(contact?.hold)
    return contact
  }

  return {
    /** In degrees clockwise. */
    angleOf(index: number): number {
      const part = scene.parts[index]
      return part.kind === 'encoder' ? ((state?.steps[index] ?? 0) * 360) / part.steps : 0
    },

    isPressed: (index: number) => state?.pressed[index] ?? false,

    /** Returns whether a control was touched. */
    onPointerDown(event: PointerEvent): boolean {
      if (!trial || trial.isStopped || event.button !== 0) return false
      const element = (event.target as Element).closest<SVGGElement>('[data-index]')
      if (!element) return false
      const index = Number(element.dataset.index)
      const { kind } = scene.parts[index]
      if (kind !== 'button' && kind !== 'encoder') return false
      if ([...contacts.current.values()].some((other) => other.index === index)) return true

      const { left, top, width, height } = element.getBoundingClientRect()
      const start = { x: event.clientX, y: event.clientY }
      const centre = { x: left + width / 2, y: top + height / 2 }
      const contact: Contact = {
        index,
        start,
        centre,
        direction: directionFrom(centre, start),
        rest: 0,
        isTurning: false,
        isPressed: false,
      }
      contacts.current.set(event.pointerId, contact)
      if (kind === 'button') setPressed(contact, true)
      else contact.hold = window.setTimeout(() => setPressed(contact, true), HOLD_MS)
      return true
    },

    onPointerMove(event: PointerEvent) {
      const contact = contacts.current.get(event.pointerId)
      if (!contact) return
      const part = scene.parts[contact.index]
      if (part.kind !== 'encoder') return
      const at = { x: event.clientX, y: event.clientY }
      if (!contact.isTurning) {
        const { start } = contact
        if (Math.hypot(at.x - start.x, at.y - start.y) < THRESHOLD) return
        contact.isTurning = true
        // When it was held long enough before, it is turned while pressed.
        clearTimeout(contact.hold)
      }
      const direction = directionFrom(contact.centre, at)
      if (direction && contact.direction) {
        const total = contact.rest + turnBetween(contact.direction, direction)
        const steps = Math.trunc((total * part.steps) / 360)
        contact.rest = total - (steps * 360) / part.steps
        turn(contact.index, steps)
      }
      contact.direction = direction
    },

    onPointerUp(event: PointerEvent) {
      const contact = release(event)
      if (!contact) return
      // A short click on an encoder.
      if (!contact.isTurning) setPressed(contact, true)
      setPressed(contact, false)
    },

    onPointerCancel(event: PointerEvent) {
      const contact = release(event)
      if (contact) setPressed(contact, false)
    },

    /** Turns the encoder under the pointer; returns false when there is none. */
    takeWheel(event: WheelEvent): boolean {
      if (!trial || event.ctrlKey) return false
      const element = (event.target as Element).closest<SVGGElement>('[data-part="encoder"]')
      if (!element) return false
      if (trial.isStopped) return true
      const index = Number(element.dataset.index)
      const last = wheel.current.index === index ? wheel.current.rest : 0
      const { steps, rest } = wheelSteps(wheelDistance(event), last)
      wheel.current = { index, rest }
      turn(index, steps)
      return true
    },
  }
}

function directionFrom(centre: Point, at: Point): Point | null {
  const direction = { x: at.x - centre.x, y: at.y - centre.y }
  return Math.hypot(direction.x, direction.y) < MIN_DISTANCE ? null : direction
}
