import { expect, it, vi } from 'vitest'

vi.mock('@/store', () => ({ useAppStore: () => null }))
const { originOf } = await import('./question-place')

const kept = [{ tab: { entityId: 'chat-one' }, ai: { id: 'claude' }, title: 'Anel' }] as never

it('tells whether the conversation of a kept question can still go on', () => {
  expect(originOf('chat-one', kept, () => true)).toEqual({
    id: 'chat-one',
    title: 'Anel',
    is: 'open'
  })
  expect(originOf('chat-one', kept, () => false).is).toBe('ended')
  expect(originOf('chat-two', kept, () => true)).toEqual({
    id: 'chat-two',
    title: null,
    is: 'gone'
  })
})
