// Runs a project file and records its scene.* calls. Loaded as text into the sandbox (sandbox.ts),
// so it cannot import anything. The page checks the recorded calls; nothing here is trusted.
self.onmessage = ({ data: code }) => {
  const MAX_PARTS = 1000
  const FILE = 'project.js'
  const PREFIX = '(function (scene) { "use strict"; '

  const calls = []

  /** Position of the innermost project code on the stack. */
  function position(stack) {
    const match = /project\.js:(\d+):(\d+)/.exec(String(stack))
    if (!match) return undefined
    const line = Number(match[1])
    const column = Number(match[2])
    return { line, column: line === 1 ? Math.max(1, column - PREFIX.length) : column }
  }

  /** Copies a value into plain data that can be posted. */
  function toData(value, depth = 0) {
    if (typeof value === 'function') return '[function]'
    if (typeof value === 'symbol' || typeof value === 'bigint') return String(value)
    if (typeof value !== 'object' || value === null) return value
    if (depth === 3) return '[object]'
    if (Array.isArray(value)) return value.slice(0, 100).map((item) => toData(item, depth + 1))
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, toData(item, depth + 1)]),
    )
  }

  function record(method, props) {
    if (calls.length === MAX_PARTS) throw new Error(`More than ${MAX_PARTS} parts`)
    calls.push({ method, props: toData(props), position: position(new Error().stack) })
  }

  function requireFunction(name, fn) {
    if (typeof fn !== 'function') throw new TypeError(`${name} needs a function`)
  }

  // Events do nothing until milestone 5.
  const listener = (name) => (fn) => requireFunction(name, fn)
  const pressEvents = { onPress: listener('onPress'), onRelease: listener('onRelease') }

  const scene = Object.freeze({
    enclosure(props) {
      record('enclosure', props)
    },
    display(props) {
      record('display', props)
      let drawn = false
      return Object.freeze({
        // The content is drawn from milestone 3.
        draw(fn) {
          requireFunction('draw', fn)
          if (drawn) throw new Error('A display can have only one draw callback')
          drawn = true
        },
      })
    },
    button(props) {
      record('button', props)
      return Object.freeze({ ...pressEvents })
    },
    encoder(props) {
      record('encoder', props)
      return Object.freeze({ ...pressEvents, onTurn: listener('onTurn') })
    },
    every: (_ms, fn) => requireFunction('every', fn),
    after: (_ms, fn) => requireFunction('after', fn),
  })

  let result
  try {
    // The prefix stays on the first line so that line numbers match the file.
    // oxlint-disable-next-line no-eval -- running project code is the purpose; the sandbox isolates it
    const run = (0, eval)(`${PREFIX}${code}\n})\n//# sourceURL=${FILE}`)
    run(scene)
    result = { type: 'done', calls }
  } catch (error) {
    const isError = error instanceof Error
    result = {
      type: 'error',
      message: isError ? `${error.name}: ${error.message}` : `Thrown: ${String(toData(error))}`,
      position: isError ? position(error.stack) : undefined,
    }
  }
  self.postMessage(result)
}
