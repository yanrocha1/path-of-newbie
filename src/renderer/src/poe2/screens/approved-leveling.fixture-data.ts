// The road of the approved picture docs/path-of-newbie/visual/novo/leveling.webp, step by step.
import type {
  LevelingAct,
  LevelingActId,
  LevelingPlan,
  LevelingSkill,
  LevelingStep,
  LevelingTotals
} from '../../../../shared/poe2/leveling'
import { CAMPAIGN, LEVELING_ACTS } from '../../../../shared/poe2/leveling'
import { guide } from '../leveling/crowded-act.fixture-data'

const NOW = 3
export const APPROVED_ROAD_LEVEL = 38

const done = (id: string, level: number) => ({
  ...guide(NOW, id, level),
  state: 'done' as const
})
const reward = (id: string): (typeof CAMPAIGN.rewards)[number] =>
  CAMPAIGN.rewards.find((one) => one.id === id)!

function bonus(of: string, state: LevelingStep['state'], level = reward(of).level): LevelingStep {
  const { title, gains, spoiler } = reward(of)
  return {
    kind: 'bonus',
    id: `bonus/${of}`,
    act: NOW,
    level,
    from: 'campaign',
    state,
    why: null,
    title,
    gains,
    choice: null,
    spoiler
  }
}

const ascension = CAMPAIGN.ascensions[1]!
const STEPS: readonly LevelingStep[] = [
  { ...done('road-points', 33), kind: 'points', take: 2, back: 0 },
  { ...done('road-gem', 34), kind: 'gem', gem: 'Contagion', instead: null },
  bonus('a4-mana', 'done', 35),
  bonus('a3-fogo', 'done'),
  {
    ...done('road-ascendancy', 38),
    from: 'campaign',
    kind: 'ascendancy',
    title: ascension.title,
    upTo: ascension.upTo,
    spoiler: ascension.spoiler
  },
  bonus('a3-spirit', 'now'),
  bonus('a3-pontos-2', 'later')
]

const skill = (gem: string, supports: readonly string[], main = false): LevelingSkill => ({
  gem,
  step: null,
  main,
  supports: supports.map((name) => ({ gem: name, step: null }))
})
const SKILLS = [
  skill('Essence Drain', ['Chaos Attunement'], true),
  skill('Contagion', ['Chaos Attunement', 'Magnified Area II']),
  skill('Withering Presence', ['Heightened Curse'])
]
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

const actOf = (id: LevelingActId): LevelingAct => {
  const { from = 1, to = null, goal = null } = CAMPAIGN.acts.find((one) => one.id === id) ?? {}
  return {
    id,
    state: id < NOW ? 'done' : id === NOW ? 'now' : 'later',
    from,
    to,
    penalty: [],
    goal,
    steps: id === NOW ? STEPS : [],
    skills: id === NOW ? SKILLS : [],
    unknown: id === NOW ? [] : ['gems', 'pieces', 'points']
  }
}

export const APPROVED_ROAD: LevelingPlan = {
  build: 'approved',
  path: 'original',
  byAi: true,
  hasAi: true,
  begins: 1,
  acts: LEVELING_ACTS.map(actOf),
  now: NOW,
  nowFrom: 'game',
  backIn: null,
  level: APPROVED_ROAD_LEVEL,
  next: 'bonus/a3-spirit',
  left: [],
  over: { is: false, from: null },
  earned: { has: NONE, all: NONE }
}
