// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import type { Poe2Build } from '../../../../shared/poe2/build'
import { LIVE_OFF, type LiveState } from '../../../../shared/poe2/live'
import { useBuild } from '../build/current-build'
import { keptBuild } from '../build/kept-build.test-support'
import { tellKept } from '../build/kept-builds'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { textsIn } from '../i18n/texts'
import { updatePreferences } from '../preferences/preferences-store'
import { LiveAiNotice } from './LiveAiNotice'
import { LiveStopped } from './LiveStopped'
import { useLive } from './live-store'
import { notFollowingWords } from './live-words'
import { PlayBesideNotice } from './PlayBeside'
import { turnCopyOn, useBeside } from './play-beside'

const pt = textsIn('pt')
const { t } = pt
const buildOf = (className: string): Poe2Build =>
  ({
    character: { className, ascendancy: 'None' },
    sets: { activeTreeIndex: 1, trees: [] }
  }) as unknown as Poe2Build
const option = { id: 'new', className: 'mercenary', level: 2, points: 1 } as const
const FOUND: LiveState = {
  ...LIVE_OFF,
  on: true,
  ai: 'on',
  character: { level: 2, taken: [1], source: 'game-log', at: null },
  className: 'mercenary',
  characters: [option]
}
const OLD: LiveState = {
  ...FOUND,
  className: 'witch',
  character: { level: 90, taken: [1], source: 'game-log', at: null },
  characters: [{ id: 'old', className: 'witch', level: 90, points: 100 }, option]
}
const COPIED = { on: true, broken: false, card: null }
const NEW: LiveState = { ...FOUND, ai: 'unasked', untold: true }
const setAi = vi.fn(async (_ai: boolean): Promise<LiveState> => FOUND)
const setCopied = vi.fn(async (on: boolean) => ({ ...COPIED, on }))
const press = (name: string): Promise<void> =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name }))
    await new Promise((resolve) => setTimeout(resolve, 5))
  })

beforeEach(() => {
  cleanup()
  vi.clearAllMocks()
  Object.assign(window, {
    api: {
      poe2Live: { setAi },
      poe2CopiedItem: { setOn: setCopied, get: async () => COPIED }
    }
  })
  useLive.setState({ state: NEW, seenTrouble: null })
  useCopiedItem.setState({ state: { ...COPIED, untold: true } })
  useBeside.setState({ turnedOn: false })
  useBuild.setState({ build: buildOf('Mercenary') })
  updatePreferences({ language: 'pt', character: 'build' })
})

it('tells once what is on, whom it found, and only then lets the AI know', async () => {
  render(
    <>
      <LiveAiNotice />
      <PlayBesideNotice />
    </>
  )
  expect(screen.getByText(new RegExp(t('besideBoth').slice(0, 40)))).toBeTruthy()
  expect(screen.getByRole('status').textContent).toBe('Achei você: Mercenary · Nível 2.')
  expect(screen.queryByText(t('liveAiAsk'))).toBeNull()
  expect(setAi).not.toHaveBeenCalled()
  await press(t('changedOk'))
  expect(setAi).toHaveBeenCalledExactlyOnceWith(true)
  expect(setCopied).toHaveBeenCalledExactlyOnceWith(true)
  expect(screen.queryByRole('button')).toBeNull()
})

it('speaks only of the one that came on by itself, and not to who had chosen', async () => {
  useLive.setState({ state: FOUND })
  render(<PlayBesideNotice />)
  expect(screen.getByText(new RegExp(t('besideCopy').slice(0, 40)))).toBeTruthy()
  await press(t('changedOk'))
  expect(setAi).not.toHaveBeenCalled()
  expect(setCopied).toHaveBeenCalledExactlyOnceWith(true)
  act(() => useLive.setState({ state: LIVE_OFF }))
  expect(screen.queryByRole('button')).toBeNull()
})

it('asks for the folder in one place only', () => {
  useLive.setState({ state: { ...LIVE_OFF, on: true, untold: true, trouble: 'no-game' } })
  render(
    <>
      <LiveStopped />
      <PlayBesideNotice />
    </>
  )
  expect(screen.getAllByRole('button', { name: t('liveChooseFolder') })).toHaveLength(1)
  expect(screen.queryByText(t('liveStopped'))).toBeNull()
  // Told already, it was never followed: nothing stopped.
  act(() => useLive.setState({ state: { ...LIVE_OFF, on: true, trouble: 'no-game' } }))
  expect(screen.getByText(t('liveNotFound'))).toBeTruthy()
})

it('turned on again from Playing, says what it does now', async () => {
  useLive.setState({ state: FOUND })
  useCopiedItem.setState({ state: { ...COPIED, on: false } })
  render(<PlayBesideNotice />)
  expect(screen.queryByRole('button')).toBeNull()
  await act(async () => {
    turnCopyOn()
    await new Promise((resolve) => setTimeout(resolve, 5))
  })
  expect(screen.getByText(t('bringNextCopy'))).toBeTruthy()
  expect(screen.queryByText(new RegExp(t('besideOff').slice(0, 20)))).toBeNull()
})

it('does not take the last character played for the new one of the build', () => {
  // The log has an old witch, and nothing yet of the mercenary being played now.
  expect(notFollowingWords(pt, { ...OLD, isSupposed: true }, buildOf('Mercenary'))).toBe(
    t('liveNotSeenOther')
  )
  // Then the game shows the new one, and the build in the app is still the old one's.
  useBuild.setState({ build: buildOf('Witch') })
  tellKept([keptBuild('old', { className: 'Witch', ascendancy: 'None' })])
  render(<PlayBesideNotice />)
  expect(screen.getByRole('status').textContent).toBe('Achei você: Mercenary · Nível 2.')
  expect(screen.getByText(t('besideOtherBuild'))).toBeTruthy()
  expect(screen.getByRole('button', { name: t('besideBring') })).toBeTruthy()
  // With one kept for the mercenary there is nothing to bring.
  act(() => tellKept([keptBuild('own', { className: 'Mercenary', ascendancy: 'None' })]))
  expect(screen.queryByRole('button', { name: t('besideBring') })).toBeNull()
})

it('says that the value is looked for outside this PC, also to who had chosen the rest', async () => {
  const setSite = vi.fn(async (asksSite: boolean) => ({ ...COPIED, asksSite }))
  Object.assign(window.api.poe2CopiedItem, { setAsksSite: setSite })
  const site = { asksSite: true, siteUntold: true }
  useCopiedItem.setState({ state: { ...COPIED, ...site, untold: true } })
  render(<PlayBesideNotice />)
  expect(document.body.textContent).toContain(t('besideSite'))
  act(() => {
    useLive.setState({ state: FOUND })
    useCopiedItem.setState({ state: { ...COPIED, ...site } })
  })
  expect(document.body.textContent).toContain(`${t('besideSiteOnly')} ${t('besideSettings')}.`)
  await press(t('changedOk'))
  expect(setSite).toHaveBeenCalledExactlyOnceWith(true)
  expect(screen.queryByRole('button')).toBeNull()
  // Off, nothing is looked for: there is nothing to say.
  act(() => useCopiedItem.setState({ state: { ...COPIED, on: false, ...site } }))
  expect(screen.queryByRole('button')).toBeNull()
})
