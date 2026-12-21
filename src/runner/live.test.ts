import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { applyUpdate, type Picture } from './evaluate.ts'
import { readLiveMessage } from './result.ts'
import { runLiveWorker, runWorker } from './runWorker.testing.ts'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

const DISPLAY = 'const s = scene.display({ resolution: [4, 1] });\n'
const DOT = `${DISPLAY}let x = 0; s.draw((d) => d.pixel(x, 0));\n`

const pixels = (...values: number[]) => Uint8Array.from(values)
const lit = (...values: number[]) => ({
  type: 'update',
  displays: [{ callIndex: 0, pixels: pixels(...values) }],
  missingIcons: [],
})

/** The display is call 0 and the control call 1. */
function runDot(code: string) {
  const { send, take } = runLiveWorker(DOT + code)
  return {
    send,
    take,
    fire: (name: 'onPress' | 'onRelease' | 'onTurn', ...args: number[]) =>
      send({ type: 'event', callIndex: 1, name, args }),
  }
}

const ENCODER = `const e = scene.encoder({});
e.onTurn((n) => { x += n });
e.onTurn(() => { if (x > 2) throw new Error("far") });
e.onPress(() => { x = 0 });`

test('keeps state between events and draws after each', () => {
  const { fire, send, take } = runDot(ENCODER)
  fire('onTurn', 1)
  expect(take()).toEqual([lit(0, 1, 0, 0)])
  send({ type: 'shown' })
  fire('onTurn', 1)
  expect(take()).toEqual([lit(0, 0, 1, 0)])
})

test('collects changes until the page has shown the last one', () => {
  const { fire, send, take } = runDot(ENCODER)
  fire('onTurn', 1)
  fire('onTurn', 1)
  fire('onPress')
  expect(take()).toHaveLength(1)
  send({ type: 'shown' })
  expect(take()).toEqual([lit(1, 0, 0, 0)])
})

test('sends nothing when no display changed or nobody listens', () => {
  const { fire, take } = runDot(ENCODER)
  fire('onPress')
  fire('onRelease')
  expect(take()).toEqual([])
})

test('reports the line of an error in a handler', () => {
  const { fire, take } = runDot(ENCODER)
  fire('onTurn', 3)
  expect(take().at(-1)).toMatchObject({
    type: 'error',
    message: 'Error: far',
    position: { line: 5 },
  })
})

test('runs timers', () => {
  const { send, take } = runDot(`scene.every(100, () => { x++ });
scene.after(250, () => { x = 0 });`)
  vi.advanceTimersByTime(100)
  expect(take()).toEqual([lit(0, 1, 0, 0)])
  send({ type: 'shown' })
  vi.advanceTimersByTime(150)
  send({ type: 'shown' })
  expect(take()).toEqual([lit(0, 0, 1, 0), lit(1, 0, 0, 0)])
})

test('does not start timers in a run that only draws', () => {
  expect(runWorker('scene.every(1, () => {}); scene.after(1, () => {})').type).toBe('done')
  expect(vi.getTimerCount()).toBe(0)
})

test('draws again when an async handler is done, and reports its error', async () => {
  const { fire, take } = runDot(`const b = scene.button({});
b.onPress(async () => { await null; x = 1 });
b.onRelease(async () => { await null; missing() });`)
  fire('onPress')
  await vi.advanceTimersByTimeAsync(0)
  expect(take()).toEqual([lit(0, 1, 0, 0)])
  fire('onRelease')
  await vi.advanceTimersByTimeAsync(0)
  expect(take()).toMatchObject([{ type: 'error', position: { line: 5 } }])
})

test('asks for an icon that appears later and draws it once it comes', () => {
  const { send, take } = runLiveWorker(`${DISPLAY}let on = false;
s.draw((d) => { if (on) d.icon(1, 0, "mdi:home", { size: 1 }) });
scene.button({}).onPress(() => { on = true });`)
  send({ type: 'event', callIndex: 1, name: 'onPress', args: [] })
  expect(take()).toMatchObject([{ displays: [], missingIcons: [{ name: 'mdi:home', size: 1 }] }])
  send({ type: 'shown' })
  send({ type: 'icons', icons: new Map([['mdi:home@1', pixels(1)]]) })
  expect(take()).toEqual([lit(0, 1, 0, 0)])
})

test.each([
  ['scene.button({})', 'Parts can only be made while the file runs'],
  ['s.draw(() => {})', 'draw can only be set while the file runs'],
])('refuses %s in a handler', (code, message) => {
  const { take } = runLiveWorker(`${DISPLAY}scene.after(1, () => { ${code} })`)
  vi.advanceTimersByTime(1)
  expect(take()).toMatchObject([{ type: 'error', message: expect.stringContaining(message) }])
})

test.each(['every(0, () => {})', 'every(1e10, () => {})', 'after("1s", () => {})'])(
  'refuses the time in %s',
  (call) => {
    expect(runWorker(`scene.${call}`)).toMatchObject({
      type: 'error',
      message: expect.stringContaining('needs a time in milliseconds'),
    })
  },
)

test.each([null, { type: 'update', displays: [null], missingIcons: [] }, { type: 'done' }])(
  'refuses the forged message %j',
  (data) => {
    expect(readLiveMessage(data)).toMatchObject({ type: 'error' })
  },
)

test('puts only pixels of the right size on a display', () => {
  const display = {
    kind: 'display' as const,
    x: 0,
    y: 0,
    width: 4,
    height: 1,
    bezel: 0,
    resolution: [4, 1] as [number, number],
    colors: { fg: '#fff', bg: '#000' },
    pixels: null,
  }
  const picture: Picture = {
    code: '',
    links: [],
    scene: {
      enclosure: { callIndex: 0, width: 9, height: 9, radius: 0, depth: 20, color: '#222' },
      parts: [
        { ...display, callIndex: 1 },
        { ...display, callIndex: 2 },
      ],
    },
  }
  const { parts } = applyUpdate(picture, [
    { callIndex: 1, pixels: pixels(1, 0, 0, 0) },
    { callIndex: 2, pixels: pixels(1) },
    { callIndex: 9, pixels: 'x' },
  ]).scene
  expect(parts[0]).toMatchObject({ pixels: pixels(1, 0, 0, 0) })
  expect(parts[1]).toBe(picture.scene.parts[1])
})
