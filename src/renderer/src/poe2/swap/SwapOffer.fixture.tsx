import { NativeChatViewTabContext } from '@/components/native-chat/pane/ownership/native-chat-view-memory'
import type { Poe2Build, Poe2BuildItem } from '../../../../shared/poe2/build'
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import type { SwapAnswer, SwapCard, SwapSuggestion } from '../../../../shared/poe2/swap'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { pretendMain } from '../playing/pretend-main.fixture-data'
import { useBuild } from '../build/current-build'
import { showHighlights } from '../highlight/highlight-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { BuildTreeScreen } from '../screens/BuildTreeScreen'
import { BuildScreen } from '../screens/BuildScreen'
import { DialogProvider } from '../shell/dialog'
import { SwapOffer } from './SwapOffer'
import { swapIdOf, swapTarget, useSwaps, type ShownSwap } from './swap-store'
import '../styles/poe2-theme.css'
import '../styles/poe2-base.css'
import '../styles/poe2-edges.css'
import '../styles/poe2-controls.css'
import '../styles/poe2-shell.css'
import '../styles/poe2-chat.css'
import '../styles/poe2-character.css'
import '../styles/poe2-screens.css'
import '../shell/shell.css'

/** Everything here is invented. */
const CONVERSATION = 'local:pretend'
const TAB = { tabId: 'pretend', worktreeId: 'pretend', conversation: CONVERSATION }

const numbers = { life: 1240, shield: 310, damage: 1830, fire: 62, cold: 41, lightning: 38 }

const SUPPORT: SwapCard = {
  kind: 'support',
  slot: null,
  skill: { name: 'Contagion', gem: 'contagion' },
  out: [{ name: 'Swift Affliction I' }],
  in: [{ name: 'Magnified Area II' }],
  before: { ...numbers, chaos: 0 },
  after: { ...numbers, chaos: 0, damage: 2105 },
  damage: { of: 'main-skill', skill: 'Contagion', from: 'player', countsSwap: true },
  manaCost: 0.29,
  unread: [],
  lacks: {},
  points: null
}

const ITEM: SwapCard = {
  ...SUPPORT,
  kind: 'item',
  slot: 'weapon',
  skill: null,
  out: [
    { name: 'Dusk Branch', base: 'Withered Wand', rarity: 'RARE' },
    { name: 'Twig Focus', base: 'Twig Focus', rarity: 'MAGIC' }
  ],
  in: [
    {
      name: 'Horror Spire',
      base: 'Ashen Staff',
      rarity: 'RARE',
      lines: ['+35 to maximum Life', '+15% to Lightning Resistance', '62% increased Spell Damage']
    }
  ],
  after: { life: 1275, shield: 180, damage: 2440, fire: 50, cold: 41, lightning: 53, chaos: 0 },
  damage: { of: 'total', skill: 'Contagion', from: 'player', countsSwap: true },
  manaCost: null,
  lacks: { int: 14 },
  level: { asks: 65, has: 42 }
}

const POINT: SwapCard = {
  ...SUPPORT,
  kind: 'point',
  skill: null,
  out: [],
  in: [
    ...Array.from({ length: 5 }, () => ({ name: 'Attribute' })),
    { name: 'Energy Shield Recharge' },
    { name: 'Mana Blessing' }
  ],
  after: { ...numbers, chaos: 0, life: 1290 },
  damage: { of: 'main-skill', skill: 'Contagion', from: 'player', countsSwap: true },
  manaCost: null,
  points: { spent: 7, back: 0, attributes: 5, attribute: null, node: 61027 }
}

/** What the engine does not give: said, never a zero. */
const UNKNOWN: SwapCard = {
  ...SUPPORT,
  before: { ...SUPPORT.before, damage: null, shield: null },
  after: { ...SUPPORT.after, damage: null, shield: null },
  damage: { ...SUPPORT.damage, countsSwap: false, skill: 'Essence Drain' },
  manaCost: null,
  unread: ['Swift Affliction I'],
  out: [],
  lacks: { int: null }
}

const SUGGESTIONS: Record<SwapSuggestion['kind'], SwapSuggestion> = {
  support: { kind: 'support', skill: 'Contagion', add: 'Magnified Area II' },
  point: { kind: 'point', add: 'Mana Blessing' },
  item: { kind: 'item', slot: 'weapon' }
}

function item(id: string, piece: SwapCard['in'][number]): Poe2BuildItem {
  return {
    id,
    name: piece.name,
    base: piece.base ?? piece.name,
    rarity: piece.rarity ?? 'NORMAL',
    itemLevel: null,
    levelReq: null,
    quality: null,
    corrupted: false,
    enchantLines: [],
    runeLines: [],
    implicitLines: [],
    explicitLines: ['+35 to maximum Life'],
    lines: ['+35 to maximum Life']
  }
}

const BUILD: Poe2Build = {
  schemaVersion: 1,
  source: { kind: 'file', importedAt: '2026-01-01T00:00:00Z', fileName: 'Pretend.xml' },
  character: {
    className: 'Witch',
    ascendancy: 'Lich',
    level: 42,
    mainSocketGroup: 1,
    targetVersion: '0_1'
  },
  sets: {
    items: [
      {
        id: '1',
        title: '',
        weaponSet: 1,
        slots: {
          'Weapon 1': item('1', ITEM.in[0]!),
          'Ring 1': item('2', { name: 'Old Loop', base: 'Sapphire Ring', rarity: 'RARE' })
        },
        jewelSockets: {},
        runes: {}
      }
    ],
    activeItemSetId: '1',
    skills: [{ id: '1', title: '', groups: [] }],
    activeSkillSetId: '1',
    trees: [
      {
        index: 1,
        title: '',
        treeVersion: '0_4',
        classId: 1,
        ascendClassId: 0,
        nodes: [54447, 44871, 56216, 9485, 60685, 1826, 39037, 517, 61027],
        weaponSet1Nodes: [],
        weaponSet2Nodes: [],
        attributeOverrides: { str: [], dex: [], int: [] },
        sockets: {}
      }
    ],
    activeTreeIndex: 1,
    configs: [],
    activeConfigSetId: '1'
  },
  savedFileStats: { kind: 'saved-in-file', calculatedNow: false, stats: { Life: 1275 } },
  notes: { trust: 'untrusted-third-party', text: '' }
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
      const target = last && 'card' in last ? swapTarget(last.card) : null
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

const Build = (): React.JSX.Element => <BuildScreen onSetup={() => {}} />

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
