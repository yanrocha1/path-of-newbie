// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LIVE_OFF, type LiveOption, type LiveState } from '../../../../shared/poe2/live'
import type { Poe2Build } from '../../../../shared/poe2/build'
import { useBuild } from '../build/current-build'
import { keptBuild } from '../build/kept-build.test-support'
import { tellKept } from '../build/kept-builds'
import { textsIn } from '../i18n/texts'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useLive } from './live-store'
import { NO_PIECES } from '../../../../shared/poe2/live'
import { CharacterChanged } from './CharacterChanged'
import { useOwnPieces } from './own-pieces-store'
import { SwitchOffer } from './SwitchOffer'
import { WhichBuild } from './WhichBuild'

const { t } = textsIn('pt')
const ana: LiveOption = { id: 'ana', className: 'lich', level: 92, points: 100 }
const rui: LiveOption = { id: 'rui', className: 'mercenary', level: 3, points: 1 }
const linkCharacter = vi.fn(async (_character: string, _build: string | null) => {})
const useKept = vi.fn(async (_id: string) => ({ ok: false, error: { code: 'not-found' } }))
const hunter = keptBuild('hunter', { className: 'Mercenary', ascendancy: 'Witchhunter' })
const lich = keptBuild('lich', { label: 'Lich da Ana' })

const inPlay = (...characters: LiveOption[]): LiveState => ({
  ...LIVE_OFF,
  on: true,
  character: { level: 1, taken: null, source: 'game-log', at: null },
  className: characters[0]!.className,
  characters
})
const come = (state: LiveState): void => act(() => useLive.setState({ state }))

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  Object.assign(window, { api: { poe2Build: { linkCharacter, useKept } } })
  usePoe2Preferences.setState({ language: 'pt', character: 'build' })
  useBuild.setState({
    build: {
      source: { kind: 'code', importedAt: 'hunter' },
      character: { className: 'Mercenary', ascendancy: 'Witchhunter' }
    } as unknown as Poe2Build,
    reading: false,
    error: null
  })
  tellKept([hunter, lich])
  useLive.setState({ state: inPlay(rui) })
  render(
    <>
      <SwitchOffer />
      <WhichBuild />
    </>
  )
})
afterEach(cleanup)

it('offers the screens of the character that came in, and changes nothing by itself', () => {
  expect(screen.queryByRole('region')).toBeNull()
  come(inPlay(ana, rui))
  expect(screen.getByRole('region').textContent).toContain('Lich da Ana')
  expect(useKept).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: t('switchNo') }))
  expect(screen.queryByRole('region')).toBeNull()
  // Another time is asked again.
  come(inPlay(rui, ana))
  come(inPlay(ana, rui))
  fireEvent.click(screen.getByRole('button', { name: t('switchYes') }))
  expect(useKept).toHaveBeenCalledWith('lich')
})

it('asks with one press when two builds go with the class', async () => {
  act(() => tellKept([hunter, lich, keptBuild('outra')]))
  come(inPlay(ana, rui))
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'outra' })))
  expect(linkCharacter).toHaveBeenLastCalledWith('ana', 'outra')
  await act(async () => fireEvent.click(screen.getByRole('button', { name: t('playedNone') })))
  expect(linkCharacter).toHaveBeenLastCalledWith('ana', null)
})

it('offers to bring the build of who has none, once', () => {
  act(() => tellKept([hunter]))
  come(inPlay(ana, rui))
  expect(screen.getByRole('button', { name: t('playedBring') })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: t('switchNo') }))
  expect(screen.queryByRole('region')).toBeNull()
})

const switched = { id: 'q', from: 'rui', to: 'ana' }
function changed(): string {
  cleanup()
  useOwnPieces.setState(useOwnPieces.getInitialState())
  render(<CharacterChanged />)
  come({ ...inPlay(ana, rui), switched })
  return document.body.textContent ?? ''
}

it('never asks for another build to who has the one of that character', () => {
  expect(changed()).toBe('')
  // Nor once the person went on to it, or said not now.
  act(() =>
    useBuild.setState({
      build: {
        source: { kind: 'code', importedAt: 'lich' },
        character: { className: 'Witch', ascendancy: 'Lich' }
      } as unknown as Poe2Build
    })
  )
  expect(document.body.textContent).toBe('')
  act(() => tellKept([hunter, lich, keptBuild('outra')]))
  expect(changed()).not.toContain(t('besideBring'))
})

it('asks for another build when none of them is of that character', () => {
  act(() => tellKept([hunter]))
  expect(changed()).toContain(t('besideBring'))
})

it('still asks of the pieces kept for the one before, after the offer', () => {
  changed()
  const worn = [
    { slot: 'Helmet', name: 'Old Hood', base: null, kind: 'helmet', rarity: 'rare' }
  ] as const
  act(() =>
    useOwnPieces.setState({
      seenChange: null,
      pieces: { ...NO_PIECES, strayed: { from: 'rui', to: 'ana', worn } }
    })
  )
  expect(document.body.textContent).toContain('Old Hood')
  expect(document.body.textContent).not.toContain(t('besideBring'))
})

/** A switch the offer says nothing of, with the notice of the change beside it. */
function silent(): string {
  cleanup()
  useOwnPieces.setState(useOwnPieces.getInitialState())
  useLive.setState({ state: inPlay({ ...rui, id: 'zoe', className: 'sorceress' }) })
  render(
    <>
      <SwitchOffer />
      <CharacterChanged />
    </>
  )
  come({ ...inPlay(ana, rui), switched })
  return document.body.textContent ?? ''
}

it('tells of the change by itself when the offer has nothing to say of it', () => {
  // Answered in another time, and the game came back from a character of no build.
  localStorage.setItem('poe2.switch.answered', 'ana|hunter')
  expect(silent()).toContain(t('changedText'))
  // Nor is there an offer over the example.
  localStorage.clear()
  usePoe2Preferences.setState({ character: 'example' })
  expect(silent()).toContain(t('changedText'))
  // With the offer there, one notice is enough.
  usePoe2Preferences.setState({ character: 'build' })
  expect(silent()).toContain('Lich da Ana')
  expect(document.body.textContent).not.toContain(t('changedText'))
})
