// A plan for the pictures: the bonuses are the campaign's own, and the gems and pieces are those of the
// invented build. What it marks, it keeps until the page closes.
import type {
  LevelingAct,
  LevelingActId,
  LevelingBonus,
  LevelingChoice,
  LevelingPlan,
  LevelingSkill,
  LevelingStep,
  LevelingTotals,
  Poe2LevelingApi
} from '../../../../shared/poe2/leveling'
import { CAMPAIGN, LEVELING_ACTS } from '../../../../shared/poe2/leveling'
import { both, crowd, guide } from './crowded-act.fixture-data'

type Reward = (typeof CAMPAIGN.rewards)[number]

const choiceOf = ({ options }: Reward, byAi: boolean): LevelingChoice | null =>
  options.length > 0
    ? { options, advised: byAi ? (options.at(-1)?.id ?? null) : null, why: null, taken: null }
    : null

const later = { state: 'later', why: null } as const

const bonus = (reward: Reward, byAi: boolean): LevelingBonus => ({
  ...later,
  kind: 'bonus',
  id: `bonus/${reward.id}`,
  act: reward.act,
  level: reward.level,
  from: 'campaign',
  title: reward.title,
  gains: reward.gains,
  choice: choiceOf(reward, byAi),
  spoiler: reward.spoiler
})

const ascension = (act: LevelingActId, index: number, level: number): LevelingStep => {
  const { title, upTo, spoiler } = CAMPAIGN.ascensions[index]!
  const id = `ascendancy/${upTo}`
  return {
    ...guide(act, id, level),
    id,
    from: 'campaign',
    kind: 'ascendancy',
    title,
    upTo,
    spoiler
  }
}

const EXTRAS: readonly LevelingStep[] = [
  { ...guide(1, 'g1', 1), kind: 'gem', gem: 'Contagion', instead: null },
  {
    ...guide(1, 's1', 3),
    kind: 'support',
    gem: 'Magnified Area II',
    skill: 'Contagion',
    instead: null
  },
  { ...guide(1, 'g2', 6), kind: 'gem', gem: 'Essence Drain', instead: null },
  { ...guide(1, 'p1', 12), kind: 'points', take: 6, back: 0 },
  {
    ...guide(2, 'i1', 18),
    kind: 'piece',
    slot: 'ring1',
    unique: null,
    base: 'Sapphire Ring',
    lookFor: [both('frio', 'cold'), both('vida', 'life')]
  },
  {
    ...guide(2, 's2', 18),
    kind: 'support',
    gem: 'Chaos Attunement',
    skill: 'Essence Drain',
    instead: null
  },
  ascension(2, 0, 22),
  { ...guide(2, 'g3', 24), kind: 'gem', gem: 'Withering Presence', instead: null },
  {
    ...guide(2, 'i2', 26),
    kind: 'piece',
    slot: 'offhand',
    unique: null,
    base: 'Oracular Focus',
    lookFor: [both('nível de gemas de chaos', 'level of chaos gems'), both('vida', 'life')]
  },
  { ...guide(2, 'p2', 28), kind: 'points', take: 12, back: 0 },
  { ...guide(3, 'g4', 34), kind: 'gem', gem: 'Despair', instead: null },
  ascension(3, 1, 38),
  {
    ...guide(4, 's3', 46),
    kind: 'support',
    gem: 'Controlled Destruction',
    skill: 'Essence Drain',
    instead: null
  },
  {
    ...guide(4, 'i3', 47),
    kind: 'piece',
    slot: 'body',
    unique: null,
    base: 'Vile Robe',
    lookFor: [both('Energy Shield', 'Energy Shield'), both('vida', 'life')]
  },
  { ...guide(4, 'f1', 50), from: 'campaign', kind: 'flask', name: 'Colossal', life: 0, mana: 0 },
  { ...guide(4, 'p4', 50), kind: 'points', take: 10, back: 4 },
  {
    ...guide(4, 's4', 52),
    kind: 'support',
    gem: 'Rapid Casting II',
    skill: 'Essence Drain',
    instead: 'Magnified Area II'
  },
  {
    ...guide(4, 's5', 52),
    kind: 'support',
    gem: 'Heightened Curse',
    skill: 'Despair',
    instead: null
  },
  {
    ...guide(6, 'i5', 62),
    kind: 'piece',
    slot: 'amulet',
    unique: null,
    base: 'Solar Amulet',
    lookFor: [both('Spirit', 'Spirit')]
  },
  {
    ...guide(7, 'i6', 65),
    kind: 'piece',
    slot: 'helmet',
    unique: null,
    base: 'Magus Tiara',
    lookFor: [both('resistências', 'resistances'), both('vida', 'life')]
  },
  {
    ...guide(7, 's6', 66),
    kind: 'support',
    gem: 'Second Wind III',
    skill: 'Essence Drain',
    instead: null
  },
  ascension(7, 2, 67)
]

const link = (gem: string, step: string | null = null) => ({ gem, step })
const SKILLS: Readonly<Record<LevelingActId, readonly LevelingSkill[]>> = (() => {
  const drain = (more: readonly [string, string][] = []): LevelingSkill => ({
    ...link('Essence Drain'),
    main: true,
    supports: more.map(([gem, step]) => link(gem, step))
  })
  const contagion: LevelingSkill = {
    ...link('Contagion'),
    main: false,
    supports: [link('Magnified Area II'), link('Prolonged Duration II')]
  }
  const presence: LevelingSkill = {
    ...link('Withering Presence', 'g3'),
    main: false,
    supports: [link('Second Wind III')]
  }
  const despair: LevelingSkill = {
    ...link('Despair', 'g4'),
    main: false,
    supports: [link('Heightened Curse', 's5')]
  }
  const two = drain([['Chaos Attunement', 's2']])
  const four = drain([
    ['Chaos Attunement', 's2'],
    ['Controlled Destruction', 's3'],
    ['Rapid Casting II', 's4']
  ])
  const convalescence: LevelingSkill = { ...link('Convalescence'), main: false, supports: [] }
  const all = [four, contagion, presence, despair, convalescence]
  return {
    1: [
      { ...drain(), step: 'g2' },
      { ...contagion, step: 'g1', supports: [link('Magnified Area II', 's1')] }
    ],
    2: [two, contagion, presence],
    3: [two, contagion, presence, despair],
    4: all,
    5: [],
    6: all,
    7: all
  }
})()

const NONE: LevelingTotals = {
  points: 0,
  spirit: 0,
  fire: 0,
  cold: 0,
  lightning: 0,
  life: 0,
  lifePercent: 0,
  manaPercent: 0,
  charms: 0,
  ascendancy: 0
}

export type PretendLeveling = {
  /** The act they are in, and how many of its steps are done. */
  readonly act?: LevelingActId
  readonly done?: number
  readonly left?: readonly string[]
  /** The rewards the game itself told; without it, one in three. */
  readonly seen?: readonly string[]
  readonly over?: boolean
  /** The app asks whether they took all the bonuses. */
  readonly asks?: true
  /** The app made it alone, from the guide. */
  readonly automatic?: boolean
  /** Points of the tree the campaign gave so far. */
  readonly points?: number
  /** The act has many more steps, of long names. */
  readonly crowded?: boolean
  /** Nothing yet. */
  readonly none?: boolean
}

function planOf(
  told: PretendLeveling,
  marks: ReadonlyMap<string, boolean>,
  taken: ReadonlyMap<string, string | null>
): LevelingPlan {
  const { act: now = 2, done = 4, left = [], over = false, automatic = false } = told
  const bonuses = CAMPAIGN.rewards.map((one) => bonus(one, !automatic))
  const more = told.crowded ? crowd(now) : []
  const steps = [...bonuses, ...EXTRAS, ...more].toSorted(
    (a, b) => (a.level ?? 99) - (b.level ?? 99)
  )
  const isMarked = (step: LevelingStep): boolean => {
    const own = steps.filter(({ act }) => act === now).indexOf(step)
    return (
      marks.get(step.id) ??
      (step.act < now
        ? !left.some((id) => step.id === `bonus/${id}`)
        : step.act === now && own < done)
    )
  }
  const next = steps
    .filter((step) => step.act >= now && !isMarked(step))
    .toSorted((a, b) => a.act - b.act)[0]
  const acts = LEVELING_ACTS.map((id): LevelingAct => {
    const { from = 1, to = null, goal = null } = CAMPAIGN.acts.find((one) => one.id === id) ?? {}
    return {
      id,
      state: id < now ? 'done' : id === now ? 'now' : 'later',
      from,
      to,
      penalty: [],
      goal,
      steps: steps
        .filter(({ act }) => act === id)
        .map((step, at): LevelingStep => {
          const isSeen = told.seen?.some((id) => step.id === `bonus/${id}`) ?? at % 3 === 0
          const state = isMarked(step)
            ? isSeen && !marks.has(step.id)
              ? 'seen'
              : 'done'
            : step === next
              ? 'now'
              : 'later'
          return step.kind === 'bonus' && step.choice
            ? { ...step, state, choice: { ...step.choice, taken: taken.get(step.id) ?? null } }
            : { ...step, state }
        }),
      skills: SKILLS[id],
      unknown: id === 5 ? ['gems', 'pieces', 'points'] : []
    }
  })
  return {
    build: 'pretend',
    path: 'original',
    byAi: !automatic,
    hasAi: !automatic,
    begins: 1,
    acts,
    now,
    nowFrom: 'game',
    backIn: null,
    level: null,
    next: next?.id ?? null,
    left: steps
      .filter((one) => one.kind === 'bonus' && one.act < now && !isMarked(one))
      .map(({ id }) => id),
    ...(told.asks && { asks: true }),
    over: { is: over, from: over ? 'game' : null },
    earned: { has: { ...NONE, points: told.points ?? 0 }, all: NONE }
  }
}

export function pretendLeveling(told: PretendLeveling): Poe2LevelingApi {
  const marks = new Map<string, boolean>()
  const taken = new Map<string, string | null>()
  return {
    get: async () => (told.none ? null : planOf(told, marks, taken)),
    mark: async (step, done) => marks.set(step, done).has(step),
    choose: async (step, option) => {
      taken.set(step, option)
      if (option) {
        marks.set(step, true)
      }
      return true
    },
    tookAll: async () => true,
    useOwn: async () => false,
    readCampaign: async () => ({ answer: null, whose: '', isNew: false }),
    sayCampaign: async () => true,
    matchGame: async () => false,
    tookRest: async () => false,
    onChanged: () => () => {}
  }
}
