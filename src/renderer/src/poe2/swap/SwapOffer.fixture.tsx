import { NativeChatViewTabContext } from '@/components/native-chat/pane/ownership/native-chat-view-memory'
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import type {
  SwapAnswer,
  SwapCard,
  SwapRefusal,
  SwapSuggestion
} from '../../../../shared/poe2/swap'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { pretendMain } from '../playing/pretend-main.fixture-data'
import { useBuild } from '../build/current-build'
import { showHighlights } from '../highlight/highlight-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { BuildTreeScreen } from '../screens/BuildTreeScreen'
import { BuildScreen } from '../screens/BuildScreen'
import { DialogProvider } from '../shell/dialog'
import {
  ASCENDANCY,
  ASCENDANCY_SWAP,
  BUILD,
  HERALD_STAFF,
  ITEM,
  POINT,
  SUPPORT,
  UNKNOWN
} from './swap-cards.fixture-data'
import { SwapOffer } from './SwapOffer'
import { swapIdOf, swapTarget, useSwaps, type ShownSwap } from './swap-store'
import '../styles/every-look.css'

const CONVERSATION = 'local:pretend'
const TAB = { tabId: 'pretend', worktreeId: 'pretend', conversation: CONVERSATION }

const SUGGESTIONS: Record<SwapSuggestion['kind'], SwapSuggestion> = {
  support: { kind: 'support', skill: 'Contagion', add: 'Magnified Area II' },
  point: { kind: 'point', add: 'Mana Blessing' },
  item: { kind: 'item', slot: 'weapon' }
}

const BUILD_KEY = summariseBuild(BUILD)?.key ?? null

type Shown = { kind: SwapSuggestion['kind']; words: string } & ShownSwap

const answered = (answer: SwapAnswer, kind: SwapSuggestion['kind'], words: string): Shown => ({
  answer,
  problem: null,
  busy: null,
  kind,
  words
})
const ready = (card: SwapCard, words: string): Shown =>
  answered(
    { status: 'ready', card, build: BUILD_KEY },
    card.kind === 'step' ? 'item' : card.kind,
    words
  )

function Answers({ shown }: { shown: readonly Shown[] }): React.JSX.Element {
  const answers = shown.map((one, index) => ({ ...one, answerId: `answer-${index}` }))
  return (
    <NativeChatViewTabContext.Provider value={TAB}>
      <div className="poe2-native" style={{ padding: 20, display: 'grid', gap: 20 }}>
        {answers.map(({ kind, words, answerId }) => (
          <div key={answerId} style={{ minWidth: 0 }}>
            <p style={{ color: 'var(--poe2-text)' }}>{words}</p>
            <SwapOffer
              answerId={answerId}
              words={`${words}\n\`\`\`poe2-swap\n${JSON.stringify(SUGGESTIONS[kind])}\n\`\`\``}
              latest
              stopped={false}
              writtenAt={null}
            />
          </div>
        ))}
      </div>
    </NativeChatViewTabContext.Provider>
  )
}

function swaps(options: {
  width: number
  height?: number
  language: 'pt' | 'en'
  shown: readonly Shown[]
  beside?: () => React.JSX.Element
}) {
  const { shown, beside: Beside } = options
  return defineFixture({
    width: options.width,
    setup: () => {
      usePoe2Preferences.setState({
        language: options.language,
        setupDone: true,
        readyToPlaySeen: true,
        character: 'build'
      })
      useBuild.setState({
        build: BUILD,
        told: summariseBuild(BUILD),
        selection: savedSelection(BUILD),
        loaded: true
      })
      pretendMain({
        poe2Engine: {
          getTreeData: async () =>
            (await import('../../../../../resources/poe2-trees/0_4.json'))
              .default as unknown as Poe2CompactTree
        }
      })
      useSwaps.setState(
        Object.fromEntries(
          shown.map(({ answer, problem, busy }, index) => [
            swapIdOf(CONVERSATION, `answer-${index}`),
            { answer, problem, busy }
          ])
        ),
        true
      )
      const last = shown.at(-1)?.answer
      const target =
        last && 'card' in last
          ? swapTarget(last.card)
          : last?.status === 'refused' && last.node
            ? (`tree:${last.node}` as const)
            : null
      showHighlights(`answer-${shown.length - 1}`, target ? [target] : [])
    },
    interact: () => new Promise((resolve) => setTimeout(resolve, Beside ? 1500 : 200)),
    render: () => (
      // Beside a screen it fills the window, whose size gives that of everything.
      <div
        className="poe2"
        style={Beside ? { position: 'fixed', inset: 0 } : { height: options.height ?? 900 }}
      >
        <DialogProvider>
          {Beside ? (
            <div className="shell talking">
              <aside
                className="scrollbar-sleek"
                style={{ width: 300, flex: 'none', overflow: 'auto' }}
              >
                <Answers shown={shown} />
              </aside>
              <main>
                <div className="panel">
                  <Beside />
                </div>
              </main>
            </div>
          ) : (
            <Answers shown={shown} />
          )}
        </DialogProvider>
      </div>
    )
  })
}

const PT = {
  support: ready(SUPPORT, 'Troque o suporte: a área maior pega mais inimigos.'),
  item: ready(ITEM, 'Esse cajado combina com a sua skill.'),
  point: ready(POINT, 'Este ponto ajuda com a mana.')
}
const EN = {
  support: ready(SUPPORT, 'Swap the support: a bigger area hits more enemies.'),
  item: ready(ITEM, 'This staff fits your skill.'),
  point: ready(POINT, 'This point helps with mana.')
}
const states = (words: string): readonly Shown[] => [
  answered(
    { status: 'accepted', card: SUPPORT, undo: 'ready', build: BUILD_KEY },
    'support',
    words
  ),
  answered(
    { status: 'accepted', card: SUPPORT, undo: 'too-old', build: BUILD_KEY },
    'support',
    words
  ),
  { ...ready(ITEM, words), left: ['+20% to Fire Resistance', 'is it good?'] },
  { ...ready(SUPPORT, words), problem: 'stale' },
  { ...ready(SUPPORT, words), busy: 'saving' },
  ready(UNKNOWN, words),
  answered({ status: 'refused', reason: 'no-item-text' }, 'item', words),
  answered({ status: 'refused', reason: 'timeout' }, 'point', words),
  {
    ...answered({ status: 'refused', reason: 'timeout' }, 'point', words),
    answer: null,
    busy: 'calculating'
  }
]

const refusedPoint = (reason: SwapRefusal, words: string, name?: string, node?: number): Shown =>
  answered({ status: 'refused', reason, name, node }, 'point', words)
const ascendancy = (words: string): readonly Shown[] => [
  ready(ASCENDANCY_SWAP, words),
  ready(ASCENDANCY, words)
]
const refused = (words: string): readonly Shown[] => [
  refusedPoint('other-ascendancy', words, 'Stone Skin', 24807),
  refusedPoint('timeout', words),
  answered({ status: 'refused', reason: 'no-item-text' }, 'item', words),
  refusedPoint('ascendancy-full', words, 'Eternal Life', 28431)
]

const Build = (): React.JSX.Element => <BuildScreen onSetup={() => {}} />

const beside = { beside: BuildTreeScreen }
const [PT_WORDS, EN_WORDS] = [
  'Este ponto combina com a sua build.',
  'This passive fits your build.'
]
/** What the page puts around a fixture, for the window inside to have the size said. */
const FRAME = 32
export const ascendancySmall = swaps({
  ...beside,
  width: 1093 + FRAME,
  height: 614,
  language: 'pt',
  shown: ascendancy(PT_WORDS).slice(1)
})
export const ascendancyWide = swaps({
  ...beside,
  width: 1440 + FRAME,
  language: 'pt',
  shown: ascendancy(PT_WORDS)
})
export const ascendancyWideEnglish = swaps({
  ...beside,
  width: 1440 + FRAME,
  language: 'en',
  shown: ascendancy(EN_WORDS)
})
export const refusedSmall = swaps({
  ...beside,
  width: 1093 + FRAME,
  height: 614,
  language: 'pt',
  shown: refused(PT_WORDS)
})
export const refusedSmallEnglish = swaps({
  ...beside,
  width: 1093 + FRAME,
  height: 614,
  language: 'en',
  shown: refused(EN_WORDS)
})
export const refusedWide = swaps({
  ...beside,
  width: 1440 + FRAME,
  language: 'pt',
  shown: refused(PT_WORDS)
})

export const cards = swaps({ width: 746, height: 1900, language: 'pt', shown: Object.values(PT) })
export const cardsNarrow = swaps({
  width: 390,
  height: 2400,
  language: 'pt',
  shown: Object.values(PT)
})
export const cardsNarrowEnglish = swaps({
  width: 390,
  height: 2400,
  language: 'en',
  shown: Object.values(EN)
})
export const statesNarrow = swaps({
  width: 390,
  height: 3900,
  language: 'pt',
  shown: states('Uma sugestão.')
})
export const statesEnglish = swaps({
  width: 746,
  height: 2500,
  language: 'en',
  shown: states('A suggestion.')
})
export const itemBeside = swaps({
  width: 1440,
  language: 'pt',
  shown: [PT.item],
  beside: Build
})
export const pointBeside = swaps({
  width: 1440,
  language: 'en',
  shown: [EN.point],
  beside: BuildTreeScreen
})
export const pointBesidePortuguese = swaps({
  width: 1440,
  language: 'pt',
  shown: [PT.point],
  beside: BuildTreeScreen
})
export const itemBesideEnglish = swaps({
  width: 1440,
  language: 'en',
  shown: [EN.item],
  beside: Build
})
const CHOSEN: SwapCard = { ...POINT, points: { ...POINT.points!, attribute: 'int' } }
export const pointNarrow = swaps({
  width: 390,
  height: 1720,
  language: 'pt',
  shown: [PT.point, ready(CHOSEN, 'Este ponto ajuda com a mana.')]
})
export const pointNarrowEnglish = swaps({
  width: 390,
  height: 1720,
  language: 'en',
  shown: [EN.point, ready(CHOSEN, 'This point helps with mana.')]
})
export const heraldNarrow = swaps({
  width: 390,
  height: 1000,
  language: 'pt',
  shown: [ready(HERALD_STAFF, 'Este cajado aumenta a explosão e tira do ataque.')]
})
export const heraldNarrowEnglish = swaps({
  width: 390,
  height: 1000,
  language: 'en',
  shown: [ready(HERALD_STAFF, 'This staff raises the explosion and takes from the attack.')]
})
