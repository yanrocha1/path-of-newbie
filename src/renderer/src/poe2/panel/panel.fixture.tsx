// The window over the game, in each tab and in each moment of the first one.
import type { GlanceView } from '../../../../shared/poe2/windows/glance'
import { NEWS_SIZE } from '../../../../shared/poe2/windows/over-place'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { CARD, Full, pause } from '../playing/pretend-app.fixture-data'
import { useWindows } from '../windows/windows-store'
import { Poe2Shell } from '../shell/Poe2Shell'
import { noWindows } from '../windows/pretend-windows.fixture-data'
import { PanelKeyNews } from './PanelKeyNews'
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

/** A jewel whose socket only the person can say: the app opens on that choice. */
const JEWEL: Moment = {
  ...COPIED,
  items: {
    ...ITEMS,
    last: {
      ...ITEMS.last!,
      card: {
        ...ITEMS.last!.card,
        head: {
          name: 'Rune Shard',
          base: 'Emerald',
          kind: 'jewel',
          rarity: 'rare',
          unusable: false
        }
      }
    }
  },
  copied: {
    ...COPIED.copied!,
    head: { name: 'Rune Shard', base: 'Emerald', kind: 'jewel', rarity: 'rare', unusable: false }
  },
  snapshot: (told) => {
    const { playing, ...rest } = COPIED.snapshot!(told)
    return {
      ...rest,
      playing: playing && {
        ...playing,
        jewels: { sockets: [1, 2], mine: [], choosing: 'Rune Shard' }
      }
    }
  }
}
export const jewel = shown(JEWEL)
export const jewelEnglish = inEnglish(JEWEL)

/** At the beginning of the maps nobody said that the campaign is over. */
const ASKS: Moment = { ...STEP, report: (told) => ({ ...told, asksCampaign: true }) }
export const asksCampaign = shown(ASKS)
export const asksCampaignEnglish = inEnglish(ASKS)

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
const MAPS: Moment = { snapshot: (told) => ({ ...told, playing: null }) }
export const mapsWithoutBuild = shown(MAPS)
export const mapsWithoutBuildEnglish = inEnglish(MAPS)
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

const news = (language: 'pt' | 'en'): ReturnType<typeof defineFixture> =>
  defineFixture({
    render: () => (
      <Full>
        <div style={{ width: NEWS_SIZE.width, height: NEWS_SIZE.height, margin: '150px auto' }}>
          <PanelKeyNews {...({ language, shortcut: 'F8' } as GlanceView)} />
        </div>
      </Full>
    )
  })
export const keyNews = news('pt')
export const keyNewsEnglish = news('en')

const taken = (language: 'pt' | 'en'): ReturnType<typeof defineFixture> =>
  defineFixture({
    interact: async () => {
      await showMoment({ language })
      useWindows.setState({ state: { ...noWindows, panelKeyTaken: true } })
      await pause()
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })
export const keyTaken = taken('pt')
export const keyTakenEnglish = taken('en')
