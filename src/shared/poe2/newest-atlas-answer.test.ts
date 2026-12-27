import { expect, it } from 'vitest'
import { newestAtlasAnswer } from './newest-atlas-answer'

type Rows = Parameters<typeof newestAtlasAnswer>[0]

const STEPS = '```poe2-atlas\n{"tree":1,"steps":[{"point":101}]}\n```'
const said = (itemId: string, sequence: number, text: string, agentId?: string): Rows[number] => ({
  itemId,
  sequence,
  ...(agentId ? { agentId } : {}),
  body: {
    kind: 'message',
    role: itemId.startsWith('user') ? 'user' : 'assistant',
    blocks: [{ type: 'text', text }]
  }
})
const newest = (rows: Rows, stopped: readonly string[] = []) =>
  newestAtlasAnswer(rows, new Set(stopped))

it('finds the last answer with steps, whatever was said after it', () => {
  const rows = [said('a', 1, STEPS), said('b', 2, STEPS), said('c', 3, 'Because they are cheap.')]
  expect(newest(rows)).toEqual({ id: 'b', at: 2 })
  expect(newest([])).toBeNull()
  expect(newest([said('c', 3, 'Just words')])).toBeNull()
})

it('does not count the person, a helper of the AI, nor words about the block', () => {
  const rows = [
    said('a', 1, STEPS),
    said('user', 2, STEPS),
    said('b', 3, STEPS, 'helper'),
    said('c', 4, 'The poe2-atlas block is how I suggest steps.')
  ]
  expect(newest(rows)).toEqual({ id: 'a', at: 1 })
})

it('counts one that was wrong or cut: the one before it no longer decides', () => {
  expect(newest([said('a', 1, STEPS), said('b', 2, '```poe2-atlas\n{oops}\n```')])?.id).toBe('b')
  expect(newest([said('a', 1, STEPS), said('b', 2, STEPS.slice(0, 30))], ['b'])?.id).toBe('b')
})
