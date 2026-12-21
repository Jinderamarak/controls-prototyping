import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import type { Picture } from '../runner/evaluate.ts'
import { boxOf, type Box } from '../scene/geometry.ts'
import type { Enclosure, Part } from '../scene/types.ts'
import { toUnit, type Unit } from '../scene/units.ts'
import type { PropertyChanges } from '../source/edits.ts'
import {
  canMove,
  getHandles,
  getLink,
  getTarget,
  lockReason,
  movePart,
  type Handle,
  type Item,
} from '../view/item.ts'
import type { Guides } from '../view/snap.ts'
import { NoteArea, NoteView, PartView } from './PartView.tsx'
import { Rulers } from './Rulers.tsx'
import { useItemDrag } from './useItemDrag.ts'
import { useTrial, type Trial } from './useTrial.ts'
import { useViewport } from './useViewport.ts'

/** How far an arrow key moves without a grid, in millimetres. */
const NUDGE = 0.1

/** Around a note that is a point, in screen pixels. */
const PIN_FRAME = 9

const ARROWS: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
}

interface PanelViewProps {
  picture: Picture
  /** False while the picture is older than the code. */
  editable: boolean
  selected: Item | null
  unit: Unit
  grid: number
  onSelect: (item: Item | null) => void
  onChange: (item: Item, changes: PropertyChanges) => boolean
  onDelete: (item: Item) => void
  /** While the controls work and nothing can be edited. */
  trial: Trial | null
}

/** The front of the enclosure, drawn in millimetres. */
export function PanelView(props: PanelViewProps) {
  const { picture, editable, unit, grid, onSelect, onChange, onDelete, trial } = props
  // The selection comes back after the trial.
  const selected = trial ? null : props.selected
  const svg = useRef<SVGSVGElement>(null)
  const { scene } = picture
  const controls = useTrial(picture, trial)
  const viewport = useViewport(svg, scene.enclosure, controls.takeWheel)
  const { view, size } = viewport
  const scale = view?.scale ?? 1
  const drag = useItemDrag({ picture, editable, scale, unit, grid, onChange })
  /** Movement by the arrow keys that is not in the code yet. */
  const nudge = useRef({ x: 0, y: 0 })
  const [hovered, setHovered] = useState<number | null>(null)

  /** The item as it looks now, also while it is being changed. */
  const targetOf = (item: Item) =>
    drag.item === item && drag.draft ? drag.draft.target : getTarget(picture, item)
  const enclosure = targetOf('enclosure') as Enclosure

  const margin = Math.max(scene.enclosure.width, scene.enclosure.height) * 0.05
  const viewBox =
    view && size
      ? [view.left, view.top, size.width / view.scale, size.height / view.scale]
      : // Before the size is known.
        [-margin, -margin, scene.enclosure.width + 2 * margin, scene.enclosure.height + 2 * margin]

  function onPointerDown(event: PointerEvent<SVGSVGElement>) {
    // A field takes over its text when it is left, which is too late once another part is selected.
    const { activeElement } = document
    if (activeElement !== svg.current) (activeElement as HTMLElement | null)?.blur()
    if (controls.onPointerDown(event)) {
      event.currentTarget.setPointerCapture(event.pointerId)
      return
    }
    if (!event.isPrimary || (event.button !== 0 && event.button !== 1)) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const target = event.target as Element
    const handle = target.closest<SVGElement>('[data-handle]')?.dataset.handle
    const index = target.closest<SVGElement>('[data-index]')?.dataset.index
    if (event.button === 1) viewport.beginPan(event)
    else if (handle && selected !== null) drag.begin(event, selected, handle as Handle)
    else if (index !== undefined && !trial) {
      const item = Number(index)
      onSelect(item)
      if (canMove(getLink(picture, item))) drag.begin(event, item)
    } else {
      viewport.beginPan(event)
    }
  }

  function onPointerUp(event: PointerEvent<SVGSVGElement>) {
    controls.onPointerUp(event)
    drag.onPointerUp(event)
    if (!viewport.endPan(event) || event.button !== 0 || trial) return
    // The capture hides what is under the pointer.
    const under = document.elementFromPoint(event.clientX, event.clientY)
    onSelect(under?.closest('[data-enclosure]') ? 'enclosure' : null)
  }

  const applyNudge = () => {
    const delta = nudge.current
    nudge.current = { x: 0, y: 0 }
    if (typeof selected !== 'number' || (delta.x === 0 && delta.y === 0)) return
    if (!canMove(getLink(picture, selected))) return
    const draft = movePart(picture, selected, delta, unit, { grid: 0, tolerance: 0 })
    if (draft) onChange(selected, draft.changes)
  }
  const applyLateNudge = useEffectEvent(applyNudge)

  // Keys that came while the last change was being drawn.
  useEffect(() => {
    if (editable) applyLateNudge()
  }, [picture, editable])

  function onKeyDown(event: KeyboardEvent) {
    if (selected === null || drag.isDragging || event.ctrlKey || event.metaKey) return
    const arrow = ARROWS[event.key]
    if (event.key === 'Escape') onSelect(null)
    else if (event.key === 'Delete' || event.key === 'Backspace') onDelete(selected)
    else if (arrow && selected !== 'enclosure') {
      const distance = (grid || NUDGE) * (event.shiftKey ? 10 : 1)
      const { x, y } = nudge.current
      nudge.current = { x: x + arrow.x * distance, y: y + arrow.y * distance }
      if (editable) applyNudge()
    } else return
    event.preventDefault()
  }

  const description = describe()
  const outlined = selected === null ? null : targetOf(selected)
  return (
    <>
      <div className="stage">
        <svg
          ref={svg}
          className="panel"
          data-trying={trial !== null}
          viewBox={viewBox.join(' ')}
          tabIndex={0}
          role="application"
          aria-label="Front view"
          onPointerDown={onPointerDown}
          onPointerMove={(event) => {
            controls.onPointerMove(event)
            drag.onPointerMove(event)
            viewport.onPointerMove(event)
          }}
          onPointerUp={onPointerUp}
          onPointerCancel={(event) => {
            controls.onPointerCancel(event)
            drag.onPointerCancel(event)
            viewport.endPan(event)
          }}
          // The middle button would start automatic scrolling.
          onMouseDown={(event) => event.button === 1 && event.preventDefault()}
          onKeyDown={onKeyDown}
        >
          <rect
            className="outline"
            data-enclosure
            width={enclosure.width}
            height={enclosure.height}
            rx={enclosure.radius}
            fill={enclosure.color}
          />
          {/* Behind everything, so that the parts can still be grabbed. */}
          {!trial && drawParts((part) => part.kind === 'note' && part.shape.type !== 'point')}
          {/* Printed on the surface, so displays and controls cover it. */}
          {drawParts((part) => part.kind === 'text')}
          {drawParts((part) => part.kind !== 'text' && part.kind !== 'note')}
          {!trial &&
            scene.parts.map((_, index) => {
              const part = targetOf(index) as Part
              return (
                part.kind === 'note' && (
                  <g key={index} className="note" data-hovered={hovered === index}>
                    <NoteView note={part} scale={scale} />
                  </g>
                )
              )
            })}
          {!trial && drawParts((part) => part.kind === 'note' && part.shape.type === 'point')}
          {drag.draft?.guides && <GuideLines guides={drag.draft.guides} enclosure={enclosure} />}
          {outlined && selected !== null && (
            <Selection
              box={frameOf(outlined, scale)}
              corner={cornerOf(outlined)}
              handles={editable || drag.item !== null ? getHandles(picture, selected) : []}
              scale={scale}
            />
          )}
        </svg>
        {view && size && !trial && <Rulers view={view} size={size} unit={unit} />}
      </div>
      <footer className="status">
        <span className="description" title={description}>
          {description}
        </span>
        <span className="zoom">
          <button type="button" aria-label="Zoom out" onClick={viewport.zoomOut}>
            −
          </button>
          <button type="button" aria-label="Zoom in" onClick={viewport.zoomIn}>
            +
          </button>
          <button type="button" disabled={viewport.isFitted} onClick={viewport.fit}>
            Fit
          </button>
        </span>
      </footer>
    </>
  )

  /** Draws the parts of one layer, in creation order. */
  function drawParts(isInLayer: (part: Part) => boolean) {
    return scene.parts.map((original, index) => {
      if (!isInLayer(original)) return null
      const part = targetOf(index) as Part
      return (
        <g
          key={index}
          data-part={part.kind}
          data-index={index}
          data-locked={trial ? undefined : !canMove(getLink(picture, index))}
          data-pressed={controls.isPressed(index)}
          data-dragging={drag.isDragging && drag.item === index}
          onPointerEnter={() => setHovered(index)}
          onPointerLeave={() => setHovered(null)}
        >
          {part.kind === 'note' ? (
            <NoteArea note={part} scale={scale} />
          ) : (
            <PartView part={part} angle={controls.angleOf(index)} />
          )}
        </g>
      )
    })
  }

  function describe(): string {
    if (trial) return describeTrial(trial, hovered === null ? undefined : scene.parts[hovered])
    const item = drag.item ?? hovered ?? selected
    const target = item === null ? undefined : targetOf(item)
    if (item === null || !target) return 'Drag parts to move them, drag the background to pan'
    const link = getLink(picture, item)
    const format = (mm: number) => String(toUnit(mm, unit))
    if (!('kind' in target)) {
      return `enclosure: ${format(target.width)} × ${format(target.height)} ${unit}`
    }
    const { width, height } = boxOf(target)
    const shape = 'shape' in target ? target.shape.type : 'rect'
    const dimensions = {
      point: '',
      round: `, ⌀ ${format(width)}`,
      rect: `, ${format(width)} × ${format(height)}`,
    }[shape]
    const text = `${target.kind}: x ${format(target.x)}, y ${format(target.y)}${dimensions} ${unit}`
    return canMove(link) ? text : `${text}; edited in code, because ${lockReason(link)}`
  }
}

function describeTrial({ isStopped }: Trial, part: Part | undefined): string {
  if (isStopped) return 'Stopped because of an error; Restart starts again'
  if (part?.kind === 'button') return 'button: click to press'
  if (part?.kind === 'encoder') return 'encoder: scroll or drag around to turn, click to press'
  return 'Click buttons, scroll over encoders to turn them'
}

/** What the selection surrounds; a display with its bezel, a point with its pin. */
function frameOf(target: Part | Enclosure, scale: number): Box {
  if (!('kind' in target)) return { left: 0, top: 0, ...target }
  const box = boxOf(target)
  const isPoint = target.kind === 'note' && target.shape.type === 'point'
  const margin = isPoint ? PIN_FRAME / scale : target.kind === 'display' ? target.bezel : 0
  return {
    left: box.left - margin,
    top: box.top - margin,
    width: box.width + 2 * margin,
    height: box.height + 2 * margin,
  }
}

/** Where the corner handle is; the size of a display does not include its bezel. */
function cornerOf(target: Part | Enclosure) {
  const { left, top, width, height } =
    'kind' in target ? boxOf(target) : { left: 0, top: 0, ...target }
  return { x: left + width, y: top + height }
}

interface SelectionProps {
  box: Box
  corner: { x: number; y: number }
  handles: Handle[]
  scale: number
}

function Selection({ box, corner, handles, scale }: SelectionProps) {
  const { left, top, width, height } = box
  const positions: Record<Handle, { x: number; y: number }> = {
    right: { x: left + width, y: top + height / 2 },
    bottom: { x: left + width / 2, y: top + height },
    corner,
  }
  // The same size on the screen at any zoom, with a larger area to grab.
  const visible = 8 / scale
  const area = 18 / scale
  return (
    <>
      <rect className="selection" x={left} y={top} width={width} height={height} />
      {handles.map((handle) => (
        <g
          key={handle}
          data-handle={handle}
          transform={`translate(${positions[handle].x} ${positions[handle].y})`}
        >
          <rect x={-area / 2} y={-area / 2} width={area} height={area} fill="transparent" />
          <rect
            className="handle"
            x={-visible / 2}
            y={-visible / 2}
            width={visible}
            height={visible}
          />
        </g>
      ))}
    </>
  )
}

function GuideLines({ guides, enclosure }: { guides: Guides; enclosure: Enclosure }) {
  const { x, y } = guides
  return (
    <>
      {x !== undefined && <line className="guide" x1={x} x2={x} y1={0} y2={enclosure.height} />}
      {y !== undefined && <line className="guide" x1={0} x2={enclosure.width} y1={y} y2={y} />}
    </>
  )
}
