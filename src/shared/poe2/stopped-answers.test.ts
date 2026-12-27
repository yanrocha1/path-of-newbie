import { expect, it } from 'vitest'
import { stoppedAnswers } from './stopped-answers'

type Rows = Parameters<typeof stoppedAnswers>[0]
type Turn = { state: 'running' | 'completed' | 'interrupted'; outcome?: 'success' | 'cancellation' }

/** A question, two answers with a tool between them, and how the turn is. */
const turn = (id: string, { state, outcome }: Turn): Rows => {
  const turnScope = { kind: 'turn', turnItemId: id } as const
  const said = (itemId: string, role: 'user' | 'assistant'): Rows[number] => ({
    itemId,
    turnScope,
    body: { kind: 'message', role, blocks: [{ type: 'text', text: itemId }] }
  })
  return [
    said(`${id}-question`, 'user'),
    { itemId: id, body: { kind: 'turn', turnId: id, state, ...(outcome ? { outcome } : {}) } },
    said(`${id}-first`, 'assistant'),
    said(`${id}-last`, 'assistant')
  ]
}

it('says only the last words of the turns that did not get to their end', () => {
  const items = [
    ...turn('done', { state: 'completed', outcome: 'success' }),
    ...turn('old', { state: 'completed' }),
    ...turn('stopped', { state: 'interrupted', outcome: 'cancellation' }),
    ...turn('closed', { state: 'interrupted' }),
    ...turn('now', { state: 'running' })
  ]
  expect([...stoppedAnswers(items)]).toEqual(['stopped-last', 'closed-last'])
})
