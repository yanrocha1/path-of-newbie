// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { LastOwnNumbers } from '../../../../shared/poe2/live'
import { readPlaying } from '../../../../shared/poe2/windows/playing'
import { ENGLISH_WORDS } from '../../../../shared/poe2/game-language'
import { textsIn } from '../i18n/texts'
import { pretendStats } from '../playing/pretend-build.fixture-data'
import { numbersPart } from '../playing/shown-panel'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { DialogProvider } from '../shell/dialog'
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
beforeEach(() => {
  numbers = KNOWN
  matchGame.mockReset()
  Object.assign(window, { api: { poe2Leveling: { matchGame } } })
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

it('sends at once all that the game shows, with what was already there', async () => {
  matchGame.mockResolvedValue({ unfit: [] })
  show()
  await press(t('matchGame'))
  const cold = screen.getByLabelText(t('cold')) as HTMLInputElement
  // Without the cap, as the game writes it.
  expect((screen.getByLabelText(t('fire')) as HTMLInputElement).value).toBe('79')
  expect(cold.value).toBe('60')
  fireEvent.change(cold, { target: { value: '65%' } })
  await press(t('matchKeep'))
  const [said, character, weaponSet] = matchGame.mock.calls[0]!
  expect([character, weaponSet]).toEqual(['ana', 1])
  expect(said).toMatchObject({ fire: 79, cold: 65, lightning: 61 })
  expect(screen.queryByLabelText(t('cold'))).toBeNull()
})

it('says which number is of something else', async () => {
  matchGame.mockResolvedValue({ unfit: ['energyShield'] })
  show()
  await press(t('matchGame'))
  await press(t('matchKeep'))
  expect(screen.getByRole('alert', { hidden: true }).textContent).toBe(
    t('matchUnfit', { what: t('shield') })
  )
})

it('has no mark once they are the same, and still lets them be told again', () => {
  const { bonusesAssumed: _, rewardsUnknown: __, emptySockets: ___, ...same } = KNOWN
  numbers = same
  show()
  expect(screen.queryByText(t('liveWithBonuses'))).toBeNull()
  expect(screen.getByText(t('matchGame'))).toBeTruthy()
})
