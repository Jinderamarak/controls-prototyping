import { expect, test, vi } from 'vitest'
import type { BridgeMessage, PageMessage } from '../../bridge/protocol.ts'
import { createFileLink, type FileEvent, type LinkState } from './fileLink.ts'

/** A socket that records what the page sends and lets the test answer. */
function setUp() {
  const target = new EventTarget()
  const sent: PageMessage[] = []
  const socket = Object.assign(target, {
    send: (data: string) => sent.push(JSON.parse(data)),
    close: () => {},
  }) as unknown as WebSocket
  const files: FileEvent[] = []
  const states: LinkState[] = []
  const link = createFileLink({
    port: 4747,
    token: 'token',
    createSocket: () => socket,
    onFile: (event) => files.push(event),
    onState: (state) => states.push(state),
  })
  const receive = (message: BridgeMessage) =>
    target.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(message) }))
  const close = (code = 1006) => target.dispatchEvent(Object.assign(new Event('close'), { code }))
  return { link, sent, files, states, receive, close, state: () => states.at(-1)! }
}

test('the first file starts the editor', () => {
  const { receive, files, state } = setUp()
  receive({ type: 'file', path: 'C:/a.js', text: 'one' })

  expect(files).toEqual([{ path: 'C:/a.js', text: 'one', isNewPath: true, hadUnsaved: false }])
  expect(state()).toMatchObject({ status: 'linked', path: 'C:/a.js', isDirty: false })
})

test('one save at a time, and the newest text after it', () => {
  const { link, receive, sent, state } = setUp()
  receive({ type: 'file', path: 'a.js', text: 'one' })

  link.save('two')
  link.save('three')
  link.save('four')
  expect(sent).toEqual([{ type: 'save', base: 'one', text: 'two' }])
  expect(state()).toMatchObject({ status: 'saving', isDirty: true })

  receive({ type: 'saved', text: 'two' })
  expect(sent.at(-1)).toEqual({ type: 'save', base: 'two', text: 'four' })
  receive({ type: 'saved', text: 'four' })
  expect(sent).toHaveLength(2)
  expect(state()).toMatchObject({ status: 'linked', isDirty: false })
})

test('typing is saved after a pause', () => {
  vi.useFakeTimers()
  const { link, receive, sent } = setUp()
  receive({ type: 'file', path: 'a.js', text: 'one' })

  link.save('o', 300)
  link.save('on', 300)
  vi.advanceTimersByTime(299)
  expect(sent).toEqual([])
  vi.advanceTimersByTime(1)
  expect(sent).toEqual([{ type: 'save', base: 'one', text: 'on' }])
  vi.useRealTimers()
})

test('when both change the file, the disk wins and the page is told', () => {
  const { link, receive, files, sent } = setUp()
  receive({ type: 'file', path: 'a.js', text: 'one' })
  link.save('page')
  receive({ type: 'file', path: 'a.js', text: 'agent' })

  expect(files.at(-1)).toEqual({ path: 'a.js', text: 'agent', isNewPath: false, hadUnsaved: true })
  link.save('agent')
  expect(sent).toHaveLength(1)
})

test('a refused write is tried again with the next change', () => {
  const { link, receive, sent, state } = setUp()
  receive({ type: 'file', path: 'a.js', text: 'one' })
  link.save('two')
  receive({ type: 'failed', message: 'Not saved: disk full' })
  expect(state()).toMatchObject({
    status: 'failed',
    message: 'Not saved: disk full',
    isDirty: true,
  })

  link.save('three')
  expect(sent.at(-1)).toEqual({ type: 'save', base: 'one', text: 'three' })
})

test('changes after the bridge is gone stay unsaved', () => {
  const { link, receive, close, sent, state } = setUp()
  receive({ type: 'file', path: 'a.js', text: 'one' })
  close()
  link.save('two')

  expect(sent).toEqual([])
  expect(state()).toMatchObject({ status: 'disconnected', isDirty: true })
})

test('another tab taking over is told apart from the bridge stopping', () => {
  const { close, state } = setUp()
  close(4000)
  expect(state().status).toBe('replaced')
})
