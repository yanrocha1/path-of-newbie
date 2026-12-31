import {
  UNCHANGED_PLAN,
  type Poe2BuildPlan,
  type Poe2OptimizedBuild,
  type Poe2PlanStep,
  type Poe2UpgradeGain
} from '../../../shared/poe2/engine'
import { planLeft } from '../../../shared/poe2/upgrades'
import { steppedXml } from '../swap/step-xml'
import { PRETEND_SUPPORTS, pretendEngine } from '../swap/swap-pretend.test-support'
import type { StepReading } from './plan-card'
import type { PlanEngine } from './plan-engine'

const NO_GAIN: Poe2UpgradeGain = {
  damage: 0,
  hits: 0,
  toughness: 0,
  minionToughness: null,
  area: 0,
  speed: 0,
  spiritUsed: 0,
  manaCost: 0
}

const gems = [...PRETEND_SUPPORTS.values()]
const magnified = gems.find(({ name }) => name === 'Magnified Area II')!
const reader = pretendEngine()

/** The pretend character hits harder with each point and each support, and a little with each ring. */
export async function readPretend(xml: string): Promise<StepReading> {
  const answer = await reader.readWatched(xml, xml, {})
  if ('reason' in answer || !answer.watched) {
    throw new Error('the pretend engine always reads')
  }
  const { reading, watched } = answer
  const { allocatedNodeCount } = reading.stats.phase
  const damage =
    1000 +
    (allocatedNodeCount ?? 0) * 100 +
    (xml.includes('Magnified') ? 500 : 0) +
    (xml.includes('Tiny Loop') ? 1 : 0)
  return { reading, watched: { ...watched, now: { ...watched.now, damage } } }
}

export const pretendWrite = (from: string, changes: Poe2BuildPlan): string =>
  steppedXml(from, changes, { items: changes.items, weaponSet: 1 }, gems, null)

const TINY = 'Rarity: RARE\nTiny Loop\nSapphire Ring\n+10 to maximum Life'
const node = (id: number, name: string) => ({
  id,
  name,
  kind: 'normal',
  attribute: null,
  mainSetOnly: false
})

/** A support, then two points for the last one, and an item that changes next to nothing. */
const PARTS: readonly (Partial<Poe2BuildPlan> & { names: Partial<Poe2PlanStep> })[] = [
  {
    supports: [{ group: 1, index: 2, gemId: magnified.gemId }],
    names: {
      supports: [
        { group: 1, skill: 'Contagion', out: 'Swift Affliction I', in: magnified.name, share: 0.1 }
      ]
    }
  },
  {
    add: [6, 7],
    remove: [5],
    attributes: [
      { id: 6, attribute: 'Intelligence' },
      { id: 7, attribute: 'Dexterity' }
    ],
    names: {
      nodesIn: [
        { ...node(6, 'Attribute'), attribute: 'Intelligence' },
        { ...node(7, 'Attribute'), attribute: 'Dexterity' }
      ],
      nodesOut: [node(5, 'Old Leaf')]
    }
  },
  { add: [8], names: { nodesIn: [{ ...node(8, 'New Power'), kind: 'notable' }] } },
  { items: [{ slot: 'Ring 1', raw: TINY }], names: {} }
]

export const pretendSteps = (): readonly Poe2PlanStep[] => {
  let plan = UNCHANGED_PLAN
  return PARTS.map(({ names, ...part }) => {
    const before = plan
    plan = {
      ...plan,
      items: [...plan.items, ...(part.items ?? [])],
      supports: [...plan.supports, ...(part.supports ?? [])],
      add: [...plan.add, ...(part.add ?? [])],
      remove: [...plan.remove, ...(part.remove ?? [])],
      attributes: [...plan.attributes, ...(part.attributes ?? [])]
    }
    return {
      plan,
      changes: planLeft(plan, before),
      gain: NO_GAIN,
      worse: [],
      lacks: null,
      since: { gain: NO_GAIN, worse: [], lacks: null },
      pieces: [],
      runes: [],
      anoint: null,
      supports: [],
      nodesIn: [],
      nodesOut: [],
      nodesChanged: [],
      ...names
    }
  })
}

const numbersOf = (xml: string, plans: readonly Poe2BuildPlan[]) =>
  Promise.all(
    [UNCHANGED_PLAN, ...plans].map(
      async (plan) => (await readPretend(pretendWrite(xml, plan))).watched.now
    )
  )

export function pretendPlanEngine(change: Partial<PlanEngine> = {}): PlanEngine {
  const calculated = <T>(values: T) => ({ status: 'calculated', phaseKey: '', values }) as const
  return {
    stoppers: async () => new Set(),
    tree: async () => null,
    search: async () => calculated({ measured: 'main-skill' } as Poe2OptimizedBuild),
    split: async () => calculated(pretendSteps()),
    numbers: async (xml, _phase, plans) => ({ numbers: await numbersOf(xml, plans), mainGroup: 1 }),
    gains: async (xml, _phase, plans) => ({
      numbers: await numbersOf(xml, plans),
      gains: plans.map(() => NO_GAIN)
    }),
    write: async (_saved, from, _phase, changes) => {
      const xml = pretendWrite(from, changes)
      return {
        xml,
        before: await readPretend(from),
        after: await readPretend(xml),
        weaponSet: 1,
        manaCosts: new Map()
      }
    },
    ...change
  }
}
