import { expect, test } from 'vitest'
import type { Picture } from '../runner/evaluate.ts'
import { runWorker } from '../runner/runWorker.testing.ts'
import { buildScene } from '../scene/buildScene.ts'
import { linkCalls } from '../source/linkCalls.ts'
import { canMove, centrePart, getHandles, getLink, movePart, resizeItem } from './item.ts'
import { snapMove } from './snap.ts'
import { fitView, panView, rulerMarks, zoomView } from './viewport.ts'

const FREE = { grid: 0, tolerance: 0 }

function draw(parts: string): Picture {
  const code = `scene.enclosure({ width: 100, height: 50 });\n${parts}`
  const result = runWorker(code)
  if (result.type === 'error') throw new Error(result.message)
  const { scene, problems } = buildScene(result.calls, () => true)
  if (!scene) throw new Error(problems[0].message)
  return { scene, links: linkCalls(code, result.calls), code }
}

test('moves a part and keeps its units', () => {
  const picture = draw('scene.button({ x: "1in", y: 10, size: 8 })')
  expect(movePart(picture, 0, { x: 12.7, y: 0.04 }, 'mm', FREE)).toMatchObject({
    target: { x: expect.closeTo(38.1), y: 10 },
    changes: { x: '"1.5in"', y: '10' },
  })
})

test('snaps to the grid only along the axis that moves', () => {
  const picture = draw('scene.button({ x: 10.3, y: 10.3, size: 8 })')
  const draft = movePart(picture, 0, { x: 3, y: 0.4 }, 'mm', { grid: 1, tolerance: 0 })
  expect(draft?.changes).toEqual({ x: '13', y: '10.3' })
})

test('aligns edges and centres before the grid and shows where', () => {
  const box = { left: 0, top: 0, width: 10, height: 10 }
  const other = { left: 30.2, top: 21, width: 6, height: 6 }
  const input = {
    box,
    anchor: { x: 5, y: 5 },
    others: [other],
    enclosure: { width: 90, height: 99 },
  }
  const options = { grid: 5, tolerance: 1 }
  expect(snapMove({ ...input, delta: { x: 30, y: 2 } }, options)).toEqual({
    delta: { x: 30.2, y: 0 },
    guides: { x: 30.2, y: undefined },
  })
  // The nearest line wins: centre on centre at 28.2, not the left edges at 30.2.
  expect(snapMove({ ...input, delta: { x: 28.9, y: 17.1 } }, options)).toMatchObject({
    delta: { x: 28.200000000000003, y: 17 },
    guides: { x: 33.2, y: 27 },
  })
  expect(snapMove({ ...input, delta: { x: 40.5, y: 11 } }, options)).toMatchObject({
    delta: { x: 40, y: 10 },
    guides: { x: 45 },
  })
})

test('prefers the centre when edges line up as well', () => {
  const box = { left: 0, top: 0, width: 8, height: 8 }
  const others = [{ ...box, left: 20 }]
  const input = { box, anchor: { x: 4, y: 4 }, others, enclosure: { width: 90, height: 90 } }
  const { guides } = snapMove({ ...input, delta: { x: 19.5, y: 60 } }, { grid: 0, tolerance: 1 })
  expect(guides.x).toBe(24)
})

test('resizes a control around its centre and others from the corner', () => {
  const picture = draw(`scene.button({ x: 20, y: 20, size: 8 })
scene.button({ x: 50, y: 20, shape: "rect", width: 10, height: 6, radius: 3 })
scene.display({ x: 60, y: 20, diagonal: "50mm", resolution: [400, 300] })
scene.display({ x: 60, y: 20, preset: "oled-0.96" })`)
  const by = (x: number, y: number) => ({ x, y })
  expect(resizeItem(picture, 0, 'right', by(1, 9), 'mm', 0)?.changes).toEqual({ size: '10' })
  expect(resizeItem(picture, 0, 'bottom', by(9, -90), 'mm', 0)?.changes).toEqual({ size: '0.5' })
  expect(resizeItem(picture, 1, 'corner', by(1.2, -1), 'mm', 1)).toMatchObject({
    target: { shape: { width: 12, height: 4, radius: 2 } },
    changes: { width: '12', height: '4' },
  })
  expect(resizeItem(picture, 2, 'corner', by(8, 6), 'mm', 5)).toMatchObject({
    target: { width: 48, height: 36 },
    changes: { diagonal: '"60mm"' },
  })
  expect(resizeItem(picture, 3, 'corner', by(0, 0), 'in', 0)?.changes).toEqual({
    diagonal: '"0.96in"',
  })
  expect(resizeItem(picture, 'enclosure', 'right', by(5, 5), 'mm', 0)?.changes).toEqual({
    width: '105',
  })
})

test('offers only what the code allows', () => {
  const picture = draw(`const s = 8
scene.button({ x: 20, y: 20, size: s })
scene.button({ x: s, y: 20, shape: "rect", width: 10, height: s })
scene.display({ x: 60, y: 20, preset: "oled-0.96" })
scene.encoder({ x: 60, y: 20, size: 8 })`)
  const { parts } = picture.scene
  expect(parts.map((_, index) => canMove(getLink(picture, index)))).toEqual([
    true,
    false,
    true,
    true,
  ])
  expect(parts.map((_, index) => getHandles(picture, index))).toEqual([
    [],
    ['right'],
    ['corner'],
    ['right', 'bottom'],
  ])
  expect(getHandles(picture, 'enclosure')).toEqual(['right', 'bottom', 'corner'])
})

test('centres a part in the enclosure', () => {
  const picture = draw(`scene.button({ x: 20, y: 20, size: 8 })
scene.display({ x: 0, y: 0, diagonal: "50mm", resolution: [400, 300] })`)
  expect(centrePart(picture, 0, 'x', 'mm')).toEqual({ x: '50' })
  expect(centrePart(picture, 1, 'x', 'mm')).toEqual({ x: '30' })
  expect(centrePart(picture, 1, 'y', 'mm')).toEqual({ y: '10' })
})

test('fits, zooms and pans the view', () => {
  const view = fitView({ width: 480, height: 480 }, { width: 100, height: 50 })
  expect(view).toEqual({ scale: 4, left: -10, top: -35 })
  const zoomed = zoomView(view, 2, { x: 40, y: 140 })
  expect(zoomed).toEqual({ scale: 8, left: -5, top: -17.5 })
  expect(panView(zoomed, 80, -8)).toEqual({ scale: 8, left: -15, top: -16.5 })
})

test('labels the ruler at round values', () => {
  const labels = (pixelsPerUnit: number) =>
    rulerMarks(0, 200 / pixelsPerUnit, pixelsPerUnit).flatMap(({ label }) => label ?? [])
  expect(labels(5)).toEqual(['0', '20', '40'])
  expect(labels(500)).toEqual(['0', '0.2', '0.4'])
  expect(rulerMarks(-1, 1, 60).map(({ value }) => value)).toEqual([
    -1, -0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8, 1,
  ])
})
