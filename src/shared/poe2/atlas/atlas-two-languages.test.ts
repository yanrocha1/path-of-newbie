import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { atlasInTwo, atlasWithin, findAtlasPoints, readAtlasPackage } from '.'

const read = (language: string) => {
  const file = readAtlasPackage(readFileSync(`resources/poe2-atlas/${language}.json`, 'utf8'))
  if (!file.ok) {
    throw new Error(language)
  }
  return file.atlas
}
const en = read('en')
const pt = read('pt-BR')
const mixed = atlasInTwo(en, pt)
const nodesOf = (atlas: typeof en, tree = 0) => atlas.trees[tree]!.nodes

it('keeps the names of the game and says what each point does in the language of the app', () => {
  expect(mixed.trees[0]!.name.text).toBe('Atlas')
  expect(nodesOf(mixed)['717']).toMatchObject({
    name: { text: 'Grass Mastery' },
    effects: [{ text: 'Seleciona um bônus em áreas de relva' }]
  })
  expect(nodesOf(mixed)['717']!.options[1]!.name.text).toBe(
    '6% de chance de as moedas superiores serem atualizadas para moedas perfeitas'
  )
  expect(atlasInTwo(en, en)).toBe(en)
})

it('never says half of a point: with a line missing in Portuguese, all of it stays in English', () => {
  const whole = (atlas: typeof en) =>
    atlas.trees.flatMap(({ nodes }) => Object.values(nodes)).find(({ id }) => id === 62860)!
  expect(whole(pt).effects).toHaveLength(1)
  expect(whole(mixed).effects).toEqual(whole(en).effects)
  for (const [at, tree] of mixed.trees.entries()) {
    for (const [id, { name, effects }] of Object.entries(tree.nodes)) {
      expect(name).toEqual(nodesOf(en, at)[id]!.name)
      expect([nodesOf(en, at)[id]!.effects, nodesOf(pt, at)[id]!.effects]).toContainEqual(effects)
    }
  }
})

it('finds a point by its name and by what it does in both languages', () => {
  const [tree] = atlasWithin(mixed, true)
  const twins = [atlasWithin(en, true)[0]!, atlasWithin(pt, true)[0]!]
  for (const asked of [
    'grass mastery',
    'dominio da relva',
    'bonus within grass',
    'bonus em areas'
  ]) {
    expect(findAtlasPoints(tree!, asked, twins).map(({ id }) => id)).toContain(717)
  }
})
