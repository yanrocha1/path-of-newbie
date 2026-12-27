// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LIVE_OFF, type LiveState, type LiveTrouble } from '../../../../shared/poe2/live'
import { POE2_TREE_VERSIONS, type Poe2Build } from '../../../../shared/poe2/build'
import { textsIn } from '../i18n/texts'
import { LiveStopped } from './LiveStopped'
import { useLive } from './live-store'
import { notFollowingWords } from './live-words'
import { OwnCount } from './OwnCount'
import { gameForBuild } from './tell-playing'

const pt = textsIn('pt')
const lichOf = (treeVersion: string): Poe2Build =>
  ({
    character: { className: 'Witch', ascendancy: 'Lich' },
    sets: { activeTreeIndex: 1, trees: [{ treeVersion }] }
  }) as unknown as Poe2Build
const LICH = lichOf(POE2_TREE_VERSIONS.at(-1)!)
const option = { id: 'a', className: 'lich', level: 30, points: 3 } as const
const SURE: LiveState = {
  ...LIVE_OFF,
  on: true,
  ai: 'on',
  character: { level: 30, taken: [1, 2, 3], source: 'game-log', at: null },
  className: 'lich',
  characters: [option]
}
const words = (state: Partial<LiveState>, build: Poe2Build | null = LICH) =>
  notFollowingWords(pt, { ...SURE, ...state }, build)
const correct = vi.fn(async (points: number | null) => ({
  ...SURE,
  character: { ...SURE.character!, ...(points !== null && { said: points }) }
}))

beforeEach(() => {
  correct.mockClear()
  Object.assign(window, { api: { poe2Live: { correct } } })
  useLive.setState({ state: SURE, seenTrouble: null })
})
afterEach(cleanup)

it('is quiet while the game is followed, and before the person asks for it', () => {
  expect(words({})).toBeNull()
  expect(notFollowingWords(pt, LIVE_OFF, LICH)).toBeNull()
  expect(notFollowingWords(pt, null, LICH)).toBeNull()
  expect(words({ isReading: true, character: null, characters: [] })).toBeNull()
})

it('has one short sentence for each way of stopping, in both languages', () => {
  const nobody = { character: null, className: null, characters: [] }
  const question = { id: 'q', isSwitch: true, options: [option, option] }
  const ways: readonly Partial<LiveState>[] = [
    { trouble: 'no-game', ...nobody },
    { trouble: 'no-game' },
    { trouble: 'wrong-folder' },
    { trouble: 'unreadable' },
    { trouble: 'silent' },
    { trouble: 'odd-words' },
    { ...nobody },
    { question },
    { question: { ...question, isSwitch: false } },
    { className: 'monk', characters: [{ ...option, className: 'monk' }] },
    { missing: 'beginning' },
    { missing: 'middle' }
  ]
  for (const language of ['pt', 'en'] as const) {
    const all = ways.map((way) => notFollowingWords(textsIn(language), { ...SURE, ...way }, LICH))
    expect(new Set(all).size).toBe(ways.length)
    all.forEach((one) => expect(one!.length).toBeLessThan(90))
  }
})

it('says that the way of a build from an older tree may have changed, and what is missing first', () => {
  expect(words({}, lichOf('0_5'))).toBe(pt.t('liveOldTree'))
  expect(words({ missing: 'middle' }, lichOf('0_5'))).toBe(pt.t('liveCheckGap'))
})

it('says no more of the missing points once the person said how many they are', () => {
  const character = { ...SURE.character!, said: 5 }
  expect(words({ missing: 'middle', character })).toBeNull()
  expect(gameForBuild({ ...SURE, missing: 'middle', character }, LICH)).toEqual(character)
  expect(gameForBuild({ ...SURE, className: 'monk' }, LICH)).toMatchObject({ elsewhere: true })
})

it('shows the notice once for each time it stops', () => {
  const stop = (trouble: LiveTrouble | null) =>
    act(() => useLive.setState({ state: { ...SURE, trouble } }))
  render(<LiveStopped />)
  expect(screen.queryByRole('region')).toBeNull()
  stop('silent')
  expect(screen.getByRole('region').textContent).toContain(pt.t('liveSilent'))
  expect(screen.getByRole('button', { name: pt.t('liveChooseFolder') })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: pt.t('liveStoppedOk') }))
  expect(screen.queryByRole('region')).toBeNull()
  // In a narrow window the notices change places: what was read stays read.
  cleanup()
  render(<LiveStopped />)
  expect(screen.queryByRole('region')).toBeNull()
  stop('odd-words')
  expect(screen.queryByRole('button', { name: pt.t('liveChooseFolder') })).toBeNull()
  stop(null)
  stop('silent')
  expect(screen.getByRole('region')).toBeTruthy()
})

it('lets the person correct the number, and go back to what was read', async () => {
  render(<OwnCount read={3} />)
  fireEvent.click(screen.getByRole('button', { name: 'Corrigir' }))
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '4x1' } })
  await act(async () => void fireEvent.submit(screen.getByRole('textbox')))
  expect(correct).toHaveBeenLastCalledWith(41)
  expect(document.querySelector('.count strong')!.textContent).toBe('41')
  expect(screen.getByText(/eu li 3/)).toBeTruthy()
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Usar o que li' })))
  expect(correct).toHaveBeenLastCalledWith(null)
  expect(document.querySelector('.count strong')!.textContent).toBe('3')
})

it('asks for the number when the first points are only supposed, and shows none until then', async () => {
  useLive.setState({ state: { ...SURE, missing: 'beginning' } })
  render(<OwnCount read={null} />)
  expect(document.querySelector('.count strong')).toBeNull()
  expect(screen.getByRole('status').textContent).toBe(pt.t('liveNoBeginning'))
  fireEvent.click(screen.getByRole('button', { name: pt.t('liveFixTell') }))
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '44' } })
  await act(async () => void fireEvent.submit(screen.getByRole('textbox')))
  expect(document.querySelector('.count strong')!.textContent).toBe('44')
  expect(screen.getByText(/^Corrigido por você\./)).toBeTruthy()
})
