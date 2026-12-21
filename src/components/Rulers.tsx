import { UNITS, type Unit } from '../scene/units.ts'
import { rulerMarks, type Size, type View } from '../view/viewport.ts'

const THICKNESS = 20

interface RulersProps {
  view: View
  size: Size
  unit: Unit
}

/** Rulers along the top and the left, starting at the corner of the enclosure. */
export function Rulers({ view, size, unit }: RulersProps) {
  const unitSize = UNITS[unit].size
  const pixelsPerUnit = view.scale * unitSize
  const marksFor = (start: number, length: number) =>
    rulerMarks(start / unitSize, (start + length / view.scale) / unitSize, pixelsPerUnit).map(
      ({ value, label }) => ({ at: (value - start / unitSize) * pixelsPerUnit, label }),
    )

  return (
    <div className="rulers" aria-hidden="true">
      <svg width={size.width} height={THICKNESS}>
        {marksFor(view.left, size.width).map(({ at, label }) => (
          <g key={at} transform={`translate(${at} 0)`}>
            <line y1={label ? 8 : 15} y2={THICKNESS} />
            {label && (
              <text x={3} y={11}>
                {label}
              </text>
            )}
          </g>
        ))}
      </svg>
      <svg width={THICKNESS} height={size.height}>
        {marksFor(view.top, size.height).map(({ at, label }) => (
          <g key={at} transform={`translate(0 ${at})`}>
            <line x1={label ? 8 : 15} x2={THICKNESS} />
            {label && (
              <text x={3} y={11} transform="rotate(-90)">
                {label}
              </text>
            )}
          </g>
        ))}
      </svg>
      <span className="ruler-unit">{unit}</span>
    </div>
  )
}
