// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { LastOwnNumbers } from '../../../../shared/poe2/live'
import { readPlaying } from '../../../../shared/poe2/windows/playing'
import { ENGLISH_WORDS } from '../../../../shared/poe2/game-language'
import { textsIn } from '../i18n/texts'
import { pretendStats } from '../playing/pretend-build.fixture-data'
import { numbersPart } from '../playing/shown-panel'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { PlayingNumbers } from '../playing/PlayingNumbers'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { DialogProvider } from '../shell/dialog'
import { shownGame } from '../../../../shared/poe2/leveling/match-game'
import { OwnBonuses } from './MatchGame'
import { useOwnPieces } from './own-pieces-store'

const stats = pretendStats({ spec: 1, itemSet: 1, skillSet: 1 })
const resistance = (value: number, overCap = 0) => ({ value, overCap, max: 75 })
const KNOWN: LastOwnNumbers = {
  status: 'calculated',
  stats: {
    ...stats,
    resistances: {
      ...stats.resistances,
      fire: resistance(75, 4),
      cold: resistance(60),
      lightning: resistance(61)
    }
  },
  ownPieces: 9,
  unread: [],
  withoutAscendancy: false,
  progress: 'end',
  rewardsUnknown: true,
  bonusesAssumed: true,
  emptySockets: 3
}
let numbers: LastOwnNumbers = KNOWN
vi.mock('./own-numbers-store', () => ({
  useOwnMeasuring: () => ({ numbers, isMeasuring: false })
}))

const { t } = textsIn('pt')
const matchGame = vi.fn()
const tookRest = vi.fn()
beforeEach(() => {
  numbers = KNOWN
  matchGame.mockReset()
  tookRest.mockReset()
  Object.assign(window, { api: { poe2Leveling: { matchGame, tookRest } } })
  usePoe2Preferences.setState({ language: 'pt' })
  useOwnPieces.setState(({ pieces }) => ({ pieces: { ...pieces, character: 'ana' } }))
})
afterEach(cleanup)

const show = (): void =>
  void render(
    <DialogProvider>
      <OwnBonuses />
    </DialogProvider>
  )
const press = (name: string): Promise<void> =>
  act(async () => screen.getByText(name).closest('button')!.click())

it('says in sight that the bonuses are in the numbers, and that sockets have no jewel', () => {
  show()
  expect(screen.getByText(t('liveWithBonuses'))).toBeTruthy()
  expect(screen.getByText('3 encaixes sem joia no app')).toBeTruthy()
  const own = { numbers: KNOWN, isMeasuring: false }
  const part = numbersPart(textsIn('pt'), ENGLISH_WORDS, own, { stats: {} } as never, null, null)
  expect(part).toMatchObject({ bonusesNote: t('liveWithBonuses'), canMatch: true })
  // And in the second window.
  expect(readPlaying(part)).toMatchObject({
    bonusesNote: t('liveWithBonuses'),
    canMatch: true,
    socketsNote: '3 encaixes sem joia no app'
  })
})

const field = (label: Parameters<typeof t>[0]): HTMLInputElement =>
  screen.getByLabelText(t(label)) as HTMLInputElement
const write = (label: Parameters<typeof t>[0], value: string): void =>
  void fireEvent.change(field(label), { target: { value } })
const opened = async (): Promise<void> => {
  show()
  await press(t('matchGame'))
}
const alerts = (): string =>
  screen
    .queryAllByRole('alert', { hidden: true })
    .map(({ textContent }) => textContent)
    .join(' ')
const isOff = (): boolean => screen.getByText(t('matchKeep')).closest('button')!.disabled
const SHOWN = { ...shownGame(KNOWN.stats) }
const SAME = { is: 'matched', unfit: [], capped: [], now: SHOWN } as const

it('sends at once all that the game shows, with what the app showed beside it', async () => {
  matchGame.mockResolvedValue(SAME)
  await opened()
  // Without the cap, as the game writes it.
  expect([field('fire').value, field('cold').value]).toEqual(['79', '60'])
  write('cold', '65%')
  await press(t('matchKeep'))
  const said = { ...SHOWN, cold: 65 }
  expect(matchGame.mock.calls).toEqual([[{ said, from: SHOWN, picks: [] }, 'ana', 1]])
  expect(screen.queryByLabelText(t('cold'))).toBeNull()
})

it('begins at the first number, ready to be written over', async () => {
  await opened()
  const first = field('strength')
  expect(document.activeElement).toBe(first)
  expect([first.selectionStart, first.selectionEnd]).toEqual([0, first.value.length])
})

it('says which number is of something else, and which was typed with its cap', async () => {
  matchGame.mockResolvedValue({ ...SAME, unfit: ['energyShield'], capped: ['fire'] })
  await opened()
  await press(t('matchKeep'))
  expect(alerts()).toContain(t('matchUnfit', { what: t('shieldShort') }))
  expect(alerts()).toContain('No jogo, use o número entre parênteses: Fogo')
})

it('goes along with new numbers where they wrote nothing, and asks to check again', async () => {
  matchGame.mockResolvedValueOnce({ is: 'moved', now: { ...SHOWN, cold: 70, mana: 900 } })
  matchGame.mockResolvedValue(SAME)
  await opened()
  write('mana', '950')
  await press(t('matchKeep'))
  expect([field('cold').value, field('mana').value]).toEqual(['70', '950'])
  expect(alerts()).toContain(t('matchMoved'))
  await press(t('matchKeep'))
  const from = { ...SHOWN, cold: 70, mana: 900 }
  expect(matchGame.mock.lastCall![0]).toEqual({ said: { ...from, mana: 950 }, from, picks: [] })
})

it('says at once why a number does not serve, and takes the one in parentheses', async () => {
  matchGame.mockResolvedValue(SAME)
  await opened()
  write('cold', '65,5')
  expect([isOff(), alerts()]).toEqual([true, t('matchWholeOnly')])
  write('cold', '75% (90%)')
  write('mana', '1.234')
  expect([isOff(), alerts()]).toEqual([false, ''])
  await press(t('matchKeep'))
  expect(matchGame.mock.lastCall![0].said).toMatchObject({ cold: 90, mana: 1234 })
})

it('leaves out an empty one and says so, and waits for at least one', async () => {
  matchGame.mockResolvedValue(SAME)
  await opened()
  write('cold', '')
  expect(screen.getByText(t('matchEmpty'))).toBeTruthy()
  await press(t('matchKeep'))
  expect(matchGame.mock.lastCall![0].said).toMatchObject({ cold: null, fire: 79 })
  cleanup()
  await opened()
  for (const box of screen.getAllByRole('textbox', { hidden: true })) {
    fireEvent.change(box, { target: { value: ' ' } })
  }
  expect([isOff(), screen.queryByText(t('matchWriteOne')) !== null]).toEqual([true, true])
})

it('lets them say which bonuses are theirs before anything is kept', async () => {
  const question = {
    why: 'which',
    options: [
      { key: 'a', bonuses: { 'a4-tat-fogo': 'fire', 'a4-tat-frio': 'cold' } },
      { key: 'b', bonuses: { 'fim-res': true } }
    ]
  } as const
  const marked = {
    why: 'marked',
    options: [
      { key: 'c', bonuses: { 'a1-spirit': false, 'a4-tat-raio': false } },
      { key: 'd', bonuses: null }
    ]
  } as const
  matchGame.mockResolvedValueOnce({ is: 'ask', question })
  matchGame.mockResolvedValueOnce({ is: 'ask', question: marked })
  matchGame.mockResolvedValue(SAME)
  await opened()
  await press(t('matchKeep'))
  expect(screen.queryByText(t('matchKeep'))).toBeNull()
  expect(alerts()).toBe(t('matchWhich'))
  expect(
    screen.getByText(
      'Escolhi +5% de resistência a dano de fogo, +5% de resistência a dano de frio (ato 4)'
    )
  ).toBeTruthy()
  await press('Peguei +5% de resistência a dano de fogo, frio e elétrico (depois da campanha)')
  expect(alerts()).toBe(t('matchMarked'))
  expect(
    screen.getByText(
      'Não peguei +30 de Spirit (ato 1); Não escolhi +5% de resistência a dano elétrico (ato 4)'
    )
  ).toBeTruthy()
  await press(t('matchLeave'))
  expect(matchGame.mock.calls.map(([{ picks }]) => picks)).toEqual([[], ['b'], ['b', 'd']])
  expect(screen.queryByLabelText(t('cold'))).toBeNull()
})

it.each([
  ['off', { on: false, broken: false }],
  ['not heard by Windows', { on: true, broken: true }]
])('says how to turn the copy on where it says to copy each jewel: %s', (_what, copied) => {
  const act = vi.fn()
  const view = { numbers: [], socketsNote: 'Encaixes', calculating: false } as const
  const panel = (more: object): React.JSX.Element => (
    <PlayingNumbers view={{ ...view, ...more } as never} texts={textsIn('pt')} act={act} />
  )
  const gesture = (): boolean => screen.queryByText(t('liveJewelGesture')) !== null
  useCopiedItem.setState({ state: { on: true, broken: false, card: null } })
  show()
  expect([gesture(), screen.queryByText(t('liveJewelGestureOff'))]).toEqual([true, null])
  cleanup()
  useCopiedItem.setState({ state: { ...copied, card: null } })
  show()
  expect(gesture()).toBe(false)
  expect(screen.getByText(t('liveJewelGestureOff')).closest('button')).toBeTruthy()
  cleanup()
  render(panel({ copied: 'none' }))
  expect(gesture()).toBe(true)
  cleanup()
  render(panel(copied.on ? { copied: 'none', jewels: { off: true } } : { copied: 'off' }))
  expect(gesture()).toBe(false)
  screen.getByText(t('liveJewelGestureOff')).closest('button')!.click()
  expect(act).toHaveBeenCalledWith({ name: 'playing-open', place: 'copied-setting' })
})

it('asks before it says that they lack a bonus of everybody', async () => {
  const question = {
    why: 'missed',
    options: [
      { key: 'a', bonuses: { 'a3-fogo': false } },
      { key: 'b', bonuses: null }
    ]
  } as const
  matchGame.mockResolvedValueOnce({ is: 'ask', question })
  matchGame.mockResolvedValue(SAME)
  await opened()
  await press(t('matchKeep'))
  expect(alerts()).toBe(t('matchMissed'))
  expect(screen.getByText('Não peguei +10% de resistência a dano de fogo (ato 3)')).toBeTruthy()
  await press('Não me falta nenhum')
  expect(matchGame.mock.calls.at(-1)![0].picks).toEqual(['b'])
})

it('takes another attribute only with the three, and says so at once', async () => {
  await opened()
  const write = (name: 'strength' | 'dexterity', value: string): void =>
    void fireEvent.change(screen.getByLabelText(t(name)), { target: { value } })
  write('dexterity', '')
  expect([isOff(), alerts()]).toEqual([false, ''])
  write('strength', '999')
  expect([isOff(), alerts()]).toEqual([true, t('matchAllThree')])
  write('dexterity', '90')
  expect([isOff(), alerts()]).toEqual([false, ''])
})

it('lets them say once that they have all that comes after the campaign', async () => {
  show()
  expect(screen.queryByText(t('matchTookRest'))).toBeNull()
  cleanup()
  const { bonusesAssumed: _, ...rest } = KNOWN
  numbers = { ...rest, restUnknown: true }
  show()
  expect(screen.getByText(t('liveMayBeHigher'))).toBeTruthy()
  tookRest.mockResolvedValueOnce(false)
  await press(t('matchTookRest'))
  expect(alerts()).toBe(t('attributesFailed'))
  tookRest.mockResolvedValueOnce(true)
  await press(t('matchTookRest'))
  expect(tookRest.mock.calls).toEqual([['ana'], ['ana']])
  expect(alerts()).toBe('')
})

it('lets them say it in the box too, which is what opens from the playing tab', async () => {
  const { bonusesAssumed: _, ...rest } = KNOWN
  numbers = { ...rest, restUnknown: true }
  show()
  await press(t('matchGame'))
  tookRest.mockResolvedValueOnce(true)
  const box = document.querySelector('.match-game')!
  const button = [...box.querySelectorAll('button')].find(
    ({ textContent }) => textContent === t('matchTookRest')
  )!
  // It is no sending of the numbers in sight.
  expect(button.type).toBe('button')
  await act(async () => button.click())
  expect([tookRest.mock.calls, matchGame.mock.calls]).toEqual([[['ana']], []])
  expect(document.querySelector('.match-game')).toBeNull()
})

it('has no mark once they are the same, and still lets them be told again', () => {
  const { bonusesAssumed: _, rewardsUnknown: __, emptySockets: ___, ...same } = KNOWN
  numbers = same
  show()
  expect(screen.queryByText(t('liveWithBonuses'))).toBeNull()
  expect(screen.getByText(t('matchGame'))).toBeTruthy()
})
