import { offerReceipt } from '../../../../shared/poe2/build-tools'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
// oxlint-disable-next-line no-restricted-imports -- the same window, for another proof page.
import { scene } from '../chat/ChatPanel.fixture'
import { markByHand } from '../playing/live-character'
import {
  PRETEND_BUILD,
  PRETEND_CHECK_UP,
  pretendStats
} from '../playing/pretend-build.fixture-data'
import type { Poe2Language } from '../preferences/preferences-store'
import type { TabId } from '../shell/tabs'
import { BOW, ICE, pretendPaths, SHIELD, type PathStory } from './made-up-paths.fixture-data'

// A person's paths in the whole app. Everything here is invented.

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

type Shown = Partial<PathStory> & {
  language?: Poe2Language
  tab?: TabId
  chatting?: boolean
  offers?: string
  /** What the person presses, one after the other. */
  press?: readonly string[]
}

const SAID = {
  pt: [
    'Quero congelar os inimigos com o raio. Dá?',
    'Dá, e o dano sobe. O preço é um pouco de vida.'
  ],
  en: [
    'Can I freeze enemies with the sparks?',
    'Yes, and the damage goes up. It costs a little life.'
  ]
} as const satisfies Record<Poe2Language, readonly [string, string]>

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

function shown(told: Shown): ReturnType<typeof scene> {
  const { language = 'pt', tab = 'build', chatting = false, offers, press = [] } = told
  const [asked, answer] = SAID[language]
  return scene({
    language,
    character: PRETEND_BUILD,
    talk: [
      ['person', asked],
      ...(offers ? [['tool', offerReceipt(offers)] as const] : []),
      ['ai', answer]
    ],
    main: {
      poe2Path: pretendPaths({ ...told, language, build: PRETEND_BUILD }),
      poe2Engine: engine
    },
    tab,
    side: chatting ? 'chat' : 'tabs',
    after: async (frame) => {
      markByHand(PRETEND_BUILD.source.importedAt, { level: 30, taken: null })
      await wait(300)
      for (const words of press) {
        const found = [...frame.ownerDocument.querySelectorAll<HTMLElement>('button, summary')]
          .filter((one) => one.offsetParent !== null || one.closest('dialog'))
          .find(
            (one) => one.textContent?.trim() === words || one.getAttribute('aria-label') === words
          )
        found?.click()
        await wait(700)
      }
      frame.ownerDocument.querySelector('.path-offer')?.scrollIntoView({ block: 'start' })
    }
  })
}

const BOTH = { kept: [ICE, SHIELD] } as const
const USING = { ...BOTH, inUse: ICE } as const

export const offer = shown({ chatting: true, offers: ICE })
export const offerEnglish = shown({ chatting: true, offers: ICE, language: 'en' })
export const offerWhole = shown({ chatting: true, offers: ICE, press: ['Ver todos os números'] })
export const offerInUse = shown({ ...USING, chatting: true, offers: ICE })
export const offerImmune = shown({
  chatting: true,
  offers: SHIELD,
  isOld: true,
  press: ['Ver todos os números']
})
export const offerGone = shown({ chatting: true, offers: '2d1b8e3a-4f5c-4d7e-8f9a-1b2c3d4e5f60' })
export const offerFull = shown({
  chatting: true,
  offers: ICE,
  isFull: true,
  press: ['Usar este caminho']
})
export const offerApart = shown({ chatting: true, offers: BOW })
export const offerApartKept = shown({
  chatting: true,
  offers: BOW,
  press: ['Guardar em Minhas builds']
})
export const offerApartEnglish = shown({ chatting: true, offers: BOW, language: 'en' })
export const build = shown(USING)
export const buildEnglish = shown({ ...USING, language: 'en' })
export const buildOriginal = shown(BOTH)
export const tree = shown({ ...USING, tab: 'tree' })
export const shop = shown({ ...USING, tab: 'shop' })
export const playing = shown({ ...USING, tab: 'playing' })
export const change = shown({ ...USING, press: ['Caminho em uso: Raio que congela. Trocar'] })
export const compare = shown({ ...USING, press: ['Comparar caminhos'] })
export const compareEnglish = shown({ ...USING, language: 'en', press: ['Compare paths'] })
export const list = shown({ ...USING, tab: 'builds', press: ['Caminhos'] })
export const listEnglish = shown({ ...USING, language: 'en', tab: 'builds', press: ['Paths'] })
export const listOriginal = shown({ tab: 'builds', press: ['Caminhos'] })
export const remove = shown({
  ...USING,
  tab: 'builds',
  press: ['Caminhos', 'Apagar: Raio que congela']
})
