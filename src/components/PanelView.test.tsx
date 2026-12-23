import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { buildScene } from '../scene/buildScene.ts'
import { measureText } from '../scene/measureText.testing.ts'
import type { SceneCall } from '../scene/types.ts'
import type { CallLink } from '../source/linkCalls.ts'
import { PanelView } from './PanelView.tsx'

function render(isTrying: boolean, ...parts: SceneCall[]) {
  const enclosure = { method: 'enclosure', props: { width: 100, height: 50 } }
  const { scene } = buildScene([enclosure, ...parts], () => true, measureText)
  const locked: CallLink = { locked: true, reason: 'test' }
  return renderToStaticMarkup(
    <PanelView
      picture={{ scene: scene!, links: [locked, ...parts.map(() => locked)], code: '' }}
      editable
      selected={null}
      unit="mm"
      grid={1}
      onSelect={() => {}}
      onChange={() => true}
      onDelete={() => {}}
      trial={isTrying ? { isStopped: false, onEvent: () => {} } : null}
    />,
  )
}

test('draws parts in creation order, controls around their centre', () => {
  const html = render(
    false,
    { method: 'encoder', props: { x: 20, y: 20, size: 10 } },
    { method: 'display', props: { x: 40, y: 10, preset: 'oled-0.96', bezel: 1 } },
  )

  expect(html).toContain('viewBox="-5 -5 110 60"')
  expect(html).toContain('translate(20 20)')
  expect(html).toContain('x="-5" y="-5" width="10" height="10" rx="5"')
  expect(html).toContain('x="39" y="9"')
  expect(html.indexOf('data-part="encoder"')).toBeLessThan(html.indexOf('data-part="display"'))
})

test('marks an encoder that can be clicked', () => {
  const encoder = { method: 'encoder', props: { x: 20, y: 20, size: 10 } }
  expect(render(false, encoder)).not.toContain('class="clickable"')
  expect(render(false, { ...encoder, clickable: true })).toContain('class="clickable"')
})

test('draws texts and notes under the controls, and notes only while editing', () => {
  const parts = [
    { method: 'button', props: { x: 20, y: 20, size: 10 } },
    { method: 'note', props: { x: 20, y: 20, shape: 'rect', width: 9, height: 9, text: 'Free' } },
    { method: 'text', props: { x: 20, y: 40, text: 'Menu', height: 3 } },
  ]
  const html = render(false, ...parts)
  const order = ['data-part="note"', 'data-part="text"', 'data-part="button"', 'Free']
  const places = order.map((mark) => html.indexOf(mark))
  expect(places).not.toContain(-1)
  expect(places).toEqual(places.toSorted((a, b) => a - b))
  // The index is still the one in the scene.
  expect(html).toContain('data-part="text" data-index="2"')

  const tried = render(true, ...parts)
  expect(tried).toContain('Menu')
  expect(tried).not.toContain('Free')
  expect(tried).not.toContain('data-part="note"')
})
