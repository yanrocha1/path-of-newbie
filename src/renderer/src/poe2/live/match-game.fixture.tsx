// Where the numbers of an invented monk are made those of the game.
import type { OwnNumbers } from '../../../../shared/poe2/live'
import { shownGame, type MatchAnswer } from '../../../../shared/poe2/leveling/match-game'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { showGearOf, showWeaponSet } from '../build/gear-view'
import { textsIn, type TextKey } from '../i18n/texts'
import { Full, pause, type Story } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { Fed, QUIET } from '../playing/pretend-window.fixture-data'
import { Poe2Shell } from '../shell/Poe2Shell'
import { OWN_NUMBERS, showMonk, SIX_PIECES } from './own-and-goal.fixture-data'

const UNCONFIRMED: Extract<OwnNumbers, { status: 'calculated' }> = {
  ...OWN_NUMBERS,
  rewardsUnknown: true,
  bonusesAssumed: true,
  emptySockets: 3
}

type Shown = {
  readonly numbers?: OwnNumbers
  readonly view?: 'second'
  /** The words of the buttons pressed, one after the other. */
  readonly press?: readonly ('matchGame' | 'matchKeep')[]
  /** Written over the numbers, by their names. */
  readonly write?: Readonly<Partial<Record<TextKey, string>>>
  readonly answer?: MatchAnswer
}

const match = (story: Story, shown: Shown = {}): ReturnType<typeof defineFixture> => {
  const { numbers = UNCONFIRMED, view, press = [], write = {}, answer = false } = shown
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
        for (const [name, value] of Object.entries(write)) {
          const label = [...document.querySelectorAll<HTMLLabelElement>('.match-game label')].find(
            ({ textContent }) => textContent === t(name as TextKey)
          )
          const input = label?.control as HTMLInputElement | null
          if (input) {
            // As the keyboard does it: React hears only of what the page itself writes.
            Reflect.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
              input,
              value
            )
            input.dispatchEvent(new Event('input', { bubbles: true }))
          }
        }
        await pause()
      }
    },
    render: () => <Full>{view ? <Fed view={view} chat={QUIET} card={null} /> : <Poe2Shell />}</Full>
  })
}

const NOW = shownGame(UNCONFIRMED.stats)
const playing = { tab: 'playing' } as const
export const unconfirmed = match(playing)
export const unconfirmedEnglish = match({ ...playing, language: 'en' })
export const inBuild = match({ tab: 'build' })
export const confirmed = match({ tab: 'build' }, { numbers: OWN_NUMBERS })
export const second = match({}, { view: 'second' })
export const open = match(playing, { press: ['matchGame'] })
export const openEnglish = match({ ...playing, language: 'en' }, { press: ['matchGame'] })
export const unfit = match(playing, {
  press: ['matchGame', 'matchKeep'],
  answer: { is: 'matched', unfit: ['energyShield'], capped: [], now: NOW }
})
const asked: Shown = {
  press: ['matchGame', 'matchKeep'],
  answer: {
    is: 'ask',
    question: {
      why: 'which',
      options: [
        {
          key: 'a',
          bonuses: { 'a4-tat-fogo': 'fire', 'a4-tat-frio': 'cold', 'a4-tat-raio': 'lightning' }
        },
        { key: 'b', bonuses: { 'fim-res': true } }
      ]
    }
  }
}
export const which = match(playing, asked)
export const whichEnglish = match({ ...playing, language: 'en' }, asked)
const missing: Shown = {
  press: ['matchGame', 'matchKeep'],
  answer: {
    is: 'ask',
    question: {
      why: 'missed',
      options: [
        { key: 'a', bonuses: { 'a3-fogo': false } },
        { key: 'b', bonuses: null }
      ]
    }
  }
}
export const missed = match(playing, missing)
export const missedEnglish = match({ ...playing, language: 'en' }, missing)
const ONLY_REST: OwnNumbers = { ...OWN_NUMBERS, rewardsUnknown: true, restUnknown: true }
export const rest = match({ tab: 'build' }, { numbers: ONLY_REST })
export const restEnglish = match({ tab: 'build', language: 'en' }, { numbers: ONLY_REST })
export const restOpen = match(playing, { numbers: ONLY_REST, press: ['matchGame'] })
export const allThree = match(playing, {
  press: ['matchGame'],
  write: { strength: '999', dexterity: '' }
})
export const marked = match(playing, {
  press: ['matchGame', 'matchKeep'],
  answer: {
    is: 'ask',
    question: {
      why: 'marked',
      options: [
        { key: 'a', bonuses: { 'a4-tat-frio': 'cold' } },
        { key: 'b', bonuses: null }
      ]
    }
  }
})
export const capped = match(playing, {
  press: ['matchGame', 'matchKeep'],
  answer: { is: 'matched', unfit: [], capped: ['fire'], now: NOW }
})
export const moved = match(playing, {
  press: ['matchGame', 'matchKeep'],
  answer: { is: 'moved', now: NOW }
})
export const refused = match(playing, { press: ['matchGame'], write: { cold: '65,5', mana: '' } })
