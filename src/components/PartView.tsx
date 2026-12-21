import { useMemo } from 'react'
import type { Button, Display, Encoder, Part } from '../scene/types.ts'
import { boxOf } from '../scene/geometry.ts'
import { pixelsToPath } from './pixelsToPath.ts'

/** Draws one part in millimetres. */
export function PartView({ part, angle = 0 }: { part: Part; angle?: number }) {
  if (part.kind === 'display') return <DisplayView display={part} />
  return <ControlView control={part} angle={angle} />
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

interface ControlViewProps {
  control: (Button | Encoder) & Part
  /** How far an encoder is turned, in degrees clockwise. */
  angle: number
}

function ControlView({ control, angle }: ControlViewProps) {
  const { kind, x, y, shape, color } = control
  const { width, height } = boxOf(control)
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
      {kind === 'encoder' && <EncoderMark size={Math.min(width, height)} angle={angle} />}
    </g>
  )
}

/** The pointer line that tells a knob from a button; two tones keep it visible on any colour. */
function EncoderMark({ size, angle }: { size: number; angle: number }) {
  const thickness = size * 0.07
  const line = { y1: -size * 0.42, y2: -size * 0.2, strokeLinecap: 'round' } as const
  return (
    <g transform={`rotate(${angle})`}>
      <line {...line} stroke="#000" strokeOpacity={0.45} strokeWidth={thickness * 2} />
      <line {...line} stroke="#fff" strokeWidth={thickness} />
    </g>
  )
}
