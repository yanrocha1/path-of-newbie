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
  expect(plan.spare).toMatch(/\/maybe$/)
  expect(plan.next).not.toBeNull()
  expect(plan.next).not.toBe(plan.spare)
  const alone = planOf(guide(), 40, restDone(40), withPoints(39))
  expect(alone.next).toBeNull()
  expect(alone.spare).toMatch(/\/maybe$/)
  // Marked, it is not said again.
  const step = everything(alone).find(({ id }) => id === alone.spare)!
  const marked = planOf(guide(), 40, withMark(restDone(40), step, true), withPoints(39))
  expect(marked).not.toHaveProperty('spare')
})

it('says no uncertain point from level 65 on', () => {
  const at = (level: number, count: number) => planOf(guide(), level, NO_MARKS, withPoints(count))
  expect(at(64, 63)).toHaveProperty('spare')
  for (const level of [65, 72, 80]) {
    // Every level spent, and any of the bonuses may be missing.
    const plan = at(level, level - 1)
    expect(plan).not.toHaveProperty('spare')
    expect(pointsIn(plan).filter(({ isMaybe }) => isMaybe)).toEqual([])
  }
  // One that is surely there is still the next step.
  expect(pointsIn(at(80, 78)).find(({ state }) => state === 'now')).toMatchObject({ take: 1 })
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
  expect(withAllTaken(NO_MARKS, 40, false)).toEqual({ ...NO_MARKS, asked: true })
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
