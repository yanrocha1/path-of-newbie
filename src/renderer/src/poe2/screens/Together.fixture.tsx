import type { AccessScene } from '../chat/access.fixture-data'
import { offerReceipt } from '../../../../shared/poe2/build-tools'
import { linkReceipt } from '../../../../shared/poe2/trade-tools/link-receipt'
import type { CopiedItemState } from '../../../../shared/poe2/copied-item'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
// oxlint-disable-next-line no-restricted-imports -- the same window, for another proof page.
import { scene } from '../chat/ChatPanel.fixture'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { ICE, pretendPaths, SHIELD } from '../paths/made-up-paths.fixture-data'
import { ONE_LEVEL, tellLevel } from '../playing/level-news.fixture-data'
import { CARD } from '../playing/pretend-app.fixture-data'
import {
  PRETEND_BUILD,
  PRETEND_CHECK_UP,
  pretendStats
} from '../playing/pretend-build.fixture-data'
import type { Poe2Language } from '../preferences/preferences-store'
import { NO_SESSION_HELP } from '../../../../shared/poe2/session-help'
import { useSettingsPlace, type SettingsPageId } from '../settings/settings-place'
import type { TabId } from '../shell/tabs'

// Every part of 0.5 on at once: a path in use, the game open, a level just gained, the vendors and the
// filter with something to say, a copied item, a queue and the shield. Everything here is invented.

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

const SAID = {
  pt: ['Quero congelar com o raio. Dá?', 'Dá, e o dano sobe. O preço é um pouco de vida.'],
  en: ['Can I freeze with the sparks?', 'Yes, and the damage goes up. It costs a little life.']
} as const satisfies Record<Poe2Language, readonly [string, string]>
const OWN = {
  pt: { notes: ['Lembre que eu não uso arma de duas mãos.'], asks: ['Explique em uma frase.'] },
  en: { notes: ['Remember that I never use two-handed weapons.'], asks: ['One sentence, please.'] }
}
const NEXT = {
  pt: 'E a resistência a dano de frio, está boa?',
  en: 'And is my cold resistance fine?'
}
const BUY = {
  pt: ['Tenho 1 divine. Acha um anel melhor?', 'Este tem a vida que falta no seu.'],
  en: ['I have 1 divine. Find me a better ring?', 'This one has the life yours lacks.']
} as const satisfies Record<Poe2Language, readonly [string, string]>
const PAGE = 'https://pathofexile2.com/trade/search/poe2/Pretend%20League/'
const RING = linkReceipt({
  opens: 'item',
  link: `${PAGE}first`,
  title: 'Pretend Loop, Sapphire Ring',
  amount: 18,
  currency: 'exalted',
  spare: `${PAGE}like`
})
const COPIED: CopiedItemState = { on: true, broken: false, card: CARD }

const engine = {
  selectPhase: async (asked: Parameters<typeof pretendStats>[0]) => ({
    status: 'calculated' as const,
    phaseKey: 'pretend',
    fromCache: false,
    stats: pretendStats(asked)
  }),
  checkUp: async () => ({
    status: 'calculated' as const,
    phaseKey: 'pretend',
    values: PRETEND_CHECK_UP
  }),
  getTreeData: async () =>
    (await import('../../../../../resources/poe2-trees/0_4.json'))
      .default as unknown as Poe2CompactTree
}

type All = {
  language?: Poe2Language
  tab?: TabId
  chatting?: boolean
  isAnswering?: boolean
  isBuying?: boolean
  access?: AccessScene
  page?: SettingsPageId
}

function all(told: All): ReturnType<typeof scene> {
  const { language = 'pt', tab = 'playing', chatting = false, isAnswering, isBuying, page } = told
  const [asked, answer] = SAID[language]
  return scene({
    language,
    character: PRETEND_BUILD,
    talk: [
      ['person', asked],
      ['tool', offerReceipt(ICE)],
      ['ai', answer],
      ...(isBuying
        ? ([
            ['person', BUY[language][0]],
            ['shop', RING],
            ['ai', BUY[language][1]]
          ] as const)
        : [])
    ],
    own: OWN[language],
    access: { mode: 'accept-edits', told: true, ...told.access },
    ...(isAnswering ? { isAnswering, queue: [NEXT[language]], others: { witch: 'working' } } : {}),
    main: {
      poe2Path: pretendPaths({ language, build: PRETEND_BUILD, kept: [ICE, SHIELD], inUse: ICE }),
      poe2Engine: engine,
      poe2CopiedItem: { get: async () => COPIED },
      poe2SessionHelp: {
        get: async () => ({
          filter: {
            ...NO_SESSION_HELP.filter,
            on: true,
            base: 'Pretend.filter',
            bases: [{ id: 'Pretend.filter', name: 'Pretend' }],
            made: { level: 22, slots: ['Weapon 1', 'Ring 1'], knowsBuild: true },
            todo: 'reload'
          },
          vendors: { on: true, reminder: { level: 22, slots: ['Weapon 1', 'Body Armour'] } }
        })
      }
    },
    tab,
    side: chatting ? 'chat' : 'tabs',
    after: async (frame) => {
      tellLevel(ONE_LEVEL, 22, [])
      useCopiedItem.setState({ state: COPIED, seen: null })
      await wait(900)
      // What is to buy is at the end, where the conversation opens.
      if (!isBuying) {
        frame.ownerDocument.querySelector('.path-offer')?.scrollIntoView({ block: 'start' })
      }
      if (page) {
        useSettingsPlace.setState({ open: true, page, menu: false })
        await wait(500)
      }
    }
  })
}

export const playing = all({})
export const playingEnglish = all({ language: 'en' })
export const build = all({ tab: 'build' })
export const tree = all({ tab: 'tree' })
export const talk = all({ chatting: true })
export const talkEnglish = all({ chatting: true, language: 'en' })
export const buying = all({ chatting: true, isBuying: true })
export const answering = all({ chatting: true, isAnswering: true })
export const asking = all({ chatting: true, access: { asks: 'run' } })
export const settings = all({ page: 'filter' })
export const settingsFolders = all({ page: 'folders' })
export const settingsNotebook = all({ page: 'notebook' })
