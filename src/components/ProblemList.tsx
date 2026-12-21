import type { Problem, SourcePosition } from '../scene/types.ts'

interface ProblemListProps {
  problems: Problem[]
  onSelect: (position: SourcePosition) => void
}

export function ProblemList({ problems, onSelect }: ProblemListProps) {
  return (
    <ul className="problems" aria-label="Problems" aria-live="polite">
      {problems.map(({ severity, message, position }, index) => (
        <li key={index} data-severity={severity}>
          {position ? (
            <button type="button" onClick={() => onSelect(position)}>
              Line {position.line}: {message}
            </button>
          ) : (
            message
          )}
        </li>
      ))}
    </ul>
  )
}
