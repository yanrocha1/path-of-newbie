import { expect, it } from 'vitest'
import { withoutCampaignNames } from '../../../../shared/poe2/leveling'
import english from '../../../../shared/poe2/leveling/spoiler-names.json'
import portuguese from '../game-tip/data/pt.json'

const { names } = portuguese as { names: Record<string, Record<string, string>> }
const HIDDEN = new Set([...english.areas, ...english.people, ...english.quests])

it('hides every name of the campaign the app has in Portuguese', () => {
  const said = Object.values(names).flatMap((kind) =>
    Object.entries(kind).flatMap(([name, translated]) => (HIDDEN.has(name) ? [translated] : []))
  )
  expect(said.length).toBeGreaterThan(10)
  expect(said.filter((name) => withoutCampaignNames(`depois de ${name}.`).includes(name))).toEqual(
    []
  )
  expect(withoutCampaignNames('Depois do Conde Geonor, pegue o núcleo flamejante')).toBe(
    'Depois do Conde [spoiler], pegue o [spoiler]'
  )
})

it('leaves the Portuguese names of pieces and gems as they are', () => {
  const pieces = ['bases', 'uniques', 'gems'].flatMap((kind) => Object.values(names[kind]!))
  expect(pieces.length).toBeGreaterThan(3000)
  expect(pieces.filter((name) => withoutCampaignNames(name) !== name)).toEqual([])
})
