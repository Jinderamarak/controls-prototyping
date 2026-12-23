import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { LocalAccessDialog } from './LocalAccessDialog.tsx'

const render = (access: 'ask' | 'waiting' | 'blocked') =>
  renderToStaticMarkup(<LocalAccessDialog access={access} onConnect={() => {}} />)

test('explains the permission before the browser asks', () => {
  const html = render('ask')
  expect(html).toContain('local network access')
  expect(html).toContain('>Connect</button>')
})

test('says what to choose while the browser asks', () => {
  const html = render('waiting')
  expect(html).toContain('choose Allow')
  expect(html).toContain('disabled')
})

test('says how to allow it when it is blocked, and offers another try', () => {
  const html = render('blocked')
  expect(html).toContain('built-in browser')
  expect(html).toContain('>Try again</button>')
})
