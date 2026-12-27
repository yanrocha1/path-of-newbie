import path from 'node:path'
import { expect, it } from 'vitest'
import { art } from '../../../renderer/src/poe2/assets/game-art/index.json'
import { atlasWithin, connectedPoints } from '../../../shared/poe2/atlas'
import { readBundledAtlas } from './bundled-atlas'

const FOLDER = path.resolve(import.meta.dirname, '../../../../resources/poe2-atlas')
/** Bosses, people and places of the game's own texts, in both languages. */
const SECRETS = /Atziri|Vruun|Xesht|Ailith|Xipocado|Kurgal|Amanamu|Ulaman|Faridun|Ezomy|Vaal\b/i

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
