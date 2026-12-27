import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type {
  AskedQuestion,
  QuestionPlace,
  SentQuestion
} from '../../../shared/poe2/windows/question'
import { elsewhere, NO_ACCOUNT } from '../../../shared/poe2/windows/question'
import { createQuestionDesk, type KeptQuestion } from './question-desk'

const send = vi.fn<(question: SentQuestion) => void>()
const changed = vi.fn()
let kept: KeptQuestion | null = null

const ONE: QuestionPlace = { chat: 'chat-one', ai: 'claude', account: 'account-a' }
const TWO: QuestionPlace = { chat: 'chat-two', ai: 'chatgpt', account: 'own' }
/** What the app shows. */
let shown: QuestionPlace | null = ONE

const openDesk = () =>
  createQuestionDesk({
    send,
    changed,
    keep: (question) => void (kept = question),
    shown: () => shown
  })

const type = (desk: ReturnType<typeof openDesk>, text: string): AskedQuestion => {
  const { id } = desk.current()
  desk.write(id, text)
  return { id, text, chat: 'chat-one' }
}

beforeEach(() => {
  vi.useFakeTimers()
  send.mockReset()
  kept = null
  shown = ONE
})
afterEach(() => void vi.useRealTimers())

it('sends a question once, however many times it is asked', () => {
  const desk = openDesk()
  const question = type(desk, 'Question X')
  desk.ask(question)
  // Enter, F8, F8, Enter: the new window still shows it as on its way.
  expect(desk.current()).toEqual({
    id: question.id,
    text: 'Question X',
    from: ONE,
    state: 'sending'
  })
  desk.ask(question)
  desk.settle(question.id, 'sent')
  desk.ask(question)
  expect(send).toHaveBeenCalledExactlyOnceWith({
    ...question,
    ai: 'claude',
    account: 'account-a'
  })
  expect(desk.current()).toMatchObject({ text: '', state: null })
  expect(desk.current().id).not.toBe(question.id)
  expect(kept).toBeNull()
})

it('keeps the words of a question that did not leave, to be sent again', () => {
  const desk = openDesk()
  const question = type(desk, 'Question X')
  desk.ask(question)
  desk.settle(question.id, 'failed')
  expect(desk.current()).toEqual({
    id: question.id,
    text: 'Question X',
    from: ONE,
    state: 'failed'
  })
  desk.ask(question)
  expect(send).toHaveBeenCalledTimes(2)
})

it('never sends by itself one that may have arrived, and still takes a late answer', () => {
  const desk = openDesk()
  const question = type(desk, 'Question X')
  desk.ask(question)
  vi.advanceTimersByTime(30_000)
  expect(desk.current().state).toBe('unsure')
  desk.ask(question)
  expect(send).toHaveBeenCalledOnce()
  desk.settle(question.id, 'sent')
  expect(desk.current()).toMatchObject({ text: '', state: null })
})

it('asks again only when the person says so, under another number', () => {
  const desk = openDesk()
  const question = type(desk, 'Question X')
  desk.ask(question)
  desk.settle(question.id, 'unsure')
  desk.decide(question.id, true)
  const again = desk.current()
  expect(again).toMatchObject({ text: 'Question X', state: null })
  expect(again.id).not.toBe(question.id)
  desk.ask({ ...question, id: again.id })
  expect(send).toHaveBeenCalledTimes(2)
  desk.settle(again.id, 'unsure')
  desk.decide(again.id, false)
  expect(desk.current().text).toBe('')
})

it('gives back the words after the app was closed, and knows if they were on their way', () => {
  const before = openDesk()
  const question = type(before, 'Half a question')
  const draft = openDesk()
  draft.restore(kept)
  expect(draft.current()).toEqual({
    id: question.id,
    text: 'Half a question',
    from: ONE,
    state: null
  })
  before.ask(question)
  const after = openDesk()
  after.restore(kept)
  expect(after.current().state).toBe('unsure')
  after.ask(question)
  expect(send).toHaveBeenCalledOnce()
})

it('waits for the answer, and gives the words back with the reason when there is none', () => {
  const desk = openDesk()
  const question = type(desk, 'Question X')
  desk.ask(question)
  desk.settle(question.id, 'waiting')
  vi.advanceTimersByTime(60_000)
  expect(desk.current().state).toBe('sending')
  desk.settle(question.id, 'ai-limit')
  expect(desk.current()).toEqual({
    id: question.id,
    text: 'Question X',
    from: ONE,
    state: 'ai-limit'
  })
  expect(kept).toEqual({ id: question.id, text: 'Question X', asked: false, from: ONE })
  desk.ask(question)
  expect(send).toHaveBeenCalledTimes(2)
  desk.settle(question.id, 'waiting')
  vi.advanceTimersByTime(10 * 60_000)
  expect(desk.current().state).toBe('unsure')
})

it('gives the words back when the answer stops half way, but never over new ones', () => {
  const desk = openDesk()
  const question = type(desk, 'Question X')
  desk.ask(question)
  desk.settle(question.id, 'sent')
  desk.settle(question.id, 'ai-stopped')
  expect(desk.current()).toEqual({
    id: question.id,
    text: 'Question X',
    from: ONE,
    state: 'ai-stopped',
    cut: true
  })
  desk.ask(question)
  desk.settle(question.id, 'sent')
  const next = type(desk, 'Question Y')
  desk.settle(question.id, 'ai-stopped')
  expect(desk.current()).toEqual({ id: next.id, text: 'Question Y', from: ONE, state: null })
})

it('forgets the words, and ignores what is said later of them', () => {
  const desk = openDesk()
  const question = type(desk, 'About me')
  desk.ask(question)
  desk.forget()
  expect(kept).toBeNull()
  desk.settle(question.id, 'failed')
  desk.write(question.id, 'About me')
  expect(desk.current().text).toBe('')
})

it.each([
  ['another conversation', TWO],
  ['another account of the same AI', { ...ONE, account: 'account-b' }]
])('never sends to %s what was not written for it, unless the person says so', (_what, now) => {
  const desk = openDesk()
  const question = type(desk, 'Question X')
  desk.ask(question)
  desk.settle(question.id, 'failed')
  shown = now
  const retry = { ...question, chat: now.chat }
  desk.ask(retry)
  expect(send).toHaveBeenCalledOnce()
  expect(desk.current()).toMatchObject({ text: 'Question X', from: ONE, state: 'other-chat' })
  // Changing some words does not make it another question.
  desk.write(question.id, 'Question X again')
  desk.ask({ ...retry, text: 'Question X again' })
  expect(send).toHaveBeenCalledOnce()

  desk.ask({ ...retry, here: true })
  expect(send).toHaveBeenCalledTimes(2)
  expect(desk.current()).toMatchObject({ from: now, state: 'sending' })
})

it('does not send when the app moved on after the window was drawn', () => {
  const desk = openDesk()
  const question = type(desk, 'Question X')
  shown = TWO
  desk.ask({ ...question, here: true })
  shown = null
  desk.ask(question)
  expect(send).not.toHaveBeenCalled()
  expect(desk.current().text).toBe('Question X')
})

it('knows where the question was written after the app was closed, and until it is erased', () => {
  const before = openDesk()
  const { id } = type(before, 'Question X')
  const desk = openDesk()
  desk.restore(kept)
  shown = TWO
  desk.ask({ id, text: 'Question X', chat: TWO.chat })
  expect(send).not.toHaveBeenCalled()
  desk.write(id, '')
  desk.write(id, 'Question Y')
  desk.ask({ id, text: 'Question Y', chat: TWO.chat })
  expect(send).toHaveBeenCalledOnce()
})

it('lets go of a question at once when the page that was sending it starts over', () => {
  const desk = openDesk()
  const question = type(desk, 'Question X')
  desk.ask(question)
  desk.settle(question.id, 'waiting')
  desk.lost()
  expect(desk.current()).toMatchObject({ text: 'Question X', state: 'unsure' })
  // Nothing was on its way: nothing changes.
  desk.decide(question.id, true)
  desk.lost()
  expect(desk.current().state).toBeNull()
})

it('gives to the new conversation what was typed before it existed, and to no other', () => {
  const as = 'to-be-born-1'
  const desk = openDesk()
  shown = { ...ONE, chat: as }
  const question = type(desk, 'Question X')
  // Its own number comes later, whatever the app shows by then.
  desk.born({ as, id: null })
  shown = TWO
  desk.ask({ ...question, chat: TWO.chat })
  expect(send).not.toHaveBeenCalled()
  desk.born({ as: 'to-be-born-2', id: 'chat-three' })
  expect(desk.current().from?.chat).toBe(as)
  desk.born({ as, id: 'chat-one' })
  expect(kept?.from).toEqual(ONE)
  shown = ONE
  desk.ask(question)
  expect(send).toHaveBeenCalledExactlyOnceWith({
    ...question,
    ai: 'claude',
    account: 'account-a'
  })
})

it('does not send again where the conversation cannot go on, even with other words', () => {
  const desk = openDesk()
  const question = type(desk, 'Question X')
  desk.ask(question)
  desk.settle(question.id, 'ai-over')
  desk.ask(question)
  desk.write(question.id, 'Question Y')
  desk.ask({ ...question, text: 'Question Y' })
  expect(send).toHaveBeenCalledOnce()
  expect(desk.current()).toMatchObject({ text: 'Question Y', state: 'ai-over' })

  shown = TWO
  desk.ask({ ...question, text: 'Question Y', chat: TWO.chat, here: true })
  expect(send).toHaveBeenCalledTimes(2)
  desk.settle(question.id, 'ai-over')
  // From scratch it is another question, and what was wrong may be over.
  desk.write(question.id, '')
  desk.write(question.id, 'Question Z')
  expect(desk.current().state).toBeNull()
})

it('sends nothing while nobody is signed in, and waits for the account it was written with', () => {
  const desk = openDesk()
  const question = type(desk, 'Question X')
  shown = { ...ONE, account: NO_ACCOUNT }
  desk.ask({ ...question, here: true })
  expect(send).not.toHaveBeenCalled()
  expect(desk.current()).toMatchObject({ from: ONE, state: 'ai-sign-in' })
  // Another person signed in: it still does not leave by itself.
  shown = { ...ONE, account: 'account-b' }
  desk.ask(question)
  expect(send).not.toHaveBeenCalled()
  shown = ONE
  desk.ask(question)
  expect(send).toHaveBeenCalledOnce()
})

it('stops asking to sign in once somebody did, and still leaves only by the person', () => {
  const desk = openDesk()
  const question = type(desk, 'Question X')
  shown = { ...ONE, account: NO_ACCOUNT }
  desk.ask({ ...question, here: true })
  changed.mockClear()
  desk.signedIn('chatgpt')
  expect(desk.current().state).toBe('ai-sign-in')
  desk.signedIn('claude')
  expect(desk.current()).toMatchObject({ id: question.id, text: 'Question X', from: ONE })
  expect(desk.current().state).toBeNull()
  expect(changed).toHaveBeenCalledOnce()
  expect(send).not.toHaveBeenCalled()
  shown = ONE
  desk.ask(question)
  expect(send).toHaveBeenCalledOnce()
  // Any other trouble is not about the account.
  desk.settle(question.id, 'ai-limit')
  desk.signedIn('claude')
  expect(desk.current().state).toBe('ai-limit')
})

it('is for whoever signs in, when nobody was signed in while it was written', () => {
  shown = { ...ONE, account: NO_ACCOUNT }
  const desk = openDesk()
  const question = type(desk, 'Question X')
  desk.ask(question)
  expect(desk.current().state).toBe('ai-sign-in')
  shown = ONE
  desk.signedIn('claude')
  expect(elsewhere(desk.current(), shown, null)).toBeNull()
  expect(send).not.toHaveBeenCalled()
  desk.ask(question)
  expect(send).toHaveBeenCalledExactlyOnceWith({ ...question, ai: 'claude', account: 'account-a' })
})
