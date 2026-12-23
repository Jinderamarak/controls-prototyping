import { useMemo, type SVGProps } from 'react'
import type { Button, Display, Encoder, Note, Part, PrintedText } from '../scene/types.ts'
import { boxOf } from '../scene/geometry.ts'
import { TEXT_FONTS } from '../scene/textFont.ts'
import { pixelsToPath } from './pixelsToPath.ts'

/** Browsers round very small font sizes, so the text is drawn large and scaled down. */
const FONT_SIZE = 100
/** On the screen, in pixels. */
const PIN_RADIUS = 5
const LINE_HEIGHT = 15

interface PartViewProps {
  part: Exclude<Part, Note>
  angle?: number
}

/** Draws one part in millimetres. */
export function PartView({ part, angle = 0 }: PartViewProps) {
  if (part.kind === 'text') return <TextView text={part} />
  if (part.kind === 'display') return <DisplayView display={part} />
  return <ControlView control={part} angle={angle} />
}

function TextView({ text }: { text: PrintedText & Part }) {
  const { x, y, height, align, font, color, fontSize } = text
  const { left, top, width } = boxOf(text)
  const anchor = { left: 'start', center: 'middle', right: 'end' } as const
  return (
    <>
      <text
        className="printed"
        transform={`translate(${x} ${y + height / 2}) scale(${fontSize / FONT_SIZE})`}
        textAnchor={anchor[align]}
        fontFamily={TEXT_FONTS[font]}
        fontSize={FONT_SIZE}
        fill={color}
      >
        {text.text}
      </text>
      <rect className="grab" x={left} y={top} width={width} height={height} />
    </>
  )
}

/** Where a note can be grabbed; what it looks like is drawn by `NoteView`. */
export function NoteArea({ note, scale }: { note: Note & Part; scale: number }) {
  const { x, y, shape } = note
  if (shape.type === 'point') {
    return <circle cx={x} cy={y} r={(PIN_RADIUS + 4) / scale} fill="transparent" />
  }
  return <NoteOutline note={note} fill="transparent" />
}

/** The label and a pin keep their size on the screen at any zoom. */
export function NoteView({ note, scale }: { note: Note & Part; scale: number }) {
  const { x, y, shape, text, color } = note
  const isPoint = shape.type === 'point'
  const lines = text.split('\n')
  return (
    <>
      {!isPoint && <NoteOutline note={note} className="note-outline" fill={color} stroke={color} />}
      <g transform={`translate(${x} ${y}) scale(${1 / scale})`}>
        {isPoint && <circle className="note-pin" r={PIN_RADIUS} fill={color} />}
        {lines.map((line, index) => (
          <text
            key={index}
            className="note-label"
            x={isPoint ? PIN_RADIUS + 5 : 0}
            y={(index - (lines.length - 1) / 2) * LINE_HEIGHT}
            textAnchor={isPoint ? 'start' : 'middle'}
          >
            {line}
          </text>
        ))}
      </g>
    </>
  )
}

function NoteOutline({ note, ...rest }: { note: Note & Part } & SVGProps<SVGRectElement>) {
  const { left, top, width, height } = boxOf(note)
  const { shape } = note
  const radius = shape.type === 'round' ? shape.size / 2 : shape.type === 'rect' ? shape.radius : 0
  return <rect x={left} y={top} width={width} height={height} rx={radius} {...rest} />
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
  const { x, y, shape, color } = control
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
      {control.kind === 'encoder' && (
        <EncoderMark size={Math.min(width, height)} angle={angle} isClickable={control.clickable} />
      )}
    </g>
  )
}

interface EncoderMarkProps {
  size: number
  angle: number
  isClickable: boolean
}

/**
 * The pointer line that tells a knob from a button, and a dot in the centre when it can be clicked.
 * Two tones keep them visible on any colour.
 */
function EncoderMark({ size, angle, isClickable }: EncoderMarkProps) {
  const thickness = size * 0.07
  const line = { y1: -size * 0.42, y2: -size * 0.2, strokeLinecap: 'round' } as const
  return (
    <g transform={`rotate(${angle})`}>
      <line {...line} stroke="#000" strokeOpacity={0.45} strokeWidth={thickness * 2} />
      <line {...line} stroke="#fff" strokeWidth={thickness} />
      {isClickable && (
        <g className="clickable">
          <circle r={size * 0.11} fill="#000" fillOpacity={0.45} />
          <circle r={size * 0.075} fill="#fff" />
        </g>
      )}
    </g>
  )
}
