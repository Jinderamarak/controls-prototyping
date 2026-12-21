// Runs a project file, records its scene.* calls and draws its displays. Loaded as text
// (workerSource.ts), so it cannot import anything; FONTS, PRESET_RESOLUTIONS and createDrawing are
// defined there. The page checks the result; nothing here is trusted.

/** `icons` holds the bitmaps known so far, by `name@size`. */
self.onmessage = ({ data: { code, icons } }) => {
  const MAX_PARTS = 1000
  /** Also in buildScene.ts. */
  const MAX_RESOLUTION = 2048
  const FILE = 'project.js'
  const PREFIX = '(function (scene) { "use strict"; '

  const calls = []
  /** The displays to draw once the file has run. */
  const drawings = []
  /** Icons that were drawn but are not in `icons`, by the same key. */
  const missingIcons = new Map()

  /** Position of the innermost project code on the stack. */
  function position(stack) {
    const match = /project\.js:(\d+):(\d+)/.exec(String(stack))
    if (!match) return undefined
    const line = Number(match[1])
    const column = Number(match[2])
    return { line, column: line === 1 ? Math.max(1, column - PREFIX.length) : column }
  }

  function describe(thrown) {
    if (!(thrown instanceof Error)) return { message: `Thrown: ${String(toData(thrown))}` }
    return { message: `${thrown.name}: ${thrown.message}`, position: position(thrown.stack) }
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
    const call = { method, props: toData(props), position: position(new Error().stack) }
    calls.push(call)
    return call
  }

  function getIcon(name, size) {
    const key = `${name}@${size}`
    const icon = icons.get(key)
    if (!icon && !missingIcons.has(key)) {
      missingIcons.set(key, { name, size, position: position(new Error().stack) })
    }
    return icon
  }

  /** Null when the resolution is wrong, which the page reports. */
  function readResolution(props) {
    const preset = props?.preset
    const resolution =
      props?.resolution ??
      (Object.hasOwn(PRESET_RESOLUTIONS, preset) ? PRESET_RESOLUTIONS[preset] : null)
    const isValid =
      Array.isArray(resolution) &&
      resolution.length === 2 &&
      resolution.every((side) => Number.isInteger(side) && side > 0 && side <= MAX_RESOLUTION)
    return isValid ? resolution : null
  }

  function draw({ call, callback }) {
    const resolution = readResolution(call.props)
    if (!resolution) return
    const [width, height] = resolution
    const pixels = new Uint8Array(width * height)
    const returned = callback(createDrawing({ width, height, pixels, fonts: FONTS, getIcon }))
    if (returned instanceof Promise) throw new Error('A draw callback must not be async')
    call.pixels = pixels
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
      const call = record('display', props)
      let drawn = false
      return Object.freeze({
        draw(callback) {
          requireFunction('draw', callback)
          if (drawn) throw new Error('A display can have only one draw callback')
          drawn = true
          drawings.push({ call, callback })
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

  try {
    // The prefix stays on the first line so that line numbers match the file.
    // oxlint-disable-next-line no-eval -- running project code is the purpose; the sandbox isolates it
    const run = (0, eval)(`${PREFIX}${code}\n})\n//# sourceURL=${FILE}`)
    run(scene)
  } catch (error) {
    self.postMessage({ type: 'error', ...describe(error) })
    return
  }

  let drawError
  try {
    drawings.forEach(draw)
  } catch (error) {
    // The calls are still sent, because a wrong part may be the cause.
    drawError = describe(error)
  }
  self.postMessage({ type: 'done', calls, missingIcons: [...missingIcons.values()], drawError })
}
