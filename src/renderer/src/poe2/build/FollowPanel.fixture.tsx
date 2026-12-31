// What the followed file of a build says: the question, with a swap or many, and another build beside.
import type { FollowNews, MissingSwap } from '../../../../shared/poe2/followed-build'
// oxlint-disable-next-line no-restricted-imports -- the same window, for another proof page.
import { scene } from '../chat/ChatPanel.fixture'
import { pause } from '../playing/pretend-app.fixture-data'
import type { Poe2Language } from '../preferences/preferences-store'
import {
  APPROVED,
  APPROVED_BOT,
  APPROVED_MAIN,
  tellApproved
} from '../screens/approved-screens.fixture-data'
import { useFollowed } from './followed-build'
import { keptBuild } from './kept-build.test-support'
import { tellKept } from './kept-builds'

const SWAPS: readonly MissingSwap[] = [
  ['Dusk Branch', 'Hollow Song'],
  ['Rapid Casting I', 'Rapid Casting II'],
  ['Bramble Loop', 'Tempest Band'],
  ['Worn Sandals', 'Phantom Tread'],
  ['Old Charm', 'Ember Sigil'],
  ['Plain Sash', 'Warden Girdle']
].map(([out, enters], at) => ({ id: `swap-${at}`, out: [out!], in: [enters!] }))

type Story = {
  language?: Poe2Language
  side?: 'chat' | 'tabs'
  /** What only the build here has; without it, the other build already came beside. */
  missing?: number
}

function shown({ language = 'pt', side = 'tabs', missing }: Story): ReturnType<typeof scene> {
  const isPt = language === 'pt'
  const news: FollowNews | null =
    missing === undefined
      ? null
      : {
          id: 'news',
          missing: SWAPS.slice(0, missing),
          ask: 'swaps',
          isBack: false,
          isOther: true
        }
  return scene({
    language,
    side,
    tab: 'build',
    character: APPROVED,
    main: APPROVED_MAIN,
    own: APPROVED_BOT,
    talk: isPt
      ? [
          ['person', 'Qual gema eu pego agora?'],
          ['ai', 'Contagion. Ela espalha o dano do Essence Drain.']
        ]
      : [
          ['person', 'Which gem do I take now?'],
          ['ai', 'Contagion. It spreads the damage of Essence Drain.']
        ],
    after: async () => {
      tellApproved()
      tellKept([
        keptBuild(APPROVED.source.importedAt, {
          current: true,
          characters: ['one'],
          isPlanner: false,
          name: 'Voidbound Lich',
          level: 42
        }),
        keptBuild('old', {
          isPlanner: false,
          label: isPt ? 'Lich do começo' : 'Early Lich',
          level: 24
        })
      ])
      useFollowed.setState({
        state: {
          on: true,
          file: isPt ? 'Minha Lich.xml' : 'My Lich.xml',
          readAt: '2026-01-05T12:00:00.000Z',
          trouble: null,
          news,
          notFollowed: null,
          differs: news !== null
        },
        updated: news ? null : { at: 1, plan: false, isBack: false, before: 'old' }
      })
      await pause()
      await pause()
    }
  })
}

export const question = shown({ missing: 1 })
export const questionEnglish = shown({ missing: 1, language: 'en' })
export const questionMany = shown({ missing: 6 })
export const questionManyEnglish = shown({ missing: 6, language: 'en' })
export const questionInChat = shown({ missing: 6, side: 'chat' })
export const beside = shown({})
export const besideEnglish = shown({ language: 'en' })
export const besideInChat = shown({ side: 'chat' })
