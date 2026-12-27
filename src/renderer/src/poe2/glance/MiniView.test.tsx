// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { GlanceSnapshot, GlanceView } from '../../../../shared/poe2/windows/glance'
import { copiedCard } from '../copied-item/copied-item.fixture'
import { pt } from '../i18n/pt'
import { MiniView } from './MiniView'
import { SecondView } from './SecondView'

const ask = vi.fn(async () => {})
const act = vi.fn(async () => {})

const CHAT = {
  status: 'idle',
  id: 'chat-one',
  title: null,
  question: 'E?',
  answer: 'Troque o anel.',
  problem: null
} as const
const view = (
  chat: Partial<GlanceSnapshot['chat']>,
  more: Partial<GlanceView> = {}
): GlanceView => ({
  snapshot: {
    language: 'pt',
    agent: { name: 'Path of Newbie', face: 'newbie' },
    playing: null,
    chat: { ...CHAT, ...chat },
    nextStep: null,
    build: null
  },
  language: 'pt',
  opacity: 90,
  clicksPass: false,
  alwaysPass: false,
  shortcut: 'F8',
  shortcutTaken: false,
  copied: null,
  lastCopied: null,
  secondChat: true,
  question: { id: 'question-1', text: 'E agora?', state: null, elsewhere: null },
  ...more
})
const field = (): HTMLTextAreaElement | null => screen.queryByRole('textbox')

beforeEach(() => {
  ask.mockClear()
  act.mockClear()
  vi.stubGlobal('poe2Glance', { ask, act })
})
afterEach(cleanup)

it('asks with the number of the question and the conversation it shows', () => {
  render(<SecondView {...view({})} />)
  fireEvent.keyDown(field()!, { key: 'Enter' })
  expect(ask).toHaveBeenCalledExactlyOnceWith({
    id: 'question-1',
    text: 'E agora?',
    chat: 'chat-one'
  })
})

it.each(['sending', 'unsure'] as const)('opened again while it is %s, does not ask', (state) => {
  render(
    <SecondView
      {...view({}, { question: { id: 'question-1', text: 'E agora?', state, elsewhere: null } })}
    />
  )
  fireEvent.keyDown(field()!, { key: 'Enter' })
  expect(field()!.readOnly).toBe(true)
  expect(ask).not.toHaveBeenCalled()
})

it('empties the field once the question arrived', () => {
  const { rerender } = render(<SecondView {...view({})} />)
  rerender(
    <SecondView
      {...view({}, { question: { id: 'question-2', text: '', state: null, elsewhere: null } })}
    />
  )
  expect(field()!.value).toBe('')
})

it.each([
  ['none', pt.winNoChat],
  ['ended', pt.winEnded]
] as const)('has no field where nothing can be asked: %s', (status, words) => {
  render(<SecondView {...view({ status })} />)
  expect(field()).toBeNull()
  expect(screen.getByText(words, { exact: false })).toBeTruthy()
})

it('says the shortcut is taken, and offers no way to lose the mouse', () => {
  render(<MiniView {...view({}, { shortcutTaken: true })} />)
  expect(screen.getByText(pt.winNoKeys.replace('{keys}', 'F8'))).toBeTruthy()
  expect(screen.queryByRole('button', { name: pt.winLetPass })).toBeNull()
})

it.each([
  ['ai-limit', 'A pergunta não foi: o limite do plano da IA acabou.'],
  ['ai-not-opened', 'A pergunta não foi: a IA não abriu.'],
  ['ai-stopped', 'A pergunta não foi: a IA caiu.']
] as const)(
  'says in one line why it did not go, and asks the same one again: %s',
  (state, words) => {
    const question = { id: 'question-1', text: 'E agora?', state, elsewhere: null }
    render(<SecondView {...view({ problem: state, answer: null }, { question })} />)
    expect(screen.getByRole('alert').textContent).toContain(words)
    expect(screen.queryByText(pt.winNoAnswerText)).toBeNull()
    expect(field()!.value).toBe('E agora?')
    fireEvent.click(screen.getByRole('button', { name: pt.winTryAgain }))
    expect(ask).toHaveBeenCalledExactlyOnceWith({
      id: 'question-1',
      text: 'E agora?',
      chat: 'chat-one'
    })
  }
)

it('says it when the last question, asked in the app, has no answer', () => {
  render(<MiniView {...view({ problem: 'ai-limit', answer: null })} />)
  expect(screen.getByText(/ficou sem resposta completa: o limite do plano/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: pt.winTryAgain })).toBeNull()
})

it('answers Enter while the first message is leaving', () => {
  render(<SecondView {...view({ status: 'answering', id: null, answer: null })} />)
  fireEvent.keyDown(field()!, { key: 'Enter' })
  expect(screen.getByRole('alert').textContent).toBe(pt.winAskBusy)
  expect(ask).not.toHaveBeenCalled()
})

const kept = (
  is: 'open' | 'ended' | 'gone' | 'account',
  state: 'failed' | 'unsure' | null = 'failed'
): GlanceView['question'] => ({
  id: 'question-1',
  text: 'E agora?',
  state,
  elsewhere: { is, title: is === 'gone' ? null : 'Meu anel', ai: 'claude' }
})

it('sends a question from another conversation only by the button that says so', () => {
  render(<SecondView {...view({ id: 'chat-two' }, { question: kept('open') })} />)
  expect(screen.getByRole('alert').textContent).toContain('de outra conversa: “Meu anel” (Claude).')
  expect(screen.queryByRole('button', { name: pt.winTryAgain })).toBeNull()
  fireEvent.keyDown(field()!, { key: 'Enter' })
  expect(ask).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('button', { name: pt.winOpenOrigin }))
  expect(act).toHaveBeenCalledExactlyOnceWith({ name: 'open-origin', id: 'question-1' })
  fireEvent.click(screen.getByRole('button', { name: pt.winAskHere }))
  expect(ask).toHaveBeenCalledExactlyOnceWith({
    id: 'question-1',
    text: 'E agora?',
    chat: 'chat-two',
    here: true
  })
})

it.each(['ended', 'gone', 'account'] as const)('only offers to ask here when it is %s', (is) => {
  render(<SecondView {...view({ id: 'chat-two' }, { question: kept(is) })} />)
  expect(screen.queryByRole('button', { name: pt.winOpenOrigin })).toBeNull()
  expect(screen.getByRole('button', { name: pt.winAskHere })).toBeTruthy()
})

it('says of a doubtful question which conversation to look at', () => {
  render(<SecondView {...view({ id: 'chat-two' }, { question: kept('open', 'unsure') })} />)
  expect(screen.getByRole('alert').textContent).toContain('chegou em “Meu anel” (Claude)')
  expect(screen.queryByRole('button', { name: pt.winAskHere })).toBeNull()
  expect(screen.getByRole('button', { name: pt.winOpenOrigin })).toBeTruthy()
  expect(screen.getByRole('button', { name: pt.winAskArrived })).toBeTruthy()
})

it.each(['none', 'ended'] as const)(
  'tells of the kept question where none can be asked: %s',
  (status) => {
    render(<SecondView {...view({ status, id: null }, { question: kept('open', null) })} />)
    expect(screen.getByText(/pergunta guardada de “Meu anel” \(Claude\)/)).toBeTruthy()
    expect(screen.getByRole('button', { name: pt.winOpenOrigin })).toBeTruthy()
  }
)

it('keeps what is typed while the new conversation is being made: only the sending waits', () => {
  const question = { id: 'question-1', text: '', state: null, elsewhere: null }
  const making = view({ status: 'answering', id: 'to-be-born-1', answer: null }, { question })
  const { rerender } = render(<SecondView {...making} />)
  expect(field()!.readOnly).toBe(false)
  fireEvent.change(field()!, { target: { value: 'E o anel?' } })
  expect(act).toHaveBeenCalledExactlyOnceWith({
    name: 'draft',
    id: 'question-1',
    text: 'E o anel?'
  })
  fireEvent.keyDown(field()!, { key: 'Enter' })
  expect(ask).not.toHaveBeenCalled()

  rerender(<SecondView {...view({}, { question: { ...question, text: 'E o anel?' } })} />)
  expect(field()!.value).toBe('E o anel?')
  fireEvent.keyDown(field()!, { key: 'Enter' })
  expect(ask).toHaveBeenCalledExactlyOnceWith({
    id: 'question-1',
    text: 'E o anel?',
    chat: 'chat-one'
  })
})

it('does not offer to send again where only a new conversation can take it', () => {
  const question = {
    id: 'question-1',
    text: 'E agora?',
    state: 'ai-over',
    elsewhere: null
  } as const
  render(<SecondView {...view({}, { question })} />)
  expect(screen.getByRole('alert').textContent).toContain(pt.winWhyOver)
  expect(screen.queryByRole('button', { name: pt.winTryAgain })).toBeNull()
  expect(screen.getByRole<HTMLButtonElement>('button', { name: pt.winSend }).disabled).toBe(true)
  fireEvent.keyDown(field()!, { key: 'Enter' })
  expect(ask).not.toHaveBeenCalled()
  expect(screen.getAllByRole('button', { name: pt.winOpenApp })).toHaveLength(2)
})

it('in another conversation, does not say that this one cannot go on', () => {
  const question = { ...kept('ended'), state: 'ai-over' } as const
  render(<SecondView {...view({ id: 'chat-two' }, { question })} />)
  expect(screen.getByRole('alert').textContent).not.toContain(pt.winWhyOver)
  fireEvent.click(screen.getByRole('button', { name: pt.winAskHere }))
  expect(ask).toHaveBeenCalledOnce()
})

it('says calmly that a question goes on through the other account', () => {
  const question = { ...kept('account'), state: 'sending' } as const
  render(<SecondView {...view({ status: 'answering' }, { question })} />)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByText('Esta pergunta está indo pela outra conta de Claude.')).toBeTruthy()
})

it('without the account it was written with, shows the way to sign in', () => {
  const question = { ...kept('account'), state: 'ai-sign-in' } as const
  render(<SecondView {...view({}, { question })} />)
  expect(screen.getAllByRole('button', { name: pt.winOpenApp })).toHaveLength(2)
})

const copied = copiedCard({ answer: 'better' })
const pressAsk = (): void =>
  void fireEvent.click(screen.getByRole('button', { name: pt.copiedAsk }))

it('has no field: the conversation is in the app', () => {
  const { rerender } = render(<MiniView {...view({})} />)
  expect(screen.getByText('Troque o anel.')).toBeTruthy()
  expect(field()).toBeNull()
  rerender(<MiniView {...view({}, { copied })} />)
  expect(screen.queryByText('Troque o anel.')).toBeNull()
  expect(field()).toBeNull()
  pressAsk()
  expect(act).toHaveBeenCalledExactlyOnceWith({ name: 'item-ask', id: copied.id })
})

it('says from the game which place the copied item is worn in', () => {
  render(<MiniView {...view({}, { copied })} />)
  fireEvent.click(screen.getByRole('button', { name: pt.wear }))
  fireEvent.click(screen.getByRole('button', { name: pt.slotRing2 }))
  expect(act).toHaveBeenCalledExactlyOnceWith({ name: 'item-wear', id: copied.id, slot: 'Ring 2' })
})

it('says from the game that the item just kept is in the other place', () => {
  const at = { is: 'kept', slot: 'Ring 1', instead: [], already: false, character: null } as const
  const { rerender } = render(<MiniView {...view({}, { copied: { ...copied, kept: at } })} />)
  fireEvent.click(screen.getByRole('button', { name: 'Era o Anel 2' }))
  expect(act).toHaveBeenLastCalledWith({ name: 'item-wear', id: copied.id, slot: 'Ring 2' })
  rerender(<MiniView {...view({}, { copied: { ...copied, kept: { ...at, already: true } } })} />)
  fireEvent.click(screen.getByRole('button', { name: 'Também no Anel 2' }))
  expect(act).toHaveBeenCalledTimes(2)
})

it('has nothing to press on the item while the clicks go to the game', () => {
  render(<MiniView {...view({}, { copied, clicksPass: true })} />)
  expect(screen.getByRole('heading').textContent).toBe('Vale usar')
  expect(screen.queryAllByRole('button')).toEqual([])
})

it('says that the build came in, or that the app has a choice to make', () => {
  const shown = view({})
  const withBuild = (build: 'updated' | 'choose') => ({
    ...shown,
    snapshot: { ...shown.snapshot!, build }
  })
  const { rerender } = render(<MiniView {...withBuild('updated')} />)
  expect(screen.getByText(pt.winBuildUpdated)).toBeTruthy()
  rerender(<MiniView {...withBuild('choose')} />)
  fireEvent.click(screen.getByRole('button', { name: pt.winBuildChoose }))
  expect(act).toHaveBeenCalledWith({ name: 'open-app' })
})
