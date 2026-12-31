import { expect, it } from 'vitest'
import {
  guideActs,
  makePlan,
  NO_EDITS,
  NO_MARKS,
  NOBODY,
  type LevelingPerson
} from '../../../shared/poe2/leveling'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { guideGameReader } from './guide-game'
import { pretendGuide } from './leveling-pretend.test-support'

const readGame = guideGameReader(getPobEngineResourcePaths().pobRoot)
const nodes = (from: number, count: number): number[] =>
  Array.from({ length: count }, (_, at) => from + at)
const piece = (name: string, base: string, level: number): string =>
  `Rarity: RARE\n${name}\n${base}\nLevelReq: ${level}\nImplicits: 0\n+40 to maximum Life`

const [shared, ofBow, ofDaggers] = [nodes(101, 20), nodes(201, 20), nodes(301, 30)]
const { build } = pretendGuide([
  {
    title: 'Level 1-40',
    nodes: [...shared, ...ofBow],
    gems: [['Contagion']],
    pieces: { 'Weapon 1': piece('Old Song', 'Crude Bow', 1) }
  },
  {
    title: 'Level 41-100',
    nodes: [...shared, ...ofDaggers],
    gems: [['Despair']],
    pieces: { 'Weapon 1': piece('Grim Song', 'Withered Wand', 41) }
  }
])
const WITH_BOW = new Set([...shared, ...ofBow])

async function planOf(person: Partial<LevelingPerson>, done: readonly string[] = []) {
  const plan = makePlan({
    build: 'a',
    path: 'b',
    guide: guideActs(build, { ...(await readGame()), isFree: () => false }),
    edits: NO_EDITS,
    marks: {
      ...NO_MARKS,
      steps: Object.fromEntries(done.map((id) => [id, true])),
      points: Object.fromEntries(done.map((id) => [id, 50]))
    },
    person: { ...NOBODY, level: 46, act: 4, actNow: 4, taken: WITH_BOW, ...person },
    said: null
  })
  const next = plan.acts.flatMap(({ steps }) => steps).find(({ id }) => id === plan.next)
  return { plan, next }
}

it('keeps the change of weapon as the next step in a new act until it is marked', async () => {
  const { plan, next } = await planOf({})
  expect(plan.now).toBe(4)
  expect(next).toMatchObject({ act: 3, level: 41, kind: 'points', back: 20, state: 'now' })
  // The points are back, and then the weapon itself.
  const weapon = await planOf({}, [next!.id])
  expect(weapon.next).toMatchObject({ act: 3, kind: 'piece', slot: 'weapon' })
  // Nothing else of that act comes back.
  const after = await planOf({}, [next!.id, weapon.next!.id])
  expect(after.next?.act).not.toBe(3)
  // With the points not told, only the mark ends it.
  expect((await planOf({ taken: null })).next?.id).toBe(next!.id)
})

it('lets it go once the game shows it done', async () => {
  const taken = new Set([...shared, ...ofDaggers.slice(0, 5)])
  const rewards = new Set(['a1-pontos-1', 'a1-pontos-2', 'a2-pontos-1'])
  const { plan, next } = await planOf({ taken, rewards })
  // Those points are theirs to spend, and no change of weapon holds the way.
  expect(next).toMatchObject({ act: 3, back: 0, take: 25 })
  // Nothing to give back any more, and only what the tree still lacks to take.
  const points = plan.acts[2]!.steps.filter((step) => step.kind === 'points')
  expect(points).toMatchObject([{ back: 0, take: 25 }])
  // One still held is the only one still to give back.
  const half = await planOf({ taken: new Set([...taken, ofBow[0]!]) })
  expect(half.next).toMatchObject({ act: 3, back: 1 })
})

it('asks nothing of who is at the end and of whom the game told no points', async () => {
  const end = { level: 90, act: 7, actNow: 7 } as const
  expect((await planOf({ ...end, taken: null })).next?.act).toBe(7)
  expect((await planOf({ ...end, taken: new Set() })).next?.act).toBe(7)
  expect((await planOf(end)).next).toMatchObject({ act: 3, back: 20 })
})
