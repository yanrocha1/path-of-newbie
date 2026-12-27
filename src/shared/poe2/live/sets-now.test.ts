import { expect, it } from 'vitest'
import type { Poe2Build } from '../build'
import {
  FULL_BUILD,
  FULL_TREE,
  FULL_WHO,
  guideOf,
  NEW_TWO,
  OLD_COMMON,
  OLD_ONE,
  ofNow,
  TWO
} from './full-set.test-fixture'
import { anyPlaced, anyTree, dice } from './random-sets.test-fixture'
import type { SaidRoom, SaidRooms } from './said-rooms'
import { setPath } from './set-path'
import { setsNow } from './sets-now'
import { setsNowSaid } from './sets-now-told'
import { standing, without, type Placed } from './weapon-sets'

const said = (open: number, more: Partial<SaidRoom> = {}): SaidRoom => ({
  open,
  put: [],
  back: [],
  ...more
})

function lookAt(rooms?: SaidRooms, taken: readonly number[] = FULL_WHO.taken) {
  const who = { ...FULL_WHO, taken, rooms }
  const path = setPath(FULL_BUILD, FULL_TREE, who)!
  const now = setsNow(path, FULL_BUILD, who)
  const inTwo = path.steps
    .filter(({ stage }) => stage === path.stage)
    .flatMap((step) => step.put)
    .filter(({ set }) => set === 2)
  return { path, ...now, inTwo }
}
const ids = (all: readonly { id: number }[]): readonly number[] => all.map(({ id }) => id)

it('tells why the first set stands still and what to give back, from the last of the line', () => {
  const { path, sets, paid, inTwo } = lookAt()
  expect(path.counts).toMatchObject({ every: 82, one: 24, two: 17, points: 106 })
  expect(sets[0]).toMatchObject({ has: 24, of: 24, open: 0, missing: 4, unnamed: 0, said: null })
  expect(ids(sets[0].back)).toEqual(OLD_ONE.toReversed())
  expect(sets[1]).toMatchObject({ has: 17, of: 24, open: 7, missing: 7, back: [], unnamed: 0 })
  // Before giving anything back they can put the seven the first set already pays.
  expect(paid).toEqual([0, 7])
  expect(ids(inTwo)).toEqual(NEW_TWO)
})

it('never offers more than the game shows, and says the other two have to come out', () => {
  const { sets, paid, inTwo } = lookAt({ 2: said(5) })
  expect(ids(inTwo)).toEqual(NEW_TWO.slice(0, 5))
  expect(paid).toEqual([0, 5])
  expect(sets[1]).toMatchObject({ has: 19, of: 24, open: 5, missing: 7, unnamed: 2, said: 'sure' })
  expect(ids(sets[1].back).toSorted()).toEqual([...OLD_COMMON, ...OLD_ONE].toSorted())
  expect(ids(sets[0].back)).toEqual(OLD_ONE.toReversed())
})

it('knows by how many it was wrong once the log told the places, but never which ones', () => {
  const who = { ...FULL_WHO, rooms: { 2: said(5) }, setPlaces: 24 }
  const { sets, isRead } = setsNow(setPath(FULL_BUILD, FULL_TREE, who)!, FULL_BUILD, who)
  expect(isRead).toBe(true)
  expect(sets[1]).toMatchObject({ has: 19, of: 24, off: 2, unnamed: 2 })
  expect(lookAt({ 2: said(5) }).sets[1].off).toBeNull()
  const told = JSON.stringify(setsNowSaid(FULL_BUILD, FULL_TREE, who))
  expect(told).toContain('the game has 19 in it and the app supposed 17: 2 that the app takes for')
  expect(told).toContain("read in the game's log")
  // With fewer places than the number they typed, the number cannot be.
  const few = { ...who, setPlaces: 20, rooms: { 2: said(21) } }
  expect(setPath(FULL_BUILD, FULL_TREE, few)!.rooms).toEqual([null, null])
})

it('goes along with each point, and says it only supposes in which set it went', () => {
  const one = lookAt({ 2: said(5, { put: [NEW_TWO[0]!] }) }, [...FULL_WHO.taken, NEW_TWO[0]!])
  expect(one.sets[1]).toMatchObject({ open: 4, said: 'unsure' })
  expect(one.inTwo).toHaveLength(4)
  const back = lookAt({ 2: said(5, { back: [TWO.at(-1)!] }) }, FULL_WHO.taken.slice(0, -1))
  expect(back.sets[1]).toMatchObject({ open: 6, said: 'unsure' })
  // Below none it says nothing anymore, and the app counts by itself again.
  const wrong = lookAt({ 2: said(0, { put: [NEW_TWO[0]!] }) }, [...FULL_WHO.taken, NEW_TWO[0]!])
  expect(wrong.sets[1]).toMatchObject({ has: 18, open: 6, said: null })
})

it('gives the conversation the same numbers, the reason and the order', () => {
  const alone = JSON.stringify(setsNowSaid(FULL_BUILD, FULL_TREE, FULL_WHO))
  expect(alone).toContain('"points":"24 of 24","howKnown":"supposed')
  expect(alone).toContain('"points":"17 of 24"')
  expect(alone).toContain('it is full of points the stage does not use')
  expect(alone).toContain('Point 503 (503, set 1)","Point 502 (502, set 1)')
  expect(alone).toContain('0 in set 1 and 7 in set 2 are already paid')
  const told = JSON.stringify(
    setsNowSaid(FULL_BUILD, FULL_TREE, { ...FULL_WHO, rooms: { 2: said(5) } })
  )
  expect(told).toContain('"points":"19 of 24","howKnown":"the player read in the game')
  expect(told).toContain('it takes 5 of the 7 still asked: the game has 2 more points')
  expect(told).toContain('0 in set 1 and 5 in set 2 are already paid')
})

it('says nothing of a build without points of one set', () => {
  const [first] = FULL_BUILD.sets.trees
  const plain = {
    ...FULL_BUILD,
    sets: { ...FULL_BUILD.sets, trees: [{ ...first!, weaponSet1Nodes: [], weaponSet2Nodes: [] }] }
  } as Poe2Build
  expect(setPath(plain, FULL_TREE, { ...FULL_WHO, rooms: { 2: said(5) } })).toBeNull()
  expect(setsNowSaid(plain, FULL_TREE, { ...FULL_WHO, rooms: { 2: said(5) } })).toEqual({})
})

it('leaves no point loose nor goes over a set, in any tree and with any number', () => {
  let given = 0
  for (let seed = 1; seed <= 150; seed += 1) {
    const roll = dice(seed)
    const tree = ofNow(anyTree(roll))
    const [first, second] = [anyPlaced(tree, roll, 30), anyPlaced(tree, roll, 30)]
    const build = guideOf([1, first], [21, second])
    const rooms = { 1: said(roll(6)), 2: said(roll(6)) }
    const who = { level: 90, taken: [...first.keys()], rooms }
    const path = setPath(build, tree, { ...who, stage: 1 })
    if (!path) {
      continue
    }
    const put1 = path.steps.flatMap((step) => step.put)
    for (const set of [1, 2] as const) {
      const room = path.rooms[set - 1]
      expect(put1.filter((one) => one.set === set).length).toBeLessThanOrEqual(room?.open ?? 24)
    }
    const before = standing(tree, path.placed, path.ground.starts)
    for (const { back } of setsNow(path, build, who).sets) {
      let now: Placed = path.placed
      for (const one of back) {
        now = without(now, one)
        // Where a point is supposed may already be loose: none that stood may fall.
        expect(standing(tree, now, path.ground.starts).loose.filter(before.has)).toEqual([])
        given += 1
      }
    }
  }
  expect(given).toBeGreaterThan(100)
})
