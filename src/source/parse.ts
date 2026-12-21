import { parse, type Node, type Program } from 'acorn'

/** Parses a project file that is known to have no syntax errors. */
export function parseProject(code: string): Program {
  return parse(code, { ecmaVersion: 'latest', sourceType: 'module', locations: true })
}

/** Visits every node; `ancestors` starts with the program and ends with the parent. */
export function walk(root: Node, visit: (node: Node, ancestors: readonly Node[]) => void) {
  const ancestors: Node[] = []
  const descend = (value: unknown) => {
    if (Array.isArray(value)) value.forEach(descend)
    else if (isNode(value)) {
      visit(value, ancestors)
      ancestors.push(value)
      Object.values(value).forEach(descend)
      ancestors.pop()
    }
  }
  descend(root)
}

function isNode(value: unknown): value is Node {
  return typeof value === 'object' && value !== null && 'type' in value && 'start' in value
}
