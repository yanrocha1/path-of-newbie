import { expect, it } from 'vitest'
import {
  CAMPAIGN,
  NO_MARKS,
  withAllTaken,
  withMark,
  type LevelingMarks
} from '../../../shared/poe2/leveling'
import { planOf, readsGame } from './guide-from-files.test-support'
import { pretendGuide } from './leveling-pretend.test-support'

readsGame()

const WITH_POINTS = CAMPAIGN.rewards.flatMap(({ id, level, gives }) =>
  gives.points && level !== null ? [{ id, level, points: gives.points }] : []
)
const nodes = (count: number): number[] => Array.from({ length: count }, (_, at) => 90101 + at)
const CAMPAIGN_POINTS = 70

const LATE = 4
/** By what they do, how many levels after the table each bonus is done. */
const BONUSES = {
  'on time': () => 0,
  late: () => LATE,
  'with the first skipped': (id: string) => (id === WITH_POINTS[0]!.id ? Infinity : 0)
} as const
const LEVELS = [1, 30, 50, 70]
const CASES = LEVELS.flatMap((from) =>
  (Object.keys(BONUSES) as (keyof typeof BONUSES)[]).flatMap((bonuses) =>
    // The second tree closes before the last level, or never does.
    (from === 50 ? [110, 125] : [110]).flatMap((points) =>
      [true, false].map((saysNone) => ({ from, bonuses, points, saysNone }))
    )
  )
)

/** Somebody the game's log says no bonus of, who does all that the screen asks until level 100. */
function walkOf(
  { from, bonuses, points, saysNone }: (typeof CASES)[number],
  begins: { readonly unspent: number; readonly saysNo: boolean }
) {
  const { build } = pretendGuide([
    { title: 'Campaign 1-64', nodes: nodes(CAMPAIGN_POINTS), gems: [['Contagion']] },
    { title: 'Mapping 65-100', nodes: nodes(points), gems: [['Contagion']] }
  ])
  const wrong: string[] = []
  let marks: LevelingMarks = begins.saysNo ? withAllTaken(NO_MARKS, from, false) : NO_MARKS
  let held: number | null = null
  let refusedInMaps = 0
  for (let level = from; level <= 100; level += 1) {
    const done = WITH_POINTS.filter((one) => one.level + BONUSES[bonuses](one.id) <= level)
    const has = level - 1 + done.reduce((sum, one) => sum + one.points, 0)
    /** The first tree is whole before the second one begins: nothing to say until then. */
    const isBetween = (spent: number): boolean => level < 65 && spent >= CAMPAIGN_POINTS
    // With no point at all the app has read nothing of them yet: the first ones are not of this plan.
    held = Math.max(held ?? Math.min(has, points) - begins.unspent, Math.min(has, 1))
    for (let turn = 0; ; turn += 1) {
      const plan = planOf(build, level, marks, { taken: new Set(nodes(held)) })
      const steps = plan.acts.flatMap((act) => act.steps)
      const next = steps.find(({ id }) => id === plan.next)
      const spare = steps.find(({ id }) => id === plan.spare)
      const idle = Math.min(has, points) - held
      const tell = (what: string): void => {
        wrong.push(`${level}, ${held} of ${has}: ${what}`)
      }
      if (turn > 60) {
        tell('never ends')
        break
      }
      if (next && next.kind !== 'points') {
        marks = withMark(marks, next, true)
        continue
      }
      // Who said they have none and then did a bonus marks it, where the screen lists it.
      const justDone = steps.find(
        ({ id, state }) =>
          state === 'later' &&
          done.some((one) => id === `bonus/${one.id}` && one.level + LATE === level)
      )
      if (bonuses === 'late' && refusedInMaps > 0 && justDone) {
        marks = withMark(marks, justDone, true)
        continue
      }
      if (next?.kind === 'points') {
        if (next.isMaybe || next.take > idle) {
          tell(`asks for ${next.take}, with ${idle} to spend`)
          break
        }
        held += next.take
        continue
      }
      if (spare && idle > 0) {
        held += 1
        continue
      }
      if (held > 0 && idle > 0 && !isBetween(held)) {
        tell(`${idle} to spend and says nothing`)
      }
      if (spare && saysNone) {
        marks = withMark(marks, spare, true)
        refusedInMaps += Number(level >= 65)
        continue
      }
      break
    }
  }
  return { wrong, refusedInMaps, left: Math.min(points, 123) - held! }
}

it.each(CASES)(
  'leaves no point unsaid until level 100: from $from, bonuses $bonuses, $points points, says none $saysNone',
  (one) => {
    // The question about all the bonuses is not answered, or it is with a no.
    const begins = one.from === 1 ? [0] : [0, 9]
    for (const unspent of begins) {
      const { wrong, refusedInMaps, left } = walkOf(one, { unspent, saysNo: unspent > 0 })
      expect(wrong, `${unspent} unspent`).toEqual([])
      expect(left).toBe(one.bonuses === 'with the first skipped' && one.points === 125 ? 2 : 0)
      // One no holds in all the levels after it: only a bonus done since then asks again.
      expect(refusedInMaps).toBeLessThanOrEqual(one.bonuses === 'late' ? 3 : 1)
    }
  }
)
