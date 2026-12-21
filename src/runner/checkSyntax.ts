import { parse, type Options } from 'acorn'
import type { Problem } from '../scene/types.ts'

/** What worker.js puts around the file; only the meaning has to match, not the text. */
const WRAPPER_START = '(function (scene) { "use strict"; '
const WRAPPER_END = '\n})'

/**
 * Finds a syntax error before the code is run, because browsers do not tell where in an evaluated
 * file it is.
 */
export function checkSyntax(code: string): Problem | null {
  const options: Options = { ecmaVersion: 'latest', sourceType: 'module', locations: true }
  try {
    const module = parse(code, options).body.find((node) => /^(Import|Export)/.test(node.type))
    if (module?.loc) {
      const { line, column } = module.loc.start
      return problem('import and export are not available', line, column)
    }
  } catch (error) {
    return fromParser(error, 0)
  }

  // The file runs inside a function, where some things are not allowed that a module allows:
  // awaiting, or declaring another `scene`.
  try {
    parse(WRAPPER_START + code + WRAPPER_END, { ...options, sourceType: 'script' })
  } catch (error) {
    return fromParser(error, WRAPPER_START.length)
  }
  return null
}

function fromParser(error: unknown, firstLineOffset: number): Problem {
  if (!(error instanceof SyntaxError) || !('loc' in error)) throw error
  const { line, column } = error.loc as { line: number; column: number }
  const message = `Syntax error: ${error.message.replace(/ \(\d+:\d+\)$/, '')}`
  return problem(message, line, line === 1 ? column - firstLineOffset : column)
}

/** Takes a column counted from 0, as the parser does. */
function problem(message: string, line: number, column: number): Problem {
  return { severity: 'error', message, position: { line, column: column + 1 } }
}
