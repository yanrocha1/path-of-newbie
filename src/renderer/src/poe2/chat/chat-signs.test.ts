import { expect, it, vi } from 'vitest'
import { isFull, readyNow, type ChatSign } from './chat-signs'

vi.mock('../windows/shown-chat', () => ({}))
vi.mock('./kept-chats', () => ({}))

const at = (statuses: Record<string, string>) => new Map(Object.entries(statuses))

it('calls an answer ready only when it ended away from the screen, until it is opened', () => {
  const none = new Set<string>()
  const before = at({ left: 'working', shown: 'working', old: 'idle' })
  const now = at({ left: 'idle', shown: 'idle', old: 'idle' })
  const ready = readyNow(none, before, now, 'shown')
  expect([...ready]).toEqual(['left'])
  expect(readyNow(ready, now, now, 'shown')).toBe(ready)
  expect([...readyNow(ready, now, now, 'left')]).toEqual([])
  expect([...readyNow(ready, now, at({ left: 'working' }), 'shown')]).toEqual([])
  // It stopped to ask the person something.
  expect([...readyNow(none, before, at({ left: 'attention' }), 'shown')]).toEqual([])
})

it('holds a third conversation only while two others have a program open', () => {
  const signs = (all: Record<string, ChatSign>) => new Map(Object.entries(all))
  const none = new Set<string>()
  expect(isFull(signs({ a: 'answering', b: 'answering' }), none, null)).toBe(true)
  expect(isFull(signs({ a: 'answering', b: 'answering' }), none, 'a')).toBe(false)
  expect(isFull(signs({ a: 'answering', b: 'ready' }), none, null)).toBe(false)
  // A question left from another day has none, and must not hold the person forever.
  expect(isFull(signs({ a: 'answering', b: 'needs-you' }), none, null)).toBe(false)
  expect(isFull(signs({ a: 'answering', b: 'needs-you' }), new Set(['b']), null)).toBe(true)
})
