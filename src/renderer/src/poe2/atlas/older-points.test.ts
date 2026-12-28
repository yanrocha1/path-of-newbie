import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { readAtlasPointsText } from '../../../../shared/poe2/atlas/atlas-points-text'
import { withGameLines } from './atlas-from-game'
import { pointsIn } from './atlas-points'
import { bothAtlases } from './both-atlases.test-support'
import { recommendedNow } from './atlas-recommended'
import { useAtlasData } from './atlas-data'

// What each version left in the file of the points. The one of 0.9.0 was written by its own code, with
// an invented build: the points marked, the route the AI made in use, and another only offered.
const EXAMPLES = 'src/main/poe2/saved-data/examples'
const files = [
  ...readdirSync(EXAMPLES).map((version) => `${EXAMPLES}/${version}/poe2-atlas-points.json`),
  'src/renderer/src/poe2/atlas/points-of-0.9.0.json'
]
const both = bothAtlases()

it.each(files)('opens all of %s, and what the game says only adds to it', (file) => {
  const text = readFileSync(file, 'utf8')
  const { atlases, of } = pointsIn(text)!
  const written = JSON.parse(text)
  // Texts, order, options, what can be undone and the routes kept: nothing is left out or changed.
  expect(JSON.parse(JSON.stringify({ atlases, of }))).toEqual({
    atlases: written.atlases,
    of: written.of
  })
  const tree = both.en.trees[0]!
  const point = Object.values(tree.nodes).find(({ id }) => id === 63810)!.id
  for (const [id, atlas] of Object.entries(atlases)) {
    const before = atlas.trees.main!
    const at = '2026/12/27 10:00:00'
    const after = withGameLines(tree, before, [
      { who: 'ana', tree: 'main', point, taken: true, at },
      ...before.placed.map((one) => ({ who: 'ana', tree: 'main', point: one, taken: false, at }))
    ])
    expect(after.placed.slice(0, before.placed.length)).toEqual(before.placed)
    expect(after.placed).toContain(point)
    expect([after.plan, after.options, after.past.length]).toEqual([
      before.plan,
      before.options,
      before.past.length
    ])
    const saved = JSON.stringify({
      ...written,
      atlases: { ...atlases, [id]: { ...atlas, trees: { ...atlas.trees, main: after } } }
    })
    expect(pointsIn(readAtlasPointsText(saved))!.atlases[id]!.trees.main).toEqual(after)
  }
})

it('does not put the new recommended order in place of a route of 0.9.0', () => {
  useAtlasData.setState({ atlas: both.pt, both, pointsRead: true })
  const [atlas] = Object.values(pointsIn(readFileSync(files.at(-1)!, 'utf8'))!.atlases)
  const { placed, plan } = atlas!.trees.main!
  expect(placed).toEqual([43159, 56321, 23851, 1963])
  expect(plan!.parts[0]!.steps).toHaveLength(80)
  expect(plan).not.toEqual(recommendedNow())
  expect(atlas!.trees['tree-2']!.placed).toHaveLength(2)
  expect(atlas!.routes!.filter(({ offered }) => offered)).toHaveLength(1)
})
