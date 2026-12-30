// The steps of "O que eu melhoro?", for every kind of build: all invented.
import { defineFixture } from '../../component-fixtures/component-fixture'
import type { Poe2PieceWish } from '../../../../shared/poe2/engine'
import type {
  ImproveAbout,
  ImproveBuy,
  ImproveState,
  ImproveStep
} from '../../../../shared/poe2/improve'
import type { PlanState } from '../../../../shared/poe2/plan'
import type { SwapCard } from '../../../../shared/poe2/swap'
import { showGearOf } from '../build/gear-view'
import { loadGameWords } from '../game-tip/game-texts'
import { Full, pause, type Story } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { ALL_PIECES, tellAllKnown } from '../screens/approved-improve.fixture-data'
import { showApproved } from '../screens/approved-screens.fixture-data'
import { APPROVED_WISHES } from '../screens/approved-wishes.fixture-data'
import { Poe2Shell } from '../shell/Poe2Shell'
import { SUPPORT } from '../swap/swap-cards.fixture-data'
import { improveSaying } from './pretend-improve.fixture-data'
import { useImprove } from './improve-store'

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
const RESISTANCE: ImproveStep = {
  kind: 'resistance',
  low: [
    { element: 'cold', now: 32, cap: 75 },
    { element: 'fire', now: 58, cap: 75 }
  ],
  buy: buy('Ring 2', APPROVED_WISHES['Ring 2'])
}
const WEAPON: ImproveStep = { kind: 'piece', buy: buy('Weapon 1', APPROVED_WISHES['Weapon 1']) }
const ABOUT: ImproveAbout = {
  of: 'person',
  lent: false,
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
): ImproveState => ({ status: 'ready', stopped, steps, about: { ...ABOUT, ...about } })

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
  { opens, plansTaken = 0, ...story }: Story & { opens?: number; plansTaken?: number } = {}
): ReturnType<typeof defineFixture> => {
  const show = (): void => {
    showApproved({ tab: 'shop', withoutAi: true, ...story })
    showGearOf('own')
    pretendAlso({
      poe2Improve: improveSaying(state),
      poe2Plan: { get: async () => planState(plansTaken) } as never
    })
    tellAllKnown(ALL_PIECES)
    useImprove.setState({ state, isOpen: state.status === 'none' ? null : true })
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
        document.querySelectorAll<HTMLElement>('.im-rows button')[opens]?.click()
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

const WHOLE = [
  RESISTANCE,
  { kind: 'point', point: 48401, to: 1140 } as const,
  plan(1),
  plan(2),
  WEAPON
]
export const before = scene({ status: 'none' })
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
      { kind: 'socket', point: 48401 },
      { kind: 'point', point: 48401, to: null }
    ],
    { unsure: ['resistance', 'spirit'] }
  )
)
export const unknownDamage = scene(
  ready([{ kind: 'piece', buy: buy('Helmet', APPROVED_WISHES.Helmet) }, RESISTANCE], {
    unknownDamage: 'zero',
    missed: true
  })
)
export const allRight = scene(ready([]))
export const allRightEnglish = scene(ready([]), { language: 'en' })
export const nothingFound = scene(ready([], { unsure: ['attribute'], unknownDamage: 'zero' }))
export const stopped = scene(ready([RESISTANCE], {}, true))
export const looking = scene({
  status: 'working',
  stage: 'broken',
  since: 0,
  steps: [],
  about: null
})
export const firstReady = scene({
  status: 'working',
  stage: 'free',
  since: 0,
  steps: [RESISTANCE],
  about: ABOUT
})
export const changed = scene({ status: 'changed' })
export const failed = scene({ status: 'failed', reason: 'low-memory' })
