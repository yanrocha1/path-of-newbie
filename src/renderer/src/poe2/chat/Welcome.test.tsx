// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { aiById } from '../ai/ai-registry'
import { askForRoute } from '../atlas/ask-ai'
import { useBring } from '../bring/bring-state'
import { askAboutBuild } from '../bring/bring-store'
import { updatePreferences } from '../preferences/preferences-store'
import type { CompanionChat } from './use-companion-chat'
import { newQuestion, writeNewQuestion } from './new-question'
import { Welcome } from './Welcome'

const account = vi.hoisted(() => ({ blocked: null as string | null }))
vi.mock('./use-account', () => ({
  useAccount: () => ({ ...account, begun: false, installed: true, signedIn: true })
}))
vi.mock('./use-launch-options', () => ({ useLaunchOptions: () => ({ launchOptions: {} }) }))
vi.mock('./AccountConnect', () => ({ AccountConnect: () => null }))
vi.mock('./accounts/AccountPicker', () => ({ AccountPicker: () => null }))
vi.mock('./compose/OptionPickers', () => ({ OptionPickers: () => null }))
vi.mock('./compose/ComposeNote', () => ({ ComposeNote: () => null }))
vi.mock('../access/AccessPicker', () => ({ AccessPicker: () => null }))
vi.mock('../access/ai-access-store', async (original) => ({
  ...(await original<object>()),
  useAiAccessRead: () => null
}))
vi.mock('./FaceChoice', () => ({ FaceChoice: () => null }))
vi.mock('./TwinChats', () => ({ TwinChats: () => null }))
vi.mock('./compose/ComposeField', () => ({
  ComposeField: (props: { value: string; canSend: boolean; onSend: () => void }) => (
    <button type="button" disabled={!props.canSend} onClick={props.onSend}>
      {props.value || 'vazio'}
    </button>
  )
}))
const answerBring = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('../build/current-build', async (original) => ({
  ...(await original<object>()),
  importBuild: answerBring
}))

const start = vi.fn()
const chat = { status: 'idle', opening: null, twins: [], start } as unknown as CompanionChat
const show = (): void => void render(<Welcome ai={aiById('claude')} chat={chat} />)

beforeEach(() => {
  cleanup()
  vi.clearAllMocks()
  account.blocked = null
  updatePreferences({ language: 'pt', character: 'none' })
  useBring.setState({ open: false, asking: null, lines: [] })
  writeNewQuestion('')
})

it('sends once what was pressed for in the talk', () => {
  act(() => askAboutBuild('Me apresente'))
  show()
  expect(start).toHaveBeenCalledExactlyOnceWith({ text: 'Me apresente', prints: [], files: [] }, {})
  expect(useBring.getState().asking).toBeNull()
})

it('keeps it written when it cannot go, or when something is already there', () => {
  account.blocked = 'waitSignIn'
  act(() => askAboutBuild('Me apresente'))
  show()
  expect(start).not.toHaveBeenCalled()
  expect(newQuestion()).toBe('Me apresente')
  cleanup()
  account.blocked = null
  writeNewQuestion('minha pergunta')
  act(() => askAboutBuild('Me apresente'))
  show()
  expect(start).not.toHaveBeenCalled()
  expect(newQuestion()).toBe('minha pergunta\n\nMe apresente')
})

it('sends a request of the Atlas alone, with the draft left as it is', () => {
  writeNewQuestion('minha pergunta')
  act(() => askForRoute('Monta uma rota'))
  show()
  expect(start).toHaveBeenCalledExactlyOnceWith(
    { text: 'Monta uma rota', prints: [], files: [] },
    {}
  )
  expect(newQuestion()).toBe('minha pergunta')
})

it('opens the talk for a build handed over, also without an AI', async () => {
  account.blocked = 'waitConnector'
  writeNewQuestion('quero esta: https://pobb.in/AbCd12')
  show()
  fireEvent.click(screen.getByRole('button', { name: /pobb/ }))
  expect(start).not.toHaveBeenCalled()
  expect(useBring.getState().open).toBe(true)
  await vi.waitFor(() => expect(answerBring).toHaveBeenCalledWith('https://pobb.in/AbCd12'))
  expect(newQuestion()).toBe('')
})
