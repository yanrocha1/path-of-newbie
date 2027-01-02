import { expect, it } from 'vitest'
import {
  marksIn,
  NO_MARKS,
  withAllTaken,
  withMark,
  withoutAllTaken,
  type LevelingMarks,
  type LevelingPlan
} from '../../../shared/poe2/leveling'
import { planOf, pointsIn, readsGame } from './guide-from-files.test-support'
import { pretendGuide } from './leveling-pretend.test-support'

readsGame()

const nodes = (count: number): number[] => Array.from({ length: count }, (_, at) => 90101 + at)
const guide = () =>
  pretendGuide([
    { title: 'Level 1-64', nodes: nodes(80), gems: [['Contagion']] },
    { title: 'Level 65-100', nodes: nodes(115), gems: [['Contagion']] }
  ]).build
const withPoints = (count: number) => ({ taken: new Set(nodes(count)) })
const everything = (plan: LevelingPlan) => plan.acts.flatMap(({ steps }) => steps)
/** All but the points and what nobody can know done. */
const restDone = (level: number): LevelingMarks => ({
  ...NO_MARKS,
  steps: Object.fromEntries(
    everything(planOf(guide(), level))
      .filter(({ id, kind }) => kind !== 'points' && !id.includes('ponto'))
      .map(({ id }) => [id, true])
  )
})

it('says a point nobody knows of beside the next step, and never as it', () => {
  const plan = planOf(guide(), 40, NO_MARKS, withPoints(39))
  expect(plan.spare).toMatch(/^points\/maybe\//)
  expect(plan.next).not.toBeNull()
  expect(plan.next).not.toBe(plan.spare)
  const alone = planOf(guide(), 40, restDone(40), withPoints(39))
  expect(alone.next).toBeNull()
  expect(alone.spare).toMatch(/^points\/maybe\//)
  // Marked, it is not said again.
  const step = everything(alone).find(({ id }) => id === alone.spare)!
  const marked = planOf(guide(), 40, withMark(restDone(40), step, true), withPoints(39))
  expect(marked).not.toHaveProperty('spare')
})

it('goes on saying it after the campaign, and one no holds until something new is known', () => {
  const at = (level: number, count: number, marks = NO_MARKS) =>
    planOf(guide(), level, marks, withPoints(count))
  for (const [level, count] of [
    [64, 63],
    [65, 70],
    [80, 81],
    [100, 101]
  ] as const) {
    const plan = at(level, count)
    const spare = everything(plan).find(({ id }) => id === plan.spare)
    expect(spare, `at ${level}`).toMatchObject({ kind: 'points', take: 1, isMaybe: true })
    expect(plan.next).not.toBe(plan.spare)
  }
  const plan = at(66, 71)
  const no = withMark(
    NO_MARKS,
    everything(plan).find(({ id }) => id === plan.spare)!,
    true
  )
  // Each level gives one, and it is spent.
  for (let level = 66; level <= 100; level += 1) {
    expect(at(level, level + 5, no), `at ${level}`).not.toHaveProperty('spare')
  }
  // Two more spent than the levels give, or a bonus they mark, say that there may be another.
  expect(at(70, 77, no)).toHaveProperty('spare')
  const marked = { ...no, steps: { ...no.steps, 'bonus/a6-pontos-2': true } }
  expect(at(70, 75, marked)).toHaveProperty('spare')
  // One that is surely there is still the next step.
  expect(pointsIn(at(80, 78)).find(({ state }) => state === 'now')).toMatchObject({ take: 1 })
})

it('holds a no during the campaign until another bonus of points may be there', () => {
  const { build } = pretendGuide([
    { title: 'Campaign 1-64', nodes: nodes(70), gems: [['Contagion']] },
    { title: 'Mapping 65-100', nodes: nodes(110), gems: [['Contagion']] }
  ])
  const at = (level: number, count: number, marks: LevelingMarks, rewards: string[] = []) =>
    planOf(build, level, marks, { ...withPoints(count), rewards: new Set(rewards) })
  const refused = (plan: LevelingPlan, marks: LevelingMarks) =>
    withMark(
      marks,
      everything(plan).find(({ id }) => id === plan.spare)!,
      true
    )
  // The first of the four until this level was skipped, and each new point is spent.
  const no = refused(at(30, 35, NO_MARKS), NO_MARKS)
  expect(at(30, 35, no)).not.toHaveProperty('spare')
  expect(at(31, 36, no)).not.toHaveProperty('spare')
  // Seen doing one, or with one marked.
  expect(at(31, 36, no, ['a1-pontos-2'])).toHaveProperty('spare')
  const marked = { ...no, steps: { ...no.steps, 'bonus/a1-pontos-2': true } }
  expect(at(31, 36, marked)).toHaveProperty('spare')
  // The one of level 28 done late, and then the one of level 34.
  expect(at(32, 37, no)).toHaveProperty('spare')
  const later = refused(at(32, 37, no), no)
  expect(at(33, 38, later)).not.toHaveProperty('spare')
  expect(at(34, 39, later)).toHaveProperty('spare')
})

it('says until which level the points of a phase come, with none read from the game', () => {
  const { build } = pretendGuide([
    { title: 'Level 1-64', nodes: nodes(80), gems: [['Contagion']] },
    { title: 'Level 65-100', nodes: nodes(110).slice(10), gems: [['Contagion']] }
  ])
  const inMaps = (plan: LevelingPlan) =>
    pointsIn(plan)
      .filter(({ act }) => act === 7)
      .map(({ level, isSpread }) => [level, isSpread])
  const alone = inMaps(planOf(build, 66))
  expect(alone[0]).toEqual([65, undefined])
  // A hundred points: 76 of the levels and 24 of the campaign.
  expect(alone.at(-1)).toEqual([77, true])
})

it('marks the points that only the next levels give, a few at a time', () => {
  const points = pointsIn(planOf(guide(), 79, NO_MARKS, withPoints(80)))
  const spread = points.filter(({ isSpread }) => isSpread)
  expect(spread.map(({ id }) => id.endsWith('/rest'))).toEqual([true])
  expect(spread[0]!.level).toBeGreaterThan(79)
})

it('takes the yes for all the bonuses back, and nothing the person said by themselves', () => {
  const before = { ...NO_MARKS, steps: { 'bonus/a1-vida': true, 'bonus/a1-frio': false } }
  const yes = withAllTaken(before, 40, true)
  expect(yes.steps).toMatchObject({ 'bonus/a1-pontos-1': true, 'bonus/a1-frio': false })
  expect(marksIn(JSON.parse(JSON.stringify(yes)))).toEqual(yes)
  expect(withoutAllTaken(yes)).toEqual(before)
  // What they changed since then stays.
  const since = {
    ...yes,
    steps: { ...yes.steps, 'bonus/a1-spirit': false },
    options: { 'bonus/a2-charm-bonus': 'stun' }
  }
  expect(withoutAllTaken(since).steps).toEqual({ ...before.steps, 'bonus/a1-spirit': false })
  expect(planOf(guide(), 40, yes, withPoints(39))).toMatchObject({ saidAll: true })
  expect(planOf(guide(), 40, yes, withPoints(39))).not.toHaveProperty('asks')
  expect(planOf(guide(), 41, yes, withPoints(39))).not.toHaveProperty('saidAll')
  expect(planOf(guide(), 40, withoutAllTaken(yes), withPoints(39))).toMatchObject({ asks: true })
  // A no marks nothing, and has nothing to take back.
  expect(withAllTaken(NO_MARKS, 40, false, 4)).toEqual({ ...NO_MARKS, asked: true, notAll: 4 })
})

it('leaves what the person marked again by themselves when the yes is taken back', () => {
  const yes = withAllTaken(NO_MARKS, 40, true)
  const id = 'bonus/a1-pontos-1'
  const step = everything(planOf(guide(), 40)).find((one) => one.id === id)!
  const again = withMark(withMark(yes, step, false), step, true)
  expect(marksIn(JSON.parse(JSON.stringify(again)))).toEqual(again)
  expect(withoutAllTaken(again).steps).toEqual({ [id]: true })
})

it('never sends to an ascension many levels ahead when the log lacks lines', () => {
  const build = guide()
  const next = (level: number, act: 2 | 3 | 7) => {
    const isLate = ({ id }: { id: string }): boolean => id.startsWith('ascendancy/')
    const steps = everything(planOf(build, level)).filter((step) => !isLate(step))
    const marks = { ...NO_MARKS, steps: Object.fromEntries(steps.map(({ id }) => [id, true])) }
    return planOf(build, level, marks, { act, actNow: act }).next
  }
  expect(next(8, 2)).toBeNull()
  expect(next(8, 7)).toBeNull()
  // Near enough to go, it is the next step.
  expect(next(19, 2)).toBe('ascendancy/2')
  expect(next(70, 7)).toMatch(/^ascendancy\//)
})
