// The steps of "Buscar melhorias", for every kind of build: all invented.
import { defineFixture } from '../../component-fixtures/component-fixture'
import type { Poe2PieceWish } from '../../../../shared/poe2/engine'
import type {
  ImproveAbout,
  ImproveBuy,
  ImproveState,
  ImproveStep
} from '../../../../shared/poe2/improve'
import { asJudged } from '../../../../shared/poe2/improve/piece-verdict'
import type { PlanState } from '../../../../shared/poe2/plan'
import type { SwapCard } from '../../../../shared/poe2/swap'
import { showGearOf } from '../build/gear-view'
import { loadGameWords } from '../game-tip/game-texts'
import { Full, pause, type Story } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { tellAllKnown } from '../screens/approved-improve.fixture-data'
import { followedAt, LEVEL, showApproved } from '../screens/approved-screens.fixture-data'
import { APPROVED_WISHES } from '../screens/approved-wishes.fixture-data'
import { Poe2Shell } from '../shell/Poe2Shell'
import { POINT, SUPPORT } from '../swap/swap-cards.fixture-data'
import { improveSaying } from './pretend-improve.fixture-data'
import { useImprove } from './improve-store'
import { useLive } from '../live/live-store'
import { NO_PIECES } from '../../../../shared/poe2/live'
import { REPORTS, RING_WISHES, SOCKETS, WORN_PIECES } from './worn-board.fixture-data'

const buy = (slot: string, wishes: readonly Poe2PieceWish[] = []): ImproveBuy => ({
  slot,
  wishes,
  search: {
    status: { option: 'securable' },
    stats: [],
    filters: { type_filters: { filters: { rarity: { option: 'nonunique' } } } }
  }
})
const mend = (what: 'int' | 'spirit', line: string, missing: number): Poe2PieceWish => ({
  lines: [line],
  instead: null,
  better: false,
  gain: { is: 'mend', what, missing, left: 0 }
})
const cards: readonly SwapCard[] = [
  {
    ...SUPPORT,
    kind: 'step',
    out: [],
    in: [{ kind: 'quality', name: 'Contagion', quality: 20 }],
    after: { ...SUPPORT.after, damage: 1980 },
    worse: []
  },
  {
    ...SUPPORT,
    kind: 'step',
    out: [{ kind: 'support', name: 'Swift Affliction I', skill: 'Contagion' }],
    in: [{ kind: 'support', name: 'Magnified Area II', skill: 'Contagion' }],
    before: { ...SUPPORT.before, damage: 1980 },
    after: { ...SUPPORT.after, damage: 2300, life: 1210 },
    effectiveLife: { before: 4100, after: 4020 },
    worse: []
  }
]
const plan = (step: number): ImproveStep => ({
  kind: 'plan',
  plan: 'improve/1-1',
  step,
  card: cards[step - 1]!
})
type Element = 'fire' | 'cold' | 'lightning'
/** The search asks for each of them, as the engine finds it: the lowest first, in the same piece. */
const short = (
  slot: string,
  rises: Partial<Record<Element, readonly [now: number, by: number]>>,
  enough = 75
): ImproveStep => {
  const all = Object.entries(rises).map(([name, [now, by]]) => ({
    element: name as Element,
    now,
    by
  }))
  const line = { fire: 'Fire', cold: 'Cold', lightning: 'Lightning' }
  return {
    kind: 'resistance',
    low: all.map(({ element, now }) => ({ element, now, cap: 75, enough })),
    buy: buy(
      slot,
      all.map(({ element, now, by }) => ({
        lines: [`+${by}% to ${line[element]} Resistance`],
        instead: null,
        better: false,
        gain: { is: 'number', what: [element], minion: false, by, short: 75 - now }
      }))
    )
  }
}
const RESISTANCE: ImproveStep = {
  ...(short('Ring 2', { fire: [58, 17] }) as ImproveStep & { kind: 'resistance' }),
  buy: buy('Ring 2', RING_WISHES)
}
/** The big point first and the way to it after, as the engine tells them. */
const POINTS: SwapCard = {
  ...POINT,
  kind: 'step',
  in: [
    { kind: 'point', name: 'Breath of Fire' },
    { kind: 'point', name: 'Fire Penetration and Fire Damage' },
    { kind: 'attribute', name: 'Attribute', attribute: 'int' }
  ],
  after: { ...POINT.after, damage: 2140, life: 1210 },
  effectiveLife: { before: 4100, after: 4100 },
  points: { spent: 3, back: 0, attributes: 0, attribute: null, node: 24655 }
}
const GIVES_BACK: SwapCard = {
  ...POINTS,
  in: [{ kind: 'point', name: 'Heavy Buffer' }],
  out: [{ kind: 'point', name: 'Energy Shield Recharge' }],
  points: { ...POINTS.points!, spent: 17, back: 17 }
}
const onTree = (card: SwapCard, step = 1): ImproveStep => ({
  kind: 'plan',
  plan: 'improve/1-1',
  step,
  card
})
const WEAPON: ImproveStep = { kind: 'piece', buy: buy('Weapon 1', APPROVED_WISHES['Weapon 1']) }
const ABOUT: ImproveAbout = {
  of: 'person',
  lent: false,
  level: 60,
  unknownDamage: null,
  skill: 'Contagion',
  unsure: [],
  lacks: false,
  missed: false
}
const ready = (
  steps: readonly ImproveStep[],
  about: Partial<ImproveAbout> = {},
  stopped = false
): ImproveState & { status: 'ready' } => ({
  status: 'ready',
  stopped,
  steps,
  ...(about.withoutPieces
    ? {}
    : {
        pieces:
          about.of === 'build'
            ? REPORTS.map((one) => ({ ...one, status: 'good' as const, lines: [], wishes: [] }))
            : REPORTS.map((one) => ({ ...one, ...asJudged(one, !about.unknownDamage) }))
      }),
  about: { ...ABOUT, ...about }
})

const planState = (taken: number): PlanState => ({
  status: 'ready',
  steps: cards,
  taken,
  place: 'here',
  canUndo: taken > 0,
  hidden: 0,
  build: null
})

/** `opens`: which of the others the person presses. */
const scene = (
  state: ImproveState,
  {
    opens,
    plansTaken = 0,
    nothingCopied = false,
    ...story
  }: Story & { opens?: number; plansTaken?: number; nothingCopied?: boolean } = {}
): ReturnType<typeof defineFixture> => {
  const show = (): void => {
    showApproved({ tab: 'shop', withoutAi: true, ...story })
    showGearOf('own')
    pretendAlso({
      poe2Improve: improveSaying(state),
      poe2Plan: { get: async () => planState(plansTaken) } as never
    })
    tellAllKnown(nothingCopied ? NO_PIECES : WORN_PIECES)
    const followed = followedAt(LEVEL)
    useLive.setState({
      state: {
        ...followed,
        character: { ...followed.character, taken: [...followed.character.taken, ...SOCKETS] }
      }
    })
    useImprove.setState({ state, isOpen: true })
    if (story.language !== 'en') {
      usePoe2Preferences.setState({ gameLanguage: 'pt' })
      void loadGameWords('pt')
    }
  }
  return defineFixture({
    setup: show,
    interact: async () => {
      await pause()
      show()
      await pause()
      await pause()
      if (opens !== undefined) {
        document.querySelectorAll<HTMLElement>('.wn-path button')[opens]?.click()
        await pause()
      }
      for (const label of story.press ?? []) {
        document.querySelector<HTMLElement>(label)?.click()
        await pause()
      }
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })
}

const WHOLE: readonly ImproveStep[] = [
  RESISTANCE,
  plan(1),
  plan(2),
  { kind: 'piece', buy: buy('Weapon 1', REPORTS[0]!.wishes) },
  { kind: 'piece', buy: buy('Body Armour', REPORTS[4]!.wishes) }
]
export const before = scene({ status: 'none' })
export const firstUse = scene({ status: 'none' }, { nothingCopied: true })
export const firstUseEnglish = scene({ status: 'none' }, { nothingCopied: true, language: 'en' })
/** Another build, or another character, came after the person asked. */
export const nothingAsked = scene({ status: 'none' })
export const ofBefore = scene({ ...ready(WHOLE), levelNow: 62 })
export const ofBeforeEnglish = scene({ ...ready(WHOLE), levelNow: 62 }, { language: 'en' })
export const nothingOfBefore = scene({ ...ready([]), levelNow: 62 })
export const attack = scene(ready(WHOLE))
export const attackEnglish = scene(ready(WHOLE), { language: 'en' })
export const withAi = scene(ready(WHOLE), { withoutAi: false })
export const point = scene(ready(WHOLE), { opens: 0 })
export const quality = scene(ready(WHOLE), { opens: 1 })
export const support = scene(ready(WHOLE), { opens: 2 })
export const accepted = scene(ready([RESISTANCE, { ...plan(1), done: true }, plan(2), WEAPON]), {
  opens: 0,
  plansTaken: 1
})
export const secondStep = scene(ready([RESISTANCE, { ...plan(1), done: true }, plan(2), WEAPON]), {
  opens: 1,
  plansTaken: 1
})
export const weapon = scene(ready(WHOLE), { opens: 3 })
export const wholeCard = scene(ready([plan(2)]), { press: ['.im-acts [data-kind="word"]'] })
export const spell = scene(
  ready([
    {
      kind: 'attribute',
      attribute: 'int',
      now: 98,
      need: 131,
      by: { gem: 'Contagion' },
      buy: buy('Amulet', [mend('int', '+33 to Intelligence', 33)])
    },
    plan(1)
  ])
)
export const minions = scene(
  ready([
    {
      kind: 'spirit',
      short: 30,
      off: ['Herald of Thunder'],
      buy: buy('Body Armour', [mend('spirit', '+40 to Spirit', 30)])
    },
    WEAPON
  ])
)
export const damageOverTime = scene(ready([plan(1), plan(2)]))
export const campaign = scene(
  ready(
    [
      { kind: 'empty', slot: 'Belt', buy: buy('Belt') },
      { kind: 'charm', count: 1, buy: buy('Charm 1') },
      { kind: 'point', point: 48401, to: null }
    ],
    { unsure: ['resistance', 'spirit'] }
  )
)
const UNSEEN: readonly ImproveStep[] = [{ kind: 'copy', slots: ['Flask 1', 'Flask 2'] }, plan(1)]
export const unseen = scene(ready(UNSEEN))
export const unseenEnglish = scene(ready(UNSEEN), { language: 'en' })
const TO_COPY: readonly ImproveStep[] = [
  {
    kind: 'copy',
    slots: [
      'Weapon 1',
      'Weapon 2',
      'Helmet',
      'Body Armour',
      'Gloves',
      'Boots',
      'Belt',
      'Amulet',
      'Ring 1',
      'Ring 2'
    ]
  },
  { kind: 'point', point: 48401, to: 1140 },
  plan(1),
  plan(2)
]
const WITHOUT = { withoutPieces: true, lacks: true } as const
export const toCopy = scene(ready(TO_COPY, WITHOUT))
export const toCopyEnglish = scene(ready(TO_COPY, WITHOUT), { language: 'en' })
export const toCopyTwo = scene(
  ready([{ kind: 'copy', slots: ['Boots', 'Ring 2'] }, ...TO_COPY.slice(1)], WITHOUT)
)
export const toCopyQuality = scene(ready(TO_COPY, WITHOUT), { opens: 1 })
export const piecesKnown = scene({ status: 'changed', knowsPieces: true })
const WITHOUT_DAMAGE = ready(
  [{ kind: 'piece', buy: buy('Helmet', APPROVED_WISHES.Helmet) }, RESISTANCE],
  { unknownDamage: 'zero', missed: true }
)
export const unknownDamage = scene(WITHOUT_DAMAGE)
const WITHOUT_DAMAGE_OPEN = { press: ['.wn-cell[data-place="Weapon 1"]'] }
export const unknownDamagePiece = scene(WITHOUT_DAMAGE, WITHOUT_DAMAGE_OPEN)
export const unknownDamagePieceEnglish = scene(WITHOUT_DAMAGE, {
  ...WITHOUT_DAMAGE_OPEN,
  language: 'en'
})
export const points = scene(ready([onTree(POINTS), onTree(GIVES_BACK, 2), WEAPON]))
export const givesBack = scene(ready([onTree(POINTS), onTree(GIVES_BACK, 2), WEAPON]), { opens: 0 })
export const givesBackEnglish = scene(ready([onTree(GIVES_BACK)]), { language: 'en' })
export const oneResistance = scene(ready([short('Ring 2', { cold: [32, 40] }), WEAPON]))
export const threeResistances = scene(
  ready([short('Belt', { cold: [3, 33], lightning: [18, 33], fire: [30, 33] }), WEAPON])
)
export const belowZero = scene(ready([short('Ring 2', { cold: [-30, 14], fire: [-12, 14] }, 0)]))
const OF_BUILD = { of: 'build' } as const
// Only a person has a point to take.
const WHOLE_OF_BUILD = WHOLE.filter(({ kind }) => kind !== 'point')
export const ofBuild = scene(ready(WHOLE_OF_BUILD, OF_BUILD))
export const ofBuildEnglish = scene(ready(WHOLE_OF_BUILD, OF_BUILD), { language: 'en' })
export const ofBuildAttribute = scene(
  ready(
    [
      {
        kind: 'attribute',
        attribute: 'int',
        now: 98,
        need: 131,
        by: { gem: 'Contagion' },
        buy: buy('Amulet', [mend('int', '+33 to Intelligence', 33)])
      },
      onTree(POINTS)
    ],
    OF_BUILD
  )
)
export const allRight = scene(ready([]))
export const allRightEnglish = scene(ready([]), { language: 'en' })
export const nothingFound = scene(ready([], { unsure: ['attribute'], unknownDamage: 'zero' }))
export const stopped = scene(ready([RESISTANCE], {}, true))
const LOOKING: ImproveState = {
  status: 'working',
  stage: 'broken',
  since: 0,
  steps: [],
  about: null
}
export const looking = scene(LOOKING)
export const lookingEnglish = scene(LOOKING, { language: 'en' })
export const firstReady = scene({
  status: 'working',
  stage: 'free',
  since: 0,
  steps: [RESISTANCE],
  about: ABOUT
})
export const changed = scene({ status: 'changed' })
export const oldList = scene({ status: 'changed', isOld: true })
export const oldListEnglish = scene({ status: 'changed', isOld: true }, { language: 'en' })
export const failed = scene({ status: 'failed', reason: 'low-memory' })
