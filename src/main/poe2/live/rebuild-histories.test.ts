import { beforeAll, expect, it } from 'vitest'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { inventHistory, type HistoryOf } from './live-histories.test-support'
import { loadPassivePoints, type PassivePoints } from './passive-points'
import { rebuildCharacters } from './rebuild-characters'

const SEEDS = Array.from({ length: 25 }, (_, at) => at + 1)
let points: PassivePoints
beforeAll(async () => {
  points = await loadPassivePoints(getPobEngineResourcePaths().pobRoot)
})

it.each<[string, HistoryOf]>([
  ['one', { characters: 1 }],
  ['one among other players', { characters: 1, hasStrangers: true }],
  ['three', { characters: 3 }],
  ['three of the same class', { characters: 3, isSameClass: true }],
  ['one made again with the same name', { characters: 1, isMadeAgain: true }],
  ['two made again', { characters: 2, isMadeAgain: true }]
])('never says for sure what is not so: %s', (_, of) => {
  let sure = 0
  let all = 0
  for (const seed of SEEDS) {
    const { events, truths } = inventHistory(points, seed, of)
    // Until the first point after the game is opened nobody can tell who is being played.
    let isTold = false
    for (const [at, event] of events.entries()) {
      isTold = event.kind === 'point' || (isTold && event.kind !== 'entered')
      if (!isTold || at % 5 !== 0) {
        continue
      }
      all += 1
      const { characters, current, doubt } = rebuildCharacters(events.slice(0, at + 1), points, {
        characters: {},
        owners: {}
      })
      const shown = characters.find(({ key }) => key === current)
      if (!shown || doubt || shown.missing) {
        continue
      }
      sure += 1
      const truth = truths[at]!
      const by = (a: number, b: number): number => a - b
      expect([seed, at, shown.taken.toSorted(by)]).toEqual([seed, at, [...truth.taken].sort(by)])
      expect([seed, at, shown.level ?? truth.level]).toEqual([seed, at, truth.level])
    }
  }
  expect(sure / all).toBeGreaterThan(0.9)
})

it('never gives the person the level of a friend in their group, and knows it once they say', () => {
  let asked = 0
  let said = 0
  for (const seed of SEEDS) {
    const { events, truths } = inventHistory(points, seed, { characters: 1, hasFriend: true })
    for (const at of events.keys()) {
      if (at % 5 !== 0) {
        continue
      }
      const until = events.slice(0, at + 1)
      const told = rebuildCharacters(until, points, { characters: {}, owners: {} })
      const shown = told.characters.find(({ key }) => key === told.current)
      expect([seed, at, shown?.level ?? truths[at]!.level]).toEqual([seed, at, truths[at]!.level])
      if (shown && told.doubt?.about === 'owners') {
        asked += 1
        const owners = { [told.doubt.id]: 'mine-0' }
        const after = rebuildCharacters(until, points, { characters: {}, owners })
        const mine = after.characters.find(({ key }) => key === after.current)
        said += Number(mine?.level === truths[at]!.level && after.doubt === null)
      }
    }
  }
  expect(asked).toBeGreaterThan(0)
  expect(said).toBe(asked)
})

it.each<[string, HistoryOf]>([
  ['one', { characters: 1, hasStrangers: true }],
  ['two', { characters: 2, hasStrangers: true }],
  ['two of the same class', { characters: 2, isSameClass: true, hasStrangers: true }]
])('never takes one for another when the log was erased, and seldom asks: %s', (_, of) => {
  let asked = 0
  for (const seed of SEEDS) {
    const { events, truths } = inventHistory(points, seed, of)
    const left = events.slice(60)
    const whose = new Map<string, string>()
    let characters = {}
    // Until a level and a point after the game is opened, nobody can tell who is being played.
    let isLeveled = false
    let isTold = false
    for (const [at, event] of left.entries()) {
      isLeveled = event.kind === 'level' ? isLeveled || event.who.startsWith('mine') : isLeveled
      isLeveled &&= event.kind !== 'entered'
      isTold = isLeveled && (isTold || event.kind === 'point')
      const truth = truths[60 + at]!.name
      const answers = { characters, owners: {} }
      const { current, doubt } = rebuildCharacters(left.slice(0, at + 1), points, answers)
      if (doubt?.about === 'characters') {
        asked += 1
        const right =
          doubt.options.find(({ key }) => whose.get(key) === truth) ??
          doubt.options.find(({ key }) => !whose.has(key))
        expect(right).toBeDefined()
        characters = { ...characters, [doubt.id]: right!.key }
        whose.set(right!.key, truth)
      } else if (isTold && current) {
        expect([seed, at, whose.get(current) ?? truth]).toEqual([seed, at, truth])
        whose.set(current, truth)
      }
    }
  }
  expect(asked).toBeLessThan(2 * SEEDS.length)
})
