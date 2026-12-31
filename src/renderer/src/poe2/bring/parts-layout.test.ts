import { expect, it } from 'vitest'
import { layOut, notHereYet, type Poe2BroughtBuild } from '../../../../shared/poe2/build'
import { partRanges } from './parts-ranges'

let at = 0
const file = (
  name: string,
  nameLevel: number | null,
  lastLevel: number | null = null,
  more: Partial<Poe2BroughtBuild> = {}
): Poe2BroughtBuild => {
  at += 1
  return {
    id: `${name} ${at}`,
    at,
    name,
    file: name,
    guide: '',
    site: '',
    gems: 3,
    className: 'Witch',
    ascendancy: null,
    points: (nameLevel ?? 60) + 10,
    fileLevel: null,
    nameLevel,
    lastLevel,
    ...more
  }
}
const NONE = { said: {}, picked: [] }
const SEVEN = [
  file('one', 1, 15),
  file('two', 16, 30),
  file('three', 31, 45),
  file('four', 46, 60),
  file('five', 61, 75),
  file('six', 76, 90),
  file('seven', 91, 100)
]
const shown = (tray: readonly Poe2BroughtBuild[], talk: Parameters<typeof layOut>[1] = NONE) =>
  partRanges(layOut(tray, talk).parts.filter(({ used }) => used)).map(
    ({ part, from, to }) => `${part?.name ?? '-'} ${from}-${to}`
  )

it('puts one, four and seven phases in order, whatever order they come in', () => {
  expect(shown([file('all', 1)])).toEqual(['all 1-100'])
  const four = [SEVEN[3]!, SEVEN[0]!, SEVEN[2]!, SEVEN[1]!]
  expect(shown(four)).toEqual(['one 1-15', 'two 16-30', 'three 31-45', 'four 46-60', '- 61-100'])
  expect(shown(SEVEN.toReversed())).toEqual([
    'one 1-15',
    'two 16-30',
    'three 31-45',
    'four 46-60',
    'five 61-75',
    'six 76-90',
    'seven 91-100'
  ])
})

it('shows what is missing in the middle', () => {
  expect(shown(SEVEN.filter(({ name }) => name !== 'four' && name !== 'five'))).toContain('- 46-75')
})

it('uses the newest of a phase that came twice, or the one the person says', () => {
  const [old, now] = [file('two', 16, 30), file('two', 16, 30)]
  const tray = [now, SEVEN[0]!, old]
  const used = (picked: string[]) =>
    layOut(tray, { said: {}, picked }).parts.filter((one) => !one.used)
  expect(used([])).toMatchObject([{ id: old.id, beside: 'again' }])
  expect(used([old.id])).toMatchObject([{ id: now.id, beside: 'again' }])
})

it('leaves another class out of the build, until the person says it is theirs', () => {
  const slam = file('slam', 40, null, { className: 'Warrior' })
  const tray = [...SEVEN.slice(0, 3), slam]
  expect(layOut(tray, NONE).others).toEqual([slam])
  expect(shown(tray, { said: {}, picked: [slam.id] })).toEqual(['- 1-39', 'slam 40-100'])
})

it('goes by the level the person gives', () => {
  const [one, two] = [file('one', 1), file('two', 40)]
  expect(shown([one, two], { said: { [one.id]: 60 }, picked: [] })).toEqual([
    '- 1-39',
    'two 40-59',
    'one 60-100'
  ])
})

it('says which phases of the guide did not come, each file answering for one', () => {
  const tray = [file('Meu guia - Early Maps', 60), file('Campaign', 1)]
  expect(notHereYet(['Campaign', 'Early Maps', 'Maps', 'Endgame'], tray)).toEqual({
    missing: ['Maps', 'Endgame'],
    unknown: []
  })
})

it('tells a file whose name is not in the list, which may be any that seems to be missing', () => {
  const odd = file('Lich v3', 60)
  // The button says the level too, and a second copy is no file out of the list.
  const tray = [file('Campaign', 1), file('Campaign', 1), odd]
  expect(notHereYet(['Campaign Lv. 1', 'Endgame'], tray)).toEqual({
    missing: ['Endgame'],
    unknown: [odd]
  })
})
