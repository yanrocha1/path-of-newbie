import { expect, it } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import { pretendLog, PRETEND_POINTS } from './live-pretend.test-support'
import { readLogLines, type LogEvent } from './log-lines'
import { rebuildCharacters } from './rebuild-characters'
import type { Rebuilt } from './rebuilt'
import { gainsIn } from './set-gains'
import { shownPart } from './shown-character'

/** The level each point went in at says in which set of weapons it is supposed to be: wrong, the app
 *  would tell somebody to spend gold for nothing. */
const BUILD = {
  source: { kind: 'file', importedAt: '' },
  character: { level: 1 },
  sets: {
    trees: [
      { index: 1, title: '', nodes: [101, 102], weaponSet1Nodes: [102], weaponSet2Nodes: [] }
    ],
    items: [],
    skills: [],
    configs: [],
    activeTreeIndex: 1
  }
} as unknown as Poe2Build

const read = (text: string): Rebuilt => {
  const events = readLogLines(text, (name) => `id-${name}`).filter(
    (event): event is LogEvent =>
      event.kind !== 'odd' && event.kind !== 'death' && event.kind !== 'area'
  )
  const answers = { characters: {}, owners: {} }
  return rebuildCharacters(events, PRETEND_POINTS, answers, [], [], [], gainsIn(text))
}
const shown = (now: Rebuilt) => shownPart(now, PRETEND_POINTS, {}, BUILD).character
const ana = () => pretendLog().opened().entered().level('Ana', 'Witch', 2).take('w1')

it('keeps the level each point went in at, with what was given back since', () => {
  const log = ana().level('Ana', 'Witch', 3).take('w2').level('Ana', 'Witch', 4).take('w3', 'w4')
  expect(shown(read(log.text()))?.enteredAt).toEqual({ 101: 2, 102: 3, 103: 4, 104: 4 })
  log.level('Ana', 'Witch', 5).giveBack('w4').level('Ana', 'Witch', 6).take('w4')
  expect(shown(read(log.text()))?.enteredAt).toEqual({ 101: 2, 102: 3, 103: 4, 104: 6 })
  // Another attribute in the same point: given back and taken in a row, or only taken again.
  log.giveBack('w4', 'w3').take('w3', 'w4').level('Ana', 'Witch', 7).take('w3')
  expect(shown(read(log.text()))?.enteredAt).toEqual({ 101: 2, 102: 3, 103: 4, 104: 6 })
})

it('takes a point told twice as of its new level once it is given back and put again', () => {
  const log = ana().level('Ana', 'Witch', 3).take('w2', 'w2')
  expect(shown(read(log.text()))?.enteredAt).toEqual({ 101: 2, 102: 3 })
  // One of the two came out: the other may still be there, since the first.
  log.level('Ana', 'Witch', 8).giveBack('w2')
  expect(shown(read(log.text()))?.enteredAt).toEqual({ 101: 2, 102: 3 })
  log.take('w2')
  expect(shown(read(log.text()))?.enteredAt).toEqual({ 101: 2, 102: 8 })
})

it('keeps the places of the sets with a piece of the points missing, if each level was told', () => {
  const gap = (...levels: readonly number[]): string => {
    const log = ana().given(2)
    levels.forEach((level) => log.level('Ana', 'Witch', level))
    return log.take('w3').giveBack('w2').text()
  }
  const [whole, cut] = [read(gap(3, 4, 5, 6, 7, 8, 9)), read(gap(3, 9))]
  expect([whole, cut].map(({ characters }) => characters[0]?.missing)).toEqual(['middle', 'middle'])
  expect(shown(whole)?.setPlaces).toBe(2)
  expect(shown(cut)?.setPlaces).toBeUndefined()
})

it('says both sets are full only when even all the points of the levels need that', () => {
  const now = read(ana().given(2).text())
  const holding = (count: number) => {
    const ids = [...PRETEND_POINTS.byId.values()]
      .filter((one) => !one.isReward && !one.ascendancy && !one.isAscendancyStart)
      .map(({ id }) => id)
      .filter((id) => id > 100)
      .slice(0, count)
    expect(ids).toHaveLength(count)
    return { ...now, characters: now.characters.map((one) => ({ ...one, taken: ids })) }
  }
  // One of the levels and the 24 of the campaign: two more need both places of each set.
  expect(shown(holding(27))?.setsFull).toBe(true)
  expect(shown(holding(26))?.setsFull).toBeUndefined()
})
