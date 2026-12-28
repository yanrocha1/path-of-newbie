import { expect, it } from 'vitest'
import type { Poe2Build } from '../build'
import {
  FULL_BUILD,
  FULL_TREE,
  FULL_WHO,
  guideOf,
  NEW_ONE,
  NEW_TWO,
  ofNow,
  OLD_TWO,
  OLD_WHO,
  TO_COMMON,
  TWO
} from './full-set.test-fixture'
import { anyPlaced, anyTree, dice, node, START, treeOf } from './random-sets.test-fixture'
import { LIVE_OFF, type LiveState } from './live-state'
import { liveTold } from './live-told'
import type { SaidRoom } from './said-rooms'
import { changeTree } from './set-change'
import { setPath } from './set-path'
import { setsNow } from './sets-now'
import { setsNowSaid } from './sets-now-told'
import { asHeld, countSets, put, standing, toPut, without, type Placed } from './weapon-sets'

const said = (open: number, more: Partial<SaidRoom> = {}): SaidRoom => ({
  open,
  put: [],
  back: [],
  ...more
})

type Known = Omit<Parameters<typeof setsNowSaid>[2], 'className' | 'level' | 'taken'>
function lookAt(known: Known = {}, taken: readonly number[] = FULL_WHO.taken) {
  const who = { ...FULL_WHO, ...known, taken }
  const path = setPath(FULL_BUILD, FULL_TREE, who)!
  const now = setsNow(path, FULL_BUILD, who)
  const inTwo = path.steps
    .filter(({ stage }) => stage === path.stage)
    .flatMap((step) => step.put)
    .filter(({ set }) => set === 2)
  const told = JSON.stringify(setsNowSaid(FULL_BUILD, FULL_TREE, who))
  return { path, ...now, inTwo, told }
}
const ids = (all: readonly { id: number }[]): readonly number[] => all.map(({ id }) => id)

it('counts the same after a level that begins another stage, while nothing was spent', () => {
  const counts = { every: 85, one: 17, two: 17, points: 102 }
  for (const level of [79, 80, 83]) {
    const path = setPath(FULL_BUILD, FULL_TREE, { ...OLD_WHO, level })!
    expect(path.stage).toBe(level < 80 ? 0 : 1)
    expect(path.counts).toEqual(counts)
    expect(standing(FULL_TREE, path.placed, path.ground.starts).loose).toEqual([])
  }
  // Without the level of each point there is only the stage of now to go by.
  const now = setPath(FULL_BUILD, FULL_TREE, { ...OLD_WHO, level: 80, enteredAt: undefined })!
  expect(now.counts).not.toEqual(counts)
})

it('only asks for the number of the game while what stops a set is supposed', () => {
  const { path, sets, paid, change, told } = lookAt({ setPlaces: 24 })
  expect(path.counts).toEqual({ every: 87, one: 17, two: 19, points: 106 })
  expect(sets[0]).toMatchObject({ has: 17, of: 24, open: 7, toFree: 0, isToCheck: false })
  expect(sets[1]).toMatchObject({ has: 19, of: 24, open: 5, missing: 7 })
  expect(sets[1]).toMatchObject({ toFree: 0, isToCheck: true, back: [] })
  expect(change).not.toBeNull()
  expect(paid).toEqual([2, 0])
  expect(told).toContain('askFirst')
  expect(told).not.toMatch(/giveBackInOrder|wholeChange/)
})

it('tells what to give back once the number of the person says so, and what comes back later', () => {
  const { sets, inTwo, told } = lookAt({ rooms: { 2: said(5) }, setPlaces: 24 })
  expect(sets[1]).toMatchObject({ has: 19, of: 24, open: 5, said: 'sure', off: 0 })
  expect(sets[1]).toMatchObject({ toFree: 2, returning: 1, unnamed: 0, isToCheck: false })
  expect(ids(sets[1].back).toSorted()).toEqual([OLD_TWO, TO_COMMON])
  expect(ids(inTwo)).toEqual(NEW_TWO.slice(2, 7))
  expect(told).toContain('2 of its points have to come out')
  expect(told).toContain('"ofThoseTheStageDoesNotUse":1,"ofThoseTakenAgainLater":1')
  expect(told).toContain('wholeChangeOfTheStage')
  // With place for all of them there is nothing to give back, nor a list to follow.
  const free = lookAt({ rooms: { 2: said(7) } })
  expect(free.sets[1]).toMatchObject({ toFree: 0, isToCheck: false, back: [] })
  expect(free.told).not.toContain('askFirst')
})

it('goes by all the points of the log together when they fill both sets', () => {
  const { path, sets } = lookAt({ setPlaces: 19, setsFull: true })
  expect(path.isFull).toBe(true)
  expect(sets[1]).toMatchObject({ has: 19, of: 19, open: 0, toFree: 2, unnamed: 0, said: null })
  // More in a set than the places read: some of those were not read.
  const wrong = lookAt({ setPlaces: 18, setsFull: true })
  expect(wrong.path).toMatchObject({ places: null, isFull: false })
  expect(wrong.sets[1]).toMatchObject({ toFree: 0, isToCheck: true })
})

it('knows by how many it was wrong once the log told the places, but never which ones', () => {
  const { sets, isRead, told } = lookAt({ rooms: { 2: said(3) }, setPlaces: 24 })
  expect(isRead).toBe(true)
  expect(sets[1]).toMatchObject({ has: 21, of: 24, off: 2, toFree: 4, unnamed: 2 })
  // Only those it knows to be of that set: any other would cost gold for nothing.
  expect(ids(sets[1].back).toSorted()).toEqual([OLD_TWO, TO_COMMON])
  expect(lookAt({ rooms: { 2: said(3) } }).sets[1].off).toBeNull()
  expect(told).toContain('the game has 21 in it and the app supposed 19: 2 that the app takes for')
  expect(told).toContain('the app cannot tell 2 of them')
})

it('gives no order at all while what it supposes leaves a point loose', () => {
  const known = { enteredAt: undefined, rooms: { 2: said(5) } }
  const { sets, change, isLoose, told } = lookAt(known)
  expect(isLoose).toBe(true)
  expect(change).toBeNull()
  expect(sets[1].toFree).toBeGreaterThan(0)
  expect(sets[1]).toMatchObject({ back: [], unnamed: sets[1].toFree })
  expect(told).toContain('Give no list and no order')
  expect(told).not.toMatch(/"giveBackInOrder"|wholeChange/)
})

it('refuses a number the level cannot have, and takes any the campaign may have given', () => {
  const taken = OLD_WHO.taken.slice(0, 8)
  const roomAt = (level: number, open: number) =>
    setPath(FULL_BUILD, FULL_TREE, { level, taken, rooms: { 2: said(open) } })!.rooms[1]
  expect(roomAt(9, 24)).toBeNull()
  expect(roomAt(9, 2)).toMatchObject({ open: 2 })
  expect(roomAt(83, 24)).toMatchObject({ open: 24 })
  // With fewer places read than the number, the number cannot be.
  expect(lookAt({ setPlaces: 20, rooms: { 2: said(21) } }).path.rooms).toEqual([null, null])
})

it('goes along with each point, and says it only supposes in which set it went', () => {
  const next = NEW_TWO[2]!
  const one = lookAt({ rooms: { 2: said(5, { put: [next] }) } }, [...FULL_WHO.taken, next])
  expect(one.sets[1]).toMatchObject({ open: 4, said: 'unsure', toFree: 2 })
  expect(one.inTwo).toHaveLength(4)
  // Two given back may both be of the second set, and then all fits: it has to be looked at again.
  const gone = new Set([TWO.at(-1)!, OLD_TWO])
  const left = FULL_WHO.taken.filter((id) => !gone.has(id))
  const back = lookAt({ rooms: { 2: said(6, { back: [TO_COMMON, OLD_TWO] }) } }, left)
  expect(back.sets[1]).toMatchObject({ said: 'unsure', toFree: 0 })
  // Below none it says nothing anymore, and the app counts by itself again.
  const wrong = lookAt({ rooms: { 2: said(0, { put: [next] }) } }, [...FULL_WHO.taken, next])
  expect(wrong.sets[1]).toMatchObject({ has: 20, open: 4, said: null })
})

it('gives the conversation the same numbers', () => {
  const { told } = lookAt({ rooms: { 2: said(5) } })
  expect(told).toContain('"points":"17 of 24","howKnown":"supposed')
  expect(told).toContain('"points":"19 of 24","howKnown":"the player read in the game')
  expect(told).toContain('2 in set 1 and 0 in set 2 are already paid')
  expect(ids(lookAt().path.steps[0]!.put)).toEqual([NEW_ONE[0]])
})

it('tells of the points only what the numbers of the player leave true', () => {
  const pointsSaid = (level: number, rooms?: Known['rooms']) => {
    const character = { ...FULL_WHO, level, source: 'game-log', at: '', ...(rooms && { rooms }) }
    const state = { ...LIVE_OFF, on: true, character } as LiveState
    const facts = {
      state,
      tree: FULL_TREE,
      build: FULL_BUILD,
      whichBuild: 'build' as const,
      pieces: [],
      isWhoKnown: true,
      numbers: null
    }
    return JSON.parse(liveTold(facts)!.points)
  }
  const supposed = pointsSaid(83)
  expect(supposed).toMatchObject({ spent: 106, weaponSets: { commonPoints: 87 } })
  const told = pointsSaid(83, { 1: said(4), 2: said(2) })
  expect(told.weaponSets).toMatchObject({ set1: { points: 20 }, set2: { points: 22 } })
  expect(told.weaponSets).not.toHaveProperty('commonPoints')
  expect(told.weaponSets).not.toHaveProperty('normalPointsAllThisCosts')
  expect(told).not.toHaveProperty('spent')
  // The very numbers it supposed prove it right.
  expect(pointsSaid(83, { 1: said(7), 2: said(5) })).toMatchObject({ spent: 106 })
  // At 80 nobody has 106: with the count lost, no number of them is told.
  expect(pointsSaid(80)).not.toHaveProperty('spent')
  expect(JSON.stringify(pointsSaid(80))).not.toContain('106')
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

it('says it lost the count of a person who cannot be, until both numbers are told', () => {
  // 106 points at level 80, which gives 104 at most.
  const lost = (rooms?: Known['rooms']) => {
    const who = { ...FULL_WHO, level: 80, className: null, ...(rooms && { rooms }) }
    const path = setPath(FULL_BUILD, FULL_TREE, who)!
    const told = JSON.stringify(setsNowSaid(FULL_BUILD, FULL_TREE, who))
    return { path, told, ...setsNow(path, FULL_BUILD, who) }
  }
  for (const rooms of [undefined, { 1: said(7) }, { 2: said(5) }]) {
    const { isLost, change, paid, sets, told, path } = lost(rooms)
    expect([isLost, change, paid]).toEqual([true, null, [0, 0]])
    expect(sets.every((one) => one.toFree === 0 && one.back.length === 0)).toBe(true)
    expect(path.steps.flatMap((step) => step.put).filter(({ set }) => set !== 0)).toEqual([])
    expect(told).toContain('lost the count')
    expect(told).not.toMatch(/"giveBackInOrder|wholeChange|already paid and can/)
  }
  const { isLost, sets, paid, told } = lost({ 1: said(4), 2: said(5) })
  expect(isLost).toBe(false)
  expect(sets.map(({ has, open, said }) => [has, open, said])).toEqual([
    [20, 4, 'sure'],
    [19, 5, 'sure']
  ])
  // By these numbers set 1 has more: nothing in it is already paid, as was supposed.
  expect(paid[0]).toBe(0)
  expect(told).not.toContain('lost the count')
})

const plain = (placed: Placed): Placed => new Map([...placed.keys()].map((id) => [id, 0]))

it('leaves no point of the whole tree loose nor goes over a set, in any tree and with any number', () => {
  let [given, whole, silent, exact] = [0, 0, 0, 0]
  for (let seed = 1; seed <= 400; seed += 1) {
    const roll = dice(seed)
    const tree = ofNow(anyTree(roll))
    const [first, second] = [anyPlaced(tree, roll, 30), anyPlaced(tree, roll, 30)]
    const build = guideOf([1, first], [21, second])
    const rooms = { 1: said(roll(6)), 2: said(roll(6)) }
    const taken = [...first.keys()]
    const old = Object.fromEntries(taken.map((id) => [id, 5]))
    for (const enteredAt of [old, undefined]) {
      const who = { level: 90, taken, rooms, className: null, enteredAt }
      const path = setPath(build, tree, { ...who, stage: 1 })
      if (!path) {
        continue
      }
      const put1 = path.steps.flatMap((step) => step.put)
      for (const set of [1, 2] as const) {
        const room = path.rooms[set - 1]
        expect(put1.filter((one) => one.set === set).length).toBeLessThanOrEqual(room?.open ?? 24)
      }
      const stands = (placed: Placed): void => {
        const { starts } = path.ground
        expect(standing(tree, placed, starts).loose, `tree ${seed}`).toEqual([])
        expect(standing(tree, plain(placed), starts).loose, `tree ${seed}`).toEqual([])
      }
      const { sets, change, isLoose } = setsNow(path, build, who)
      const lacking = toPut(path.placed, asHeld(path.ground, path.placed, path.wanted[path.stage]!))
      for (const { set, toFree, back, open, unnamed } of sets) {
        const lacks = lacking.filter((one) => one.set === set).length
        expect(toFree, `tree ${seed}`).toBeLessThanOrEqual(Math.max(0, lacks - open))
        const comesBack = new Set(change?.again.map(({ id }) => id))
        const own = back.filter((one) => one.set === set && !comesBack.has(one.id))
        exact += Number(unnamed === 0 && toFree > 0)
        if (unnamed === 0) {
          expect(own.length, `tree ${seed}`).toBeLessThanOrEqual(toFree)
        }
      }
      if (isLoose) {
        expect([change, ...sets.flatMap(({ back }) => back)], `tree ${seed}`).toEqual([null])
        silent += 1
      }
      for (const { back } of sets) {
        back.reduce((now, one) => {
          const next = without(now, one)
          stands(next)
          return next
        }, path.placed)
        given += Number(back.length > 0)
      }
      const before = countSets(path.placed)
      const isInPlaces = (placed: Placed): void => {
        const { one, two } = countSets(placed)
        expect(one - before.one, `tree ${seed}`).toBeLessThanOrEqual(path.room[0])
        expect(two - before.two, `tree ${seed}`).toBeLessThanOrEqual(path.room[1])
      }
      let now = path.placed
      for (const { back, bridge } of change?.turns ?? []) {
        for (const one of back) {
          now = without(now, one)
          stands(now)
        }
        for (const one of bridge.flatMap((step) => step.put)) {
          now = put(now, one)
          stands(now)
          isInPlaces(now)
        }
      }
      isInPlaces((change?.now ?? []).flatMap((step) => step.put).reduce(put, now))
      whole += Number(change !== null)
    }
  }
  expect(given).toBeGreaterThan(100)
  expect(exact).toBeGreaterThan(50)
  expect(whole).toBeGreaterThan(200)
  expect(silent).toBeGreaterThan(50)
})

it('tells what to put first when nothing can be given back before it', () => {
  // The third hangs from the second, which goes: only by the fourth does it stay.
  const tree = treeOf([
    node(START, [2, 4], 'class-start'),
    node(2, [START, 3]),
    node(3, [2, 4]),
    node(4, [START, 3])
  ])
  const from: Placed = new Map([2, 3].map((id) => [id, 0]))
  const target: Placed = new Map([3, 4].map((id) => [id, 0]))
  const { turns } = changeTree({ tree, starts: new Set([START]) }, from, target, 1)
  const told = turns.map(({ back, bridge }) => [ids(back), ids(bridge.flatMap((step) => step.put))])
  expect(told).toEqual([
    [[], [4]],
    [[2], []]
  ])
})

it('ends, and never cuts the tree of the game, also from points supposed in the wrong set', () => {
  let loose = 0
  for (let seed = 1; seed <= 400; seed += 1) {
    const roll = dice(seed + 40_000)
    const tree = anyTree(roll)
    const starts = new Set([START])
    const drawn = anyPlaced(tree, roll, 10 + roll(25))
    const from: Placed = new Map(
      [...drawn].map(([id, set]) => [id, roll(3) === 0 ? ([0, 1, 2] as const)[roll(3)]! : set])
    )
    loose += Number(standing(tree, from, starts).loose.length > 0)
    const target = anyPlaced(tree, roll, 30)
    const { turns, now: puts, later } = changeTree({ tree, starts }, from, target, roll(3))
    let now = from
    for (const { back, bridge } of turns) {
      for (const one of back) {
        now = without(now, one)
        expect(standing(tree, plain(now), starts).loose, `tree ${seed}`).toEqual([])
      }
      now = bridge.flatMap((step) => step.put).reduce(put, now)
    }
    // Nothing to put is left out of what is told, not even before the first one given back.
    const end = [...puts, ...later].flatMap((step) => step.put).reduce(put, now)
    expect(toPut(end, asHeld({ tree, starts }, from, target)), `tree ${seed}`).toEqual([])
  }
  expect(loose).toBeGreaterThan(200)
})
