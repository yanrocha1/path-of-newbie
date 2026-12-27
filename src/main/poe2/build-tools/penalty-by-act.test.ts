import { expect, it } from 'vitest'
import type { LiveState } from '../../../shared/poe2/live'
import { plannerGameDataReader } from '../build/planner-game-data'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { pretendGuide } from '../leveling/leveling-pretend.test-support'
import { PRETEND_POINTS } from '../live/live-pretend.test-support'
import { ownOf } from '../live/shown-character'
import { newBuildXml } from './new-build'
import { wholePerson } from './whole-person'

const { pobRoot } = getPobEngineResourcePaths()
const readGame = plannerGameDataReader(pobRoot)
const penaltyIn = (xml: string): number =>
  Number(/name="resistancePenalty" number="(-?\d+)"/.exec(xml)?.[1])

type Campaign = NonNullable<LiveState['campaign']>
async function personAt(level: number, campaign?: Pick<Campaign, 'act' | 'area'>) {
  const character = { level, taken: [] } as unknown as LiveState['character']
  const state = {
    character,
    className: 'witch',
    ...(campaign && { campaign: { ...campaign, actNow: campaign.act, rewards: [] } })
  } as LiveState
  const own = ownOf(state, PRETEND_POINTS)!
  const saved = pretendGuide([{ title: 'Endgame', nodes: [], gems: [['Spark']] }])
  const stage = { spec: 1, itemSet: 1, skillSet: 1, configSet: 1 } as Parameters<
    typeof wholePerson
  >[0]['stage']
  const { xml, isPenaltyUnknown } = wholePerson(
    { own: { ...own, pieces: [] }, saved, stage, buildName: 'x' },
    await readGame(),
    true
  )
  return [penaltyIn(xml), isPenaltyUnknown]
}

it('takes the penalty of the area of the person, and changes nothing before and after the campaign', async () => {
  expect(await personAt(20, { act: 2, area: 21 })).toEqual([-10, false])
  expect(await personAt(47, { act: 4, area: 46 })).toEqual([-30, false])
  expect(await personAt(60, { act: 5, area: 59 })).toEqual([-40, false])
  expect(await personAt(66, { act: 7, area: 65 })).toEqual([-60, false])
  // As in 0.5: nobody told where they are.
  expect(await personAt(47)).toEqual([-60, true])
  expect(await personAt(47, { act: 1, area: 9 })).toEqual([-60, true])
  expect(await personAt(5, { act: 1, area: 4 })).toEqual([0, false])
  expect(await personAt(90, { act: 5, area: 59 })).toEqual([-60, false])
})

it('begins an empty build with the penalty of its level', async () => {
  const sources = { game: await readGame(), supports: new Map() }
  const at = (level: number): number =>
    penaltyIn(newBuildXml(sources, { class: 'Witch', main_skill: 'Spark', level }).xml)
  expect([1, 15, 16, 33, 45, 54, 60, 65, 100].map(at)).toEqual([
    0, 0, -10, -20, -30, -40, -50, -60, -60
  ])
})
