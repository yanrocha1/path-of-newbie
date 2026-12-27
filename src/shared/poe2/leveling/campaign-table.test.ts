import { readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'
import { actOfLevel, CAMPAIGN, penaltyOfArea } from './campaign-table'
import { campaignNameIn } from './spoiler-names'

type Researched = {
  readonly recompensas: readonly {
    readonly id: string
    readonly ato: number
    readonly noPob: number | null
    readonly stringId: string | null
    readonly spoiler: { readonly area: string; readonly alvo: string }
  }[]
  readonly areas: readonly { readonly nomeSpoiler: string }[]
}
const researched = JSON.parse(
  readFileSync(
    path.resolve(import.meta.dirname, '../../../../docs/path-of-newbie/campanha.json'),
    'utf8'
  )
) as Researched

/** Everything of the table but what is in a field named `spoiler`. */
function shownTexts(value: unknown): string[] {
  if (typeof value === 'string') {
    return [value]
  }
  return typeof value === 'object' && value !== null
    ? Object.entries(value).flatMap(([key, one]) =>
        key === 'spoiler' || key === 'logId' ? [] : shownTexts(one)
      )
    : []
}

it('never says an area, a boss or a quest outside the spoiler', () => {
  const shown = shownTexts(CAMPAIGN)
  expect(shown.length).toBeGreaterThan(100)
  expect(shown.filter((text) => campaignNameIn(text) !== null)).toEqual([])
})

it('knows every name the research found', () => {
  const names = [
    ...researched.areas.map(({ nomeSpoiler }) => nomeSpoiler),
    ...researched.recompensas.filter(({ ato }) => ato < 7).map(({ spoiler }) => spoiler.area),
    ...researched.recompensas.map(({ spoiler }) => spoiler.alvo)
  ]
  expect(names.filter((name) => campaignNameIn(`go to ${name}, now`) === null)).toEqual([])
  expect(campaignNameIn('mate a doryani, royal thaumaturge')).not.toBeNull()
  expect(campaignNameIn("Use Garukhan's Resolve", ["Garukhan's Resolve"])).toBeNull()
  expect(campaignNameIn('Na beira do Ato 2, pegue vida e resistência')).toBeNull()
})

it('has every reward of the research and its sums', () => {
  expect(CAMPAIGN.rewards.map(({ id, act, node, logId }) => [id, act, node, logId])).toEqual(
    researched.recompensas.map(({ id, ato, noPob, stringId }) => [id, ato, noPob, stringId])
  )
  const sum = (of: 'points' | 'spirit' | 'fire' | 'cold' | 'lightning', acts: number): number =>
    CAMPAIGN.rewards
      .filter(({ act }) => act <= acts)
      .reduce((all, { gives }) => all + (gives[of] ?? 0), 0)
  expect([sum('points', 6), sum('spirit', 6), sum('fire', 6)]).toEqual([24, 100, 10])
  expect([sum('cold', 6), sum('lightning', 6), sum('points', 7)]).toEqual([10, 10, 25])
})

it('takes from the resistances what the area does, and tells the act of a level', () => {
  expect([1, 15, 16, 32, 33, 44, 45, 53, 54, 59, 60, 64, 65, 82].map(penaltyOfArea)).toEqual([
    0, 0, 10, 10, 20, 20, 30, 30, 40, 40, 50, 50, 60, 60
  ])
  expect([1, 14, 15, 31, 45, 53, 60, 65, 100].map(actOfLevel)).toEqual([1, 1, 2, 3, 4, 5, 6, 7, 7])
})
