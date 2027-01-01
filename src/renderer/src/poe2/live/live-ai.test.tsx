// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LIVE_OFF, NO_PIECES, type LiveState } from '../../../../shared/poe2/live'
import { LiveSetting } from '../settings/LiveSetting'
import { LiveAiNotice } from './LiveAiNotice'
import { LiveQuestion } from './LiveQuestion'
import { useLive } from './live-store'
import { useOwnPieces } from './own-pieces-store'

const on = (ai: LiveState['ai']): LiveState => ({ ...LIVE_OFF, on: true, ai })
const setAi = vi.fn(async (ai: boolean) => on(ai ? 'on' : 'off'))
const setOn = vi.fn(async () => LIVE_OFF)
const forgetPieces = vi.fn(async () => ({ worn: [], canUndo: true }))
const undoWear = vi.fn(async () => ({ worn: [], canUndo: false }))
vi.mock('./LiveConsent', () => ({ useLiveConsent: () => () => {} }))
vi.mock('./PieceCheck', () => ({ usePieceCheck: () => () => {} }))

beforeEach(() => {
  vi.clearAllMocks()
  useOwnPieces.setState({ pieces: NO_PIECES })
  Object.assign(window, { api: { poe2Live: { setAi, setOn, forgetPieces, undoWear } } })
})
afterEach(cleanup)

it('asks who turned it on before the app said so, once', async () => {
  useLive.setState({ state: on('unasked') })
  render(<LiveAiNotice />)
  expect(screen.getByRole('region').textContent).toContain('para a IA que você escolheu')
  fireEvent.click(screen.getByRole('button', { name: 'Não' }))
  await waitFor(() => expect(screen.queryByRole('region')).toBeNull())
  expect(setAi).toHaveBeenCalledExactlyOnceWith(false)
})

it('asks nobody else', () => {
  render(<LiveAiNotice />)
  for (const state of [LIVE_OFF, on('on'), on('off')]) {
    useLive.setState({ state })
    expect(screen.queryByRole('region')).toBeNull()
  }
})

it('stops only the sending in the settings', async () => {
  useLive.setState({ state: on('on') })
  render(<LiveSetting />)
  const known = screen.getByRole('switch', { name: 'Contar à IA como estou no jogo' })
  expect(known.getAttribute('aria-checked')).toBe('true')
  fireEvent.click(known)
  await waitFor(() => expect(known.getAttribute('aria-checked')).toBe('false'))
  expect(setAi).toHaveBeenCalledExactlyOnceWith(false)
  expect(setOn).not.toHaveBeenCalled()
  useLive.setState({ state: LIVE_OFF })
  await waitFor(() =>
    expect(screen.queryByRole('switch', { name: 'Contar à IA como estou no jogo' })).toBeNull()
  )
})

it('says when it is turned off that the kept pieces stay, and forgets them if asked', async () => {
  const belt = { slot: 'Belt', name: 'Cinto', base: null, kind: 'belt', rarity: 'rare' } as const
  useOwnPieces.setState({ pieces: { ...NO_PIECES, worn: [belt], canUndo: true, everyone: 3 } })
  useLive.setState({ state: on('on') })
  render(<LiveSetting />)
  expect(screen.getByRole('status').textContent).toContain('As peças de cada personagem ficam')
  fireEvent.click(screen.getByRole('switch', { name: 'Acompanhar o jogo' }))
  await waitFor(() =>
    expect(screen.getByRole('status').textContent).toContain('voltam quando você ligar')
  )
  expect(forgetPieces).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Esquecer as de todos' }))
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('esqueceu também'))
  expect(forgetPieces).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }))
  await waitFor(() =>
    expect(screen.getByRole('status').textContent).toContain('voltam quando você ligar')
  )
  expect(undoWear).toHaveBeenCalledOnce()
})

it('says nothing of pieces to who kept none', async () => {
  useLive.setState({ state: on('on') })
  render(<LiveSetting />)
  expect(screen.getByRole('status').textContent).not.toContain('peças')
  fireEvent.click(screen.getByRole('switch', { name: 'Acompanhar o jogo' }))
  await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
})

it('asks whether the person changed character, with who was there as the no', async () => {
  const answer = vi.fn(async () => on('on'))
  Object.assign(window.api.poe2Live, { answer })
  const options = [
    { id: 'a', className: 'witch', level: 30, points: 40 },
    { id: 'b', className: 'monk', level: 12, points: 14 },
    { id: 'c', className: null, level: null, points: 1 }
  ] as const
  useLive.setState({ state: { ...on('on'), question: { id: 'q', isSwitch: true, options } } })
  render(<LiveQuestion />)
  expect(screen.getByRole('heading').textContent).toBe('Você trocou de personagem?')
  expect(screen.getAllByRole('button').map((one) => one.textContent)).toEqual([
    'Não, é o mesmo',
    'Sim: Monk · Nível 12 · 14 pontos',
    'Sim, é outro'
  ])
  fireEvent.click(screen.getByRole('button', { name: 'Não, é o mesmo' }))
  await waitFor(() => expect(screen.queryByRole('heading')).toBeNull())
  expect(answer).toHaveBeenCalledExactlyOnceWith({ question: 'q', option: 'a' })
})

it('names in the question also a character of whom nothing is known yet', () => {
  const options = [
    { id: 'a', className: 'witch', level: 42, points: null },
    { id: 'b', className: null, level: null, points: null }
  ] as const
  useLive.setState({ state: { ...on('on'), question: { id: 'q', isSwitch: false, options } } })
  render(<LiveQuestion />)
  expect(screen.getAllByRole('button').map(({ textContent }) => textContent)).not.toContain('')
})

it('shows as on what begins once the person is told, and lets them refuse it before that', async () => {
  useLive.setState({ state: { ...on('unasked'), untold: true } })
  render(<LiveSetting />)
  const known = screen.getByRole('switch', { name: 'Contar à IA como estou no jogo' })
  expect(known.getAttribute('aria-checked')).toBe('true')
  fireEvent.click(known)
  await waitFor(() => expect(known.getAttribute('aria-checked')).toBe('false'))
  expect(setAi).toHaveBeenCalledExactlyOnceWith(false)
})
