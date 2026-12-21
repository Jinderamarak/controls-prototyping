import { useMemo, useRef, useState } from 'react'
import type { Picture } from '../runner/evaluate.ts'
import type { Button, Display, Encoder, Part } from '../scene/types.ts'
import type { TextEdit } from '../source/lengthLiteral.ts'
import { pixelsToPath } from './pixelsToPath.ts'
import { usePartDrag } from './usePartDrag.ts'

interface PanelViewProps {
  picture: Picture
  /** False while the picture is older than the code. */
  editable: boolean
  onEdit: (edits: TextEdit[]) => boolean
}

/** The front of the enclosure, drawn in millimetres and scaled to fit. */
export function PanelView({ picture, editable, onEdit }: PanelViewProps) {
  const svg = useRef<SVGSVGElement>(null)
  const { drag, handlers } = usePartDrag({ svg, picture, editable, onEdit })
  const [hovered, setHovered] = useState<number | null>(null)

  const { scene, placements } = picture
  const { enclosure, parts } = scene
  const margin = Math.max(enclosure.width, enclosure.height) * 0.05
  const viewBox = [
    -margin,
    -margin,
    enclosure.width + 2 * margin,
    enclosure.height + 2 * margin,
  ].join(' ')

  return (
    <>
      <svg ref={svg} className="panel" viewBox={viewBox} role="img" aria-label="Front view">
        <rect
          className="outline"
          width={enclosure.width}
          height={enclosure.height}
          rx={enclosure.radius}
          fill={enclosure.color}
        />
        {parts.map((part, index) => {
          const moved = drag?.index === index ? { ...part, x: drag.x.mm, y: drag.y.mm } : part
          return (
            <g
              key={index}
              data-part={part.kind}
              data-locked={placements[index].locked}
              data-dragging={drag?.index === index && !drag.released}
              onPointerEnter={() => setHovered(index)}
              onPointerLeave={() => setHovered(null)}
              {...handlers(index)}
            >
              <PartView part={moved} />
            </g>
          )
        })}
      </svg>
      <p className="status">{describe()}</p>
    </>
  )

  function describe() {
    const index = drag?.index ?? hovered
    const part = index === null ? undefined : parts[index]
    if (index === null || !part) return 'Drag a part to move it'
    const placement = placements[index]
    if (placement.locked) return `${part.kind}: edited in code, because ${placement.reason}`
    const { x, y } = drag ?? placement
    return `${part.kind}: x ${x.text}, y ${y.text}`
  }
}

function PartView({ part }: { part: Part }) {
  return part.kind === 'display' ? <DisplayView display={part} /> : <ControlView control={part} />
}

function DisplayView({ display }: { display: Display }) {
  const { x, y, width, height, bezel, colors, pixels, resolution } = display
  const [columns] = resolution
  const lit = useMemo(() => pixels && pixelsToPath(pixels, columns), [pixels, columns])
  return (
    <>
      {bezel > 0 && (
        <rect
          className="outline"
          x={x - bezel}
          y={y - bezel}
          width={width + 2 * bezel}
          height={height + 2 * bezel}
          fill="#0b0b0b"
        />
      )}
      <rect className="outline" x={x} y={y} width={width} height={height} fill={colors.bg} />
      {lit && (
        <path
          d={lit}
          fill={colors.fg}
          transform={`translate(${x} ${y}) scale(${width / columns})`}
        />
      )}
    </>
  )
}

function ControlView({ control }: { control: Button | Encoder }) {
  const { kind, x, y, shape, color } = control
  const width = shape.type === 'round' ? shape.size : shape.width
  const height = shape.type === 'round' ? shape.size : shape.height
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect
        className="outline"
        x={-width / 2}
        y={-height / 2}
        width={width}
        height={height}
        rx={shape.type === 'round' ? shape.size / 2 : shape.radius}
        fill={color}
      />
      {kind === 'encoder' && <EncoderMark width={width} height={height} />}
    </g>
  )
}

/** The pointer line that tells a knob from a button; two tones keep it visible on any colour. */
function EncoderMark({ width, height }: { width: number; height: number }) {
  const thickness = Math.min(width, height) * 0.07
  const line = { y1: -height * 0.42, y2: -height * 0.2, strokeLinecap: 'round' } as const
  return (
    <>
      <line {...line} stroke="#000" strokeOpacity={0.45} strokeWidth={thickness * 2} />
      <line {...line} stroke="#fff" strokeWidth={thickness} />
    </>
  )
}
