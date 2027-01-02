// Where the numbers of an invented monk are made those of the game.
import type { OwnNumbers } from '../../../../shared/poe2/live'
import type { MatchAnswer } from '../../../../shared/poe2/leveling/match-game'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { showGearOf, showWeaponSet } from '../build/gear-view'
import { textsIn } from '../i18n/texts'
import { Full, pause, type Story } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { Fed, QUIET } from '../playing/pretend-window.fixture-data'
import { Poe2Shell } from '../shell/Poe2Shell'
import { OWN_NUMBERS, showMonk, SIX_PIECES } from './own-and-goal.fixture-data'

const UNCONFIRMED: OwnNumbers = {
  ...OWN_NUMBERS,
  rewardsUnknown: true,
  bonusesAssumed: true,
  emptySockets: 3
}

type Shown = {
  readonly numbers?: OwnNumbers
  readonly view?: 'second' | 'mini'
  /** The words of the buttons pressed, one after the other. */
  readonly press?: readonly ('matchGame' | 'matchKeep')[]
  readonly answer?: MatchAnswer
}

const match = (story: Story, shown: Shown = {}): ReturnType<typeof defineFixture> => {
  const { numbers = UNCONFIRMED, view, press = [], answer = false } = shown
  const show = (): void => {
    showMonk(story, { ...SIX_PIECES, character: 'invented' })
    pretendAlso({
      poe2Live: { numbers: async () => numbers },
      poe2Leveling: { matchGame: async () => answer }
    })
    showGearOf('own')
    showWeaponSet(1)
  }
  return defineFixture({
    setup: show,
    interact: async () => {
      // The shell looks for the saved files first, and the numbers wait a moment before they are asked.
      await pause()
      show()
      await pause()
      await pause()
      const { t } = textsIn(story.language ?? 'pt')
      for (const label of press) {
        const found = [...document.querySelectorAll<HTMLElement>('.poe2 button')]
        found.findLast(({ textContent }) => textContent?.trim() === t(label))!.click()
        await pause()
      }
    },
    render: () => <Full>{view ? <Fed view={view} chat={QUIET} card={null} /> : <Poe2Shell />}</Full>
  })
}

const playing = { tab: 'playing' } as const
export const unconfirmed = match(playing)
export const unconfirmedEnglish = match({ ...playing, language: 'en' })
export const inBuild = match({ tab: 'build' })
export const confirmed = match({ tab: 'build' }, { numbers: OWN_NUMBERS })
export const second = match({}, { view: 'second' })
export const mini = match({}, { view: 'mini' })
export const open = match(playing, { press: ['matchGame'] })
export const openEnglish = match({ ...playing, language: 'en' }, { press: ['matchGame'] })
export const unfit = match(playing, {
  press: ['matchGame', 'matchKeep'],
  answer: { unfit: ['energyShield'] }
})
