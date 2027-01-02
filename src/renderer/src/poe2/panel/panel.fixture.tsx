// The window over the game, in each tab and in each moment of the first one.
import { defineFixture } from '../../component-fixtures/component-fixture'
import { CARD, Full } from '../playing/pretend-app.fixture-data'
import { ITEMS, openTab, Scene, showMoment, type Moment } from './panel.fixture-data'

const shown = (moment: Moment): ReturnType<typeof defineFixture> =>
  defineFixture({
    interact: async () => {
      await showMoment(moment)
      await openTab(moment.tab)
    },
    render: () => (
      <Full>
        <Scene {...moment} />
      </Full>
    )
  })
const inEnglish = (moment: Moment): ReturnType<typeof defineFixture> =>
  shown({ ...moment, language: 'en' })

const SPEND: Moment = { at: 'bonus', spends: true }
const STEP: Moment = { at: 'ascendancy' }
const BONUS: Moment = { at: 'bonus' }
const ENDGAME: Moment = {}

export const spend = shown(SPEND)
export const spendEnglish = inEnglish(SPEND)
export const step = shown(STEP)
export const stepEnglish = inEnglish(STEP)
export const bonus = shown(BONUS)
export const bonusEnglish = inEnglish(BONUS)
export const endgame = shown(ENDGAME)
export const endgameEnglish = inEnglish(ENDGAME)

/** A point for each tree: the other one is a line, and it opens its tab. */
const BOTH: Moment = { spends: true }
export const both = shown(BOTH)
export const bothEnglish = inEnglish(BOTH)

export const tree = shown({ ...SPEND, tab: 'tree' })
export const treeEnglish = inEnglish({ ...SPEND, tab: 'tree' })
export const campaign = shown({ ...STEP, tab: 'campaign' })
export const campaignEnglish = inEnglish({ ...STEP, tab: 'campaign' })
export const atlas = shown({ tab: 'atlas' })
export const atlasEnglish = inEnglish({ tab: 'atlas' })
export const items = shown({ ...STEP, tab: 'items' })
export const itemsEnglish = inEnglish({ ...STEP, tab: 'items' })

/** Just copied, and it may go on the character. */
const COPIED: Moment = {
  ...STEP,
  tab: 'items',
  copied: { ...CARD, ...ITEMS.last!.card },
  snapshot: (told) => ({
    ...told,
    playing: told.playing && {
      ...told.playing,
      copied: { id: ITEMS.last!.card.id, worn: null }
    }
  })
}
export const copied = shown(COPIED)
export const copiedEnglish = inEnglish(COPIED)

const REST: Moment = {
  ...STEP,
  report: (told) => ({
    ...told,
    step: null,
    must: null,
    soon: { level: 25, names: ['Breath of Fire', 'Withering Presence'] }
  })
}
export const rest = shown(REST)
export const restEnglish = inEnglish(REST)
export const better = shown({
  report: (told) => ({
    ...told,
    atlas: null,
    better: { name: 'Subir a resistência a gelo', line: 'Faltam 18% para o limite de 75%.' }
  })
})
export const noBuild = shown({
  story: { character: 'example' },
  snapshot: (told) => ({ ...told, playing: null, panel: null })
})
export const nothingCopied = shown({
  ...STEP,
  tab: 'items',
  items: { ...ITEMS, last: null, before: [], rates: null }
})
export const needsYou = shown({
  ...BONUS,
  snapshot: (told) => ({ ...told, chat: { ...told.chat, status: 'needs-you' } })
})
/** As far as the person may pull it, and seen through. */
export const largest = shown({
  ...SPEND,
  tab: 'tree',
  kept: { x: 400, y: 60, width: 640, height: 2000 },
  opacity: 70
})
export const least = shown({ ...SPEND, kept: { x: 20, y: 20, width: 1, height: 1 } })
