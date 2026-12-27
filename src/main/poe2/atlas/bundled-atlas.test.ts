import path from 'node:path'
import { expect, it } from 'vitest'
import { art } from '../../../renderer/src/poe2/assets/game-art/index.json'
import { atlasWithin, connectedPoints, type AtlasPackage } from '../../../shared/poe2/atlas'
import { readBundledAtlas } from './bundled-atlas'

const FOLDER = path.resolve(import.meta.dirname, '../../../../resources/poe2-atlas')
/** Bosses, people and places of the game's own texts, in both languages. */
const SECRETS =
  /Atziri|Vruun|Xesht|Ailith|Xipocado|Kurgal|Amanamu|Ulaman|Faridun|Ezomy|Vaal\b|Burning Monolith|Monólito|Gateway|Portal|Enigma|Pinnacle|chefe supremo|Precurs|Abyssal Wounds|Feridas Abissais|Sagrados|Citadel|Cidadela/i

it('reads the same trees in both languages, every point within reach of a start', async () => {
  const atlas = await readBundledAtlas(FOLDER)
  const [en, pt] = [atlas!.en, atlas!.pt].map((one) => atlasWithin(one, true))
  expect(en).toHaveLength(7)
  for (const [index, tree] of en!.entries()) {
    const ids = Object.values(tree.nodes).map(({ id }) => id)
    expect(connectedPoints(tree, ids).length + tree.starts.length).toBe(ids.length)
    expect(Object.keys(pt![index]!.nodes)).toEqual(Object.keys(tree.nodes))
    expect(tree.pointsUnknown).toBe(true)
  }
})

it('has a drawing for every point and tree, and hides the two portraits with their names', async () => {
  const { en } = (await readBundledAtlas(FOLDER))!
  const undrawn = (spoilers: boolean): string[] =>
    atlasWithin(en, spoilers).flatMap(({ id, icon, starts, nodes }) => [
      ...(icon && `emblem/${icon}` in art ? [] : [id]),
      ...Object.values(nodes)
        .filter((node) => !starts.includes(node.id) && !(`atlas/${node.icon}` in art))
        .map((node) => `${id} ${node.id} ${node.name}`)
    ])
  expect(undrawn(true)).toEqual([])
  expect(undrawn(false)).toEqual(['tree-5 33248 ', 'tree-7 1126 '])
})

it('names no boss, person or place while spoilers are off', async () => {
  const atlas = await readBundledAtlas(FOLDER)
  for (const one of [atlas!.en, atlas!.pt]) {
    expect(JSON.stringify(atlasWithin(one, true))).toMatch(SECRETS)
    const shown = atlasWithin(one, false).map(({ id, name, nodes }) => ({ id, name, nodes }))
    expect(JSON.stringify(shown)).not.toMatch(SECRETS)
  }
})

it('gives every choice point its options, the same in both languages, and nothing to the others', async () => {
  const { en, pt } = (await readBundledAtlas(FOLDER))!
  const points = en.trees.flatMap(({ nodes }) => Object.values(nodes))
  expect(points.filter(({ point }) => point === 'choice')).toHaveLength(48)
  expect(
    points.filter(({ point, options }) => (point === 'choice') !== options.length > 1)
  ).toEqual([])
  const facts = (atlas: AtlasPackage) =>
    atlas.trees.flatMap(({ nodes }) =>
      Object.values(nodes).map(({ id, log, point, options, requires }) => {
        const said = options.map((one) => [
          one.id,
          one.name.safe,
          one.effects.map(({ safe }) => safe)
        ])
        return { id, log, point, said, requires: requires?.safe ?? !requires?.neutral }
      })
    )
  expect(facts(pt)).toEqual(facts(en))
  const dowsing = pt.trees[0]!.nodes[63810]!
  expect(dowsing.log).toBe('WhiteEssencesMultichoice_')
  expect(dowsing.options.map(({ id }) => id)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8'])
  expect(en.trees[0]!.nodes[16758]!.options[2]!.name.text).toBe(
    '15% increased Rarity of Items found'
  )
})

it('knows each point by one id of the log, and hands it to no screen', async () => {
  const { en } = (await readBundledAtlas(FOLDER))!
  const logs = en.trees.flatMap(({ nodes }) => Object.values(nodes).map(({ log }) => log))
  expect(logs).toHaveLength(281)
  expect(new Set(logs.filter(Boolean)).size).toBe(281)
  expect(JSON.stringify(atlasWithin(en, true))).not.toContain('Multichoice')
})
