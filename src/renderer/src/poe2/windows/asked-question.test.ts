import { expect, it } from 'vitest'
import { agentSessionFailureFact } from '../../../../shared/agent-session/failures/agent-session-failure'
import { fateOfQuestion, isOnlyAnError, lastProblem, type ChatFacts } from './asked-question'

type Submission = ChatFacts['submissions'][number]
type Item = ChatFacts['items'][number]
type Card = NonNullable<ChatFacts['queuedMessages']>[number]

const sent = (more: Partial<Submission> = {}): Submission => ({
  clientMessageId: 'send-1',
  fence: 1,
  payloadFingerprint: 'same',
  dispatchState: 'accepted',
  providerItemId: null,
  reason: null,
  submittedAt: 1000,
  resolvedAt: null,
  ...more
})
const row = (itemId: string, body: Item['body'], turn?: string): Item =>
  ({
    itemId,
    revision: 1,
    observedAt: 1001,
    body,
    ...(turn ? { turnScope: { kind: 'turn', turnItemId: turn } } : {})
  }) as unknown as Item
const turn = (state: string, outcome?: string): Item =>
  row('turn-1', {
    kind: 'turn',
    turnId: 't1',
    state,
    requestedAt: 1000,
    ...(outcome ? { outcome } : {})
  } as Item['body'])
const prose = (text: string): Item =>
  row(
    'answer-1',
    { kind: 'message', role: 'assistant', blocks: [{ type: 'text', text }] } as Item['body'],
    'turn-1'
  )
const card = (more: Partial<Card> = {}): Card =>
  ({
    messageId: 'send-1',
    body: { blocks: [{ type: 'text', text: 'And now?' }] },
    position: 1,
    state: 'returned',
    ...more
  }) as unknown as Card
const chat = (more: Partial<ChatFacts>): ChatFacts => ({
  items: [],
  submissions: [],
  queuedMessages: [],
  queuePause: null,
  ...more
})

it('waits for the answer: recorded, accepted and working are not answered', () => {
  for (const facts of [
    chat({}),
    chat({ submissions: [sent({ dispatchState: 'pending' })] }),
    chat({ submissions: [sent()] }),
    chat({ submissions: [sent()], items: [turn('running')] })
  ]) {
    expect(fateOfQuestion(facts, 'send-1')).toEqual({ is: 'waiting' })
  }
  expect(
    fateOfQuestion(
      chat({ submissions: [sent()], items: [turn('running'), prose('Yes')] }),
      'send-1'
    )
  ).toEqual({ is: 'answering' })
  expect(
    fateOfQuestion(
      chat({ submissions: [sent()], items: [turn('completed', 'success'), prose('Yes')] }),
      'send-1'
    )
  ).toEqual({ is: 'answered' })
})

it('knows an AI that did not open, and the card from where it could leave again', () => {
  const refused = sent({
    dispatchState: 'rejected',
    reason: 'boot failed',
    rejection: agentSessionFailureFact('startFailed'),
    keptAsQueuedMessageId: 'card-1'
  } as Partial<Submission>)
  expect(fateOfQuestion(chat({ submissions: [refused] }), 'send-1')).toEqual({
    is: 'failed',
    why: 'ai-not-opened',
    card: 'card-1'
  })
})

it.each(['historyInOtherAccount', 'savedConversationMissing'] as const)(
  'knows that sending again is useless: %s',
  (kind) => {
    const refused = sent({ dispatchState: 'rejected', rejection: agentSessionFailureFact(kind) })
    expect(fateOfQuestion(chat({ submissions: [refused] }), 'send-1')).toMatchObject({
      is: 'failed',
      why: 'ai-over'
    })
  }
)

it('knows an AI that fell and a turn that failed', () => {
  const after = (state: string, outcome?: string) =>
    fateOfQuestion(chat({ submissions: [sent()], items: [turn(state, outcome)] }), 'send-1')
  expect(after('interrupted', 'failure')).toMatchObject({ is: 'failed' })
  expect(after('interrupted')).toEqual({ is: 'failed', why: 'ai-stopped' })
  // The person pressed Stop: nothing failed.
  expect(after('interrupted', 'cancellation')).toEqual({ is: 'answered' })
})

it('follows a question that "Send all" sent, even joined with others', () => {
  const refused = sent({ dispatchState: 'rejected', keptAsQueuedMessageId: 'card-1' } as never)
  const joined = sent({ clientMessageId: 'all', queuedMessageId: 'queue-batch:all' })
  const facts = chat({ submissions: [refused, joined], items: [turn('completed', 'success')] })
  expect(fateOfQuestion(facts, 'card-1', ['send-1'])).toEqual({ is: 'answered' })
  expect(fateOfQuestion(chat({ submissions: [refused] }), 'card-1', ['send-1'])).toEqual({
    is: 'waiting'
  })
  // A joined send of before says nothing of this question.
  expect(fateOfQuestion(facts, 'card-1', ['send-1', 'all'])).toEqual({ is: 'waiting' })
})

it('counts a card that the app holds as not sent', () => {
  expect(fateOfQuestion(chat({ queuedMessages: [card()] }), 'send-1')).toMatchObject({
    is: 'failed',
    card: 'send-1'
  })
  expect(fateOfQuestion(chat({ queuedMessages: [card({ state: 'waiting' })] }), 'send-1')).toEqual({
    is: 'waiting'
  })
})

it('is not sure of a send that a restart left in doubt', () => {
  const doubt = sent({ dispatchState: 'unknown', recovered: true })
  expect(fateOfQuestion(chat({ submissions: [doubt] }), 'send-1')).toEqual({ is: 'doubt' })
})

it('knows an AI that fell before it said it had the question', () => {
  const lost = sent({ dispatchState: 'unknown', recovered: true })
  const exit = row('exit', {
    kind: 'status',
    text: 'Claude stopped while this response was in progress.',
    tone: 'error',
    failure: agentSessionFailureFact('providerExited')
  } as Item['body'])
  const facts = chat({ submissions: [lost], items: [exit] })
  expect(fateOfQuestion(facts, 'send-1')).toMatchObject({ is: 'failed', why: 'ai-stopped' })
  expect(lastProblem(facts)).toBe('ai-stopped')
  // The mark on the send comes first, and the notice a moment later.
  const marked = { ...lost, reason: 'provider_exited_before_acknowledgement' }
  expect(fateOfQuestion(chat({ submissions: [marked] }), 'send-1')).toMatchObject({
    why: 'ai-stopped'
  })
  // A fall of before says nothing of this question.
  const later = chat({ submissions: [{ ...lost, submittedAt: 2000 }], items: [exit] })
  expect(fateOfQuestion(later, 'send-1')).toEqual({ is: 'doubt' })
})

it("does not take the program's own error for an answer", () => {
  const words = "API Error: Request rejected (429) · You've hit your usage limit"
  const items = [turn('running'), prose(words)]
  expect(fateOfQuestion(chat({ submissions: [sent()], items }), 'send-1')).toEqual({
    is: 'waiting'
  })
  const said = row('error', { kind: 'status', text: 'No way', tone: 'error' } as Item['body'])
  expect(isOnlyAnError([said], ' No way ')).toBe(true)
  expect(isOnlyAnError([said], 'Way')).toBe(false)
})

it('says why the last question has no answer, and nothing when it has one', () => {
  expect(lastProblem(chat({ items: [turn('completed', 'success')] }))).toBeNull()
  expect(lastProblem(chat({ items: [turn('interrupted')] }))).toBe('ai-stopped')
  expect(lastProblem(chat({}))).toBeNull()
})
