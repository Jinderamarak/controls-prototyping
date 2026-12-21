// The drawing object that display.draw() gets. Runs in the worker; loaded as text (workerSource.ts),
// so it cannot import anything. The object writes into `pixels`, one byte (0 or 1) per pixel.
// oxlint-disable-next-line no-unused-vars -- used by worker.js
function createDrawing({ width, height, pixels, fonts, getIcon }) {
  /** A box, for characters that a font does not have. */
  const FALLBACK = [6, 0, 0, 0, 62, 34, 34, 34, 34, 34, 62]
  const MAX_ICON_SIZE = 512

  function numbers(method, values) {
    return Object.entries(values).map(([name, value]) => {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new TypeError(`d.${method} needs a number for ${name}`)
      }
      return Math.round(value)
    })
  }

  function sizes(method, values) {
    return numbers(method, values).map((value, index) => {
      if (value >= 0) return value
      throw new RangeError(`d.${method}: ${Object.keys(values)[index]} must not be negative`)
    })
  }

  /** Checks the options and fills in defaults. `choices` lists the values of each, default first. */
  function readOptions(method, options, choices) {
    if (options === undefined) options = {}
    if (typeof options !== 'object' || options === null) {
      throw new TypeError(`d.${method}: options must be an object, e.g. { color: "off" }`)
    }
    for (const name of Object.keys(options)) {
      if (!Object.hasOwn(choices, name)) {
        const known = Object.keys(choices).join(', ')
        throw new TypeError(`d.${method} has no option "${name}"; it has ${known}`)
      }
    }
    const result = {}
    for (const [name, allowed] of Object.entries(choices)) {
      const value = options[name] ?? allowed[0]
      // Without a list, the method checks the value itself.
      if (allowed.length > 1 && !allowed.includes(value)) {
        const list = allowed.map((item) => `"${item}"`).join(', ')
        throw new TypeError(`d.${method}: ${name} must be one of ${list}`)
      }
      result[name] = value
    }
    return result
  }

  const COLOR = { color: ['on', 'off'] }
  const toBit = ({ color }) => (color === 'on' ? 1 : 0)
  const readColor = (method, options) => toBit(readOptions(method, options, COLOR))

  function set(x, y, value) {
    if (x >= 0 && y >= 0 && x < width && y < height) pixels[y * width + x] = value
  }

  function fill(left, top, w, h, value) {
    const from = Math.max(0, left)
    const to = Math.min(width, left + w)
    if (from >= to) return
    const bottom = Math.min(height, top + h)
    for (let y = Math.max(0, top); y < bottom; y++) {
      pixels.fill(value, y * width + from, y * width + to)
    }
  }

  /** Calls back with half the width of each row of a circle, from the middle outwards. */
  function circleRows(radius, onRow) {
    let half = radius
    for (let row = 0; row <= radius; row++) {
      // The added radius rounds the edge, so that small circles do not get single-pixel tips.
      while (half * half + row * row > radius * radius + radius) half--
      onRow(row, half)
    }
  }

  /** The width without empty columns on the right, so that centred text is in the middle. */
  function inkWidth([glyphWidth, ...rows]) {
    const ink = rows.reduce((all, row) => all | row, 0)
    return ink === 0 ? glyphWidth : glyphWidth - (31 - Math.clz32(ink & -ink))
  }

  return Object.freeze({
    width,
    height,

    pixel(x, y, options) {
      const [column, row] = numbers('pixel', { x, y })
      set(column, row, readColor('pixel', options))
    },

    line(x1, y1, x2, y2, options) {
      let [x, y, endX, endY] = numbers('line', { x1, y1, x2, y2 })
      const value = readColor('line', options)
      const dx = Math.abs(endX - x)
      const dy = -Math.abs(endY - y)
      const stepX = x < endX ? 1 : -1
      const stepY = y < endY ? 1 : -1
      let error = dx + dy
      for (;;) {
        set(x, y, value)
        if (x === endX && y === endY) return
        const doubled = 2 * error
        if (doubled >= dy) {
          error += dy
          x += stepX
        }
        if (doubled <= dx) {
          error += dx
          y += stepY
        }
      }
    },

    rectangle(x, y, width, height, options) {
      const [left, top] = numbers('rectangle', { x, y })
      const [w, h] = sizes('rectangle', { width, height })
      const value = readColor('rectangle', options)
      if (w === 0 || h === 0) return
      fill(left, top, w, 1, value)
      fill(left, top + h - 1, w, 1, value)
      fill(left, top, 1, h, value)
      fill(left + w - 1, top, 1, h, value)
    },

    filledRectangle(x, y, width, height, options) {
      const [left, top] = numbers('filledRectangle', { x, y })
      const [w, h] = sizes('filledRectangle', { width, height })
      fill(left, top, w, h, readColor('filledRectangle', options))
    },

    circle(x, y, radius, options) {
      const [cx, cy] = numbers('circle', { x, y })
      const [r] = sizes('circle', { radius })
      const value = readColor('circle', options)
      // One eighth of the outline, mirrored to the others.
      circleRows(r, (row, half) => {
        if (row > half) return
        for (const dx of [-half, half]) {
          for (const dy of [-row, row]) {
            set(cx + dx, cy + dy, value)
            set(cx + dy, cy + dx, value)
          }
        }
      })
    },

    filledCircle(x, y, radius, options) {
      const [cx, cy] = numbers('filledCircle', { x, y })
      const [r] = sizes('filledCircle', { radius })
      const value = readColor('filledCircle', options)
      circleRows(r, (row, half) => {
        fill(cx - half, cy + row, 2 * half + 1, 1, value)
        fill(cx - half, cy - row, 2 * half + 1, 1, value)
      })
    },

    text(x, y, text, options) {
      const [at, top] = numbers('text', { x, y })
      if (typeof text !== 'string' && typeof text !== 'number') {
        throw new TypeError('d.text needs a string or a number to write')
      }
      const settings = readOptions('text', options, {
        ...COLOR,
        font: ['medium', 'small', 'large'],
        align: ['left', 'center', 'right'],
      })
      const { glyphs } = fonts[settings.font]
      // Composed, because the fonts have "č" but no separate caron.
      const line = [...String(text).normalize('NFC')].map((character) =>
        Object.hasOwn(glyphs, character) ? glyphs[character] : FALLBACK,
      )
      if (line.length === 0) return

      const total = line.slice(0, -1).reduce((sum, [w]) => sum + w, 0) + inkWidth(line.at(-1))
      let left = at
      if (settings.align === 'center') left -= Math.floor(total / 2)
      if (settings.align === 'right') left -= total

      const value = toBit(settings)
      for (const [glyphWidth, ...rows] of line) {
        rows.forEach((bits, row) => {
          for (let column = 0; column < glyphWidth; column++) {
            if ((bits >> (glyphWidth - 1 - column)) & 1) set(left + column, top + row, value)
          }
        })
        left += glyphWidth
      }
    },

    icon(x, y, name, options) {
      const [left, top] = numbers('icon', { x, y })
      if (typeof name !== 'string') {
        throw new TypeError('d.icon needs a name, e.g. "mdi:thermometer"')
      }
      const settings = readOptions('icon', options, { ...COLOR, size: [24] })
      const { size } = settings
      if (!Number.isInteger(size) || size < 1 || size > MAX_ICON_SIZE) {
        throw new RangeError(`d.icon: size must be a whole number from 1 to ${MAX_ICON_SIZE}`)
      }
      const icon = getIcon(name, size)
      if (!icon) return
      const value = toBit(settings)
      for (let row = 0; row < size; row++) {
        for (let column = 0; column < size; column++) {
          if (icon[row * size + column]) set(left + column, top + row, value)
        }
      }
    },
  })
}
