// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { LIVE_OFF, type LiveState } from '../../../../shared/poe2/live'
import { textsIn } from '../i18n/texts'
import { useLive } from '../live/live-store'
import { updatePreferences } from '../preferences/preferences-store'
import { NoCharacterScreen } from './NoCharacterScreen'

const consent = vi.hoisted(() => vi.fn())
vi.mock('../live/LiveConsent', () => ({ useLiveConsent: () => consent }))
vi.mock('../build/FoundBuilds', () => ({ FoundBuilds: () => null, useFoundBuilds: () => [] }))

const { t } = textsIn('pt')
const on: LiveState = { ...LIVE_OFF, on: true }
const chooseFolder = vi.fn(async () => on)
const importFile = vi.fn(async () => ({ ok: false, cancelled: true }))
const onSetup = vi.fn()
const showWith = (state: LiveState): void => {
  useLive.setState({ state })
  render(<NoCharacterScreen onSetup={onSetup} />)
}

beforeEach(() => {
  cleanup()
  vi.clearAllMocks()
  Object.assign(window, { api: { poe2Live: { chooseFolder }, poe2Build: { importFile } } })
  updatePreferences({ language: 'pt' })
})

it('asks for the link of the guide first, and leaves the file among the other ways', async () => {
  showWith(LIVE_OFF)
  const [main, ...others] = document.querySelectorAll<HTMLElement>('.primary')
  expect(main?.textContent).toBe(t('pasteGuide'))
  expect(others).toHaveLength(0)
  act(() => main?.click())
  expect(onSetup).toHaveBeenCalledExactlyOnceWith('character')
  expect(importFile).not.toHaveBeenCalled()
  await act(async () =>
    screen.getByRole('button', { name: new RegExp(t('bringHaveFile')) }).click()
  )
  expect(importFile).toHaveBeenCalledOnce()
})

it('offers to follow the game, and then says how it is going', () => {
  showWith(LIVE_OFF)
  act(() => screen.getByRole('button', { name: new RegExp(t('liveTitle')) }).click())
  expect(consent).toHaveBeenCalled()
  act(() => useLive.setState({ state: on }))
  expect(screen.getByText(t('liveWaiting'))).toBeTruthy()
  expect(screen.queryByRole('button', { name: new RegExp(t('liveTitle')) })).toBeNull()
})

it('says that the game was not found, with the way to point to it', async () => {
  showWith({ ...on, trouble: 'no-game' })
  expect(screen.getByText(t('liveNoGame'))).toBeTruthy()
  await act(async () =>
    screen.getByRole('button', { name: new RegExp(t('liveChooseFolder')) }).click()
  )
  expect(chooseFolder).toHaveBeenCalledTimes(1)
  expect(screen.getByText(t('liveWaiting'))).toBeTruthy()
})
