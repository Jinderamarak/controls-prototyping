import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { App } from './App.tsx'

test('shows the code and preview panes', () => {
  const html = renderToStaticMarkup(<App />)

  expect(html).toContain('aria-label="Code"')
  expect(html).toContain('aria-label="Preview"')
})
