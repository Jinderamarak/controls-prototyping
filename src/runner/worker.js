// Runs a project file, records its scene.* calls and draws its displays. Loaded as text
// (workerSource.ts), so it cannot import anything; FONTS, PRESET_RESOLUTIONS and createDrawing are
// defined there. The page checks the result; nothing here is trusted.

/**
 * The first message starts the run. `icons` holds the bitmaps known so far, by `name@size`. A live
 * run goes on after its first answer: it takes events, and its timers run.
 */
self.onmessage = ({ data: { code, icons, live } }) => {
  const MAX_PARTS = 1000
  /** Also in buildScene.ts. */
  const MAX_RESOLUTION = 2048
  /** Browsers run a timer with a longer delay at once. */
  const MAX_DELAY = 2 ** 31 - 1
  const FILE = 'project.js'
  const PREFIX = '(function (scene) { "use strict"; '

  const calls = []
  /** The displays to draw once the file has run. */
  const drawings = []
  /** Icons that were drawn but are not in `icons`, by the same key. */
  const missingIcons = new Map()
  /** Handlers by `eventKey`, in the order they were added. */
  const listeners = new Map()
  /** Whether the file itself is still running, which is when parts can be made. */
  let isLoading = true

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
    if (!isLoading) throw new Error('Parts can only be made while the file runs, not later')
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

  const eventKey = (callIndex, name) => `${callIndex}:${name}`

  /**
   * Makes the methods that add handlers to the part recorded last, e.g. `onPress`. The call notes
   * whether it can be clicked, which the view shows.
   */
  function eventMethods(...names) {
    const callIndex = calls.length - 1
    return Object.fromEntries(
      names.map((name) => [
        name,
        (fn) => {
          requireFunction(name, fn)
          if (name !== 'onTurn') calls[callIndex].clickable = true
          const key = eventKey(callIndex, name)
          listeners.set(key, [...(listeners.get(key) ?? []), fn])
        },
      ]),
    )
  }

  function readDelay(name, ms, min) {
    if (typeof ms === 'number' && ms >= min && ms <= MAX_DELAY) return ms
    throw new RangeError(`${name} needs a time in milliseconds, from ${min} to ${MAX_DELAY}`)
  }

  function fail(error) {
    self.postMessage({ type: 'error', ...describe(error) })
  }

  /** Runs a handler and shows what it changed. */
  function handle(fn, ...args) {
    try {
      const returned = fn(...args)
      if (returned instanceof Promise) returned.then(refresh, fail)
      refresh()
    } catch (error) {
      fail(error)
    }
  }

  /** Whether the page still has to show the last update; until then, changes are collected. */
  let isPageBusy = false
  let needsRefresh = false
  let reportedIcons = 0

  /** Draws all displays again and sends those that changed. */
  function refresh() {
    if (isPageBusy) {
      needsRefresh = true
      return
    }
    needsRefresh = false
    const displays = []
    for (const drawing of drawings) {
      const { call } = drawing
      const before = call.pixels
      draw(drawing)
      if (before?.some((pixel, index) => pixel !== call.pixels[index])) {
        displays.push({ callIndex: calls.indexOf(call), pixels: call.pixels })
      }
    }
    const newIcons = [...missingIcons.values()].slice(reportedIcons)
    reportedIcons = missingIcons.size
    if (displays.length === 0 && newIcons.length === 0) return
    isPageBusy = true
    self.postMessage({ type: 'update', displays, missingIcons: newIcons })
  }

  function receive(message) {
    switch (message.type) {
      case 'event':
        for (const fn of listeners.get(eventKey(message.callIndex, message.name)) ?? []) {
          handle(fn, ...message.args)
        }
        break
      case 'icons':
        icons = message.icons
        handle(() => {})
        break
      case 'shown':
        isPageBusy = false
        if (needsRefresh) handle(() => {})
        break
      case 'ping':
        self.postMessage({ type: 'pong', count: message.count })
    }
  }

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
          if (!isLoading) throw new Error('draw can only be set while the file runs, not later')
          if (drawn) throw new Error('A display can have only one draw callback')
          drawn = true
          drawings.push({ call, callback })
        },
      })
    },
    button(props) {
      record('button', props)
      return Object.freeze(eventMethods('onPress', 'onRelease'))
    },
    encoder(props) {
      record('encoder', props)
      return Object.freeze(eventMethods('onPress', 'onRelease', 'onTurn'))
    },
    text(props) {
      record('text', props)
    },
    note(props) {
      record('note', props)
    },
    every(ms, fn) {
      const delay = readDelay('every', ms, 1)
      requireFunction('every', fn)
      if (live) setInterval(() => handle(fn), delay)
    },
    after(ms, fn) {
      const delay = readDelay('after', ms, 0)
      requireFunction('after', fn)
      if (live) setTimeout(() => handle(fn), delay)
    },
  })

  try {
    // The prefix stays on the first line so that line numbers match the file.
    // oxlint-disable-next-line no-eval -- running project code is the purpose; the sandbox isolates it
    const run = (0, eval)(`${PREFIX}${code}\n})\n//# sourceURL=${FILE}`)
    run(scene)
  } catch (error) {
    fail(error)
    return
  }
  isLoading = false

  let drawError
  try {
    drawings.forEach(draw)
  } catch (error) {
    // The calls are still sent, because a wrong part may be the cause.
    drawError = describe(error)
  }
  reportedIcons = missingIcons.size
  self.postMessage({ type: 'done', calls, missingIcons: [...missingIcons.values()], drawError })
  if (live) self.onmessage = ({ data }) => receive(data)
}
