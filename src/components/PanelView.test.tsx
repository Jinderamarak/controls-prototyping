import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { buildScene } from '../scene/buildScene.ts'
import type { Placement } from '../source/linkCalls.ts'
import { PanelView } from './PanelView.tsx'

test('draws parts in creation order, controls around their centre', () => {
  const { scene } = buildScene(
    [
      { method: 'enclosure', props: { width: 100, height: 50 } },
      { method: 'encoder', props: { x: 20, y: 20, size: 10 } },
      { method: 'display', props: { x: 40, y: 10, preset: 'oled-0.96', bezel: 1 } },
    ],
    () => true,
  )
  const placements: Placement[] = [
    { locked: true, reason: 'test' },
    { locked: true, reason: 'test' },
  ]
  const html = renderToStaticMarkup(
    <PanelView picture={{ scene: scene!, placements, code: '' }} editable onEdit={() => true} />,
  )

  expect(html).toContain('viewBox="-5 -5 110 60"')
  expect(html).toContain('translate(20 20)')
  expect(html).toContain('x="-5" y="-5" width="10" height="10" rx="5"')
  expect(html).toContain('x="39" y="9"')
  expect(html.indexOf('data-part="encoder"')).toBeLessThan(html.indexOf('data-part="display"'))
})
