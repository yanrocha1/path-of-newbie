// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { DEFAULT_PANEL } from '../../../../../shared/poe2/windows/panel'
import { DEFAULT_MINI, DEFAULT_OVER } from '../../../../../shared/poe2/windows/windows-state'
import { pt } from '../../i18n/pt'
import { useWindows } from '../../windows/windows-store'

vi.mock('../../chat/kept-chats', () => ({ useKeptChats: () => [] }))
const drafts = vi.hoisted(() => ({ some: false }))
vi.mock('../../chat/unsent-drafts', () => ({ hasDrafts: () => drafts.some }))
vi.mock('../../chat/delete-chat', () => ({ deleteChats: vi.fn() }))
vi.mock('../forget-me', () => ({ forgetMe: vi.fn(async () => true) }))
vi.mock('../app-size', () => ({ resetSettings: vi.fn() }))
vi.stubGlobal('api', { app: { getFloatingTerminalCwd: async () => 'C:/data' } })
const { DataPage } = await import('./DataPage')

afterEach(cleanup)

const eraseButtons = (): HTMLButtonElement[] =>
  within(document.body).getAllByRole('button', { name: pt.setErase })

it('lets unsent words be forgotten, even with nothing else written', () => {
  const state = {
    mini: DEFAULT_MINI,
    over: DEFAULT_OVER,
    miniShown: false,
    secondOpen: false,
    overHidden: false,
    panel: DEFAULT_PANEL,
    panelShown: false,
    panelKeyOf: null,
    shortcutTaken: false
  }
  useWindows.setState({ state: { ...state, unsent: false, unsentFrom: null } })
  const { rerender } = render(<DataPage />)
  expect(screen.getByText(pt.forgetMe)).toBeTruthy()
  expect(eraseButtons()[0].disabled).toBe(true)
  useWindows.setState({ state: { ...state, unsent: true, unsentFrom: null } })
  rerender(<DataPage />)
  expect(eraseButtons()[0].disabled).toBe(false)
  useWindows.setState({ state: { ...state, unsent: false, unsentFrom: null } })
  rerender(<DataPage />)
  expect(eraseButtons()[0].disabled).toBe(true)
  drafts.some = true
  rerender(<DataPage />)
  expect(eraseButtons()[0].disabled).toBe(false)
})
