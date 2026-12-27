import { readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'
import { listOf, readLuaTable } from './game-text/lua-data.mjs'

const ROOT = path.resolve(import.meta.dirname, '../../..')
const CURRENT = '1_0'
const app = JSON.parse(
  readFileSync(path.join(ROOT, `resources/poe2-trees/${CURRENT}.json`), 'utf8')
).nodes
const engine = readLuaTable(
  readFileSync(path.join(ROOT, `resources/pob-engine/pob/src/TreeData/${CURRENT}/tree.lua`), 'utf8')
).nodes

/** The same words: the engine breaks lines in other places and leaves the list marks out. */
const wordsOf = (stats) =>
  stats
    .join('\n')
    .replace(/\[(?:[^[\]|]*\|)?([^[\]|]*)\]/g, '$1')
    .replace(/\\n/g, ' ')
    .replace(/[•\s]+/g, ' ')
    .trim()

/** Seen one by one against the files of the game, where the official text of the app is the right one or
 *  says the same. A new name here means one of the two trees is old: see generate-tree-data.mjs. */
const SEEN = [
  'Evocational Practitioner',
  'Path of the Sorceress',
  'Path of the Warrior',
  'Self Sacrificing',
  'Spirit Reservation Efficiency',
  // The engine has a loose letter where a line ends.
  "Tawhoa's Overgrowth",
  // The game stores 2 and adds one to show it: 3, as the app says.
  "The Mhacha's Gift",
  'The Noble Wolf'
]

it('has the points and the links of the engine, by the same ids', () => {
  const [ours, theirs] = [app, engine].map((nodes) =>
    Object.keys(nodes).filter((id) => /^\d+$/.test(id))
  )
  // A mark without text that is never taken, and a point linked to nothing.
  expect(ours.filter((id) => !engine[id])).toEqual(['63710'])
  expect(theirs.filter((id) => !app[id])).toEqual(['13254'])
  const linksOf = (id) => listOf(engine[id]?.connections).map(({ id: other }) => String(other))
  const pairs = (links) =>
    new Set(links.filter(([a, b]) => a !== b).map((pair) => pair.sort().join('-')))
  const known = ours.filter((id) => engine[id])
  const inApp = pairs(
    known.flatMap((id) => app[id].edges.map(String).flatMap((to) => (engine[to] ? [[id, to]] : [])))
  )
  const inEngine = pairs(
    known.flatMap((id) => linksOf(id).flatMap((to) => (app[to] && engine[to] ? [[id, to]] : [])))
  )
  expect([...inApp].filter((pair) => !inEngine.has(pair))).toEqual([])
  expect([...inEngine].filter((pair) => !inApp.has(pair))).toEqual([])
})

it('says of each point what the engine reads', () => {
  const different = Object.values(app)
    .filter(({ id }) => engine[id])
    .filter(
      ({ id, name, stats }) =>
        wordsOf([name]) !== wordsOf([engine[id].name]) ||
        wordsOf(stats) !== wordsOf(listOf(engine[id].stats))
    )
  expect([...new Set(different.map(({ name }) => name))].sort()).toEqual(SEEN)
})

it('has a drawing for each point of the current tree, and none left over', () => {
  const art = path.join(ROOT, 'src/renderer/src/poe2/assets/game-art')
  const { nodes } = JSON.parse(readFileSync(path.join(art, `tree-${CURRENT}.json`), 'utf8'))
  const drawn = JSON.parse(readFileSync(path.join(art, 'index.json'), 'utf8')).art
  const without = Object.values(app).filter(({ id, kind }) => kind !== 'mastery' && !nodes[id])
  expect(without.map(({ name }) => name)).toEqual([])
  expect(Object.keys(nodes).filter((id) => !app[id])).toEqual([])
  const names = new Set(Object.values(nodes).flat().filter(Boolean))
  // The mark of a point with no drawing of its own.
  expect([...names].filter((name) => !drawn[name])).toEqual(['passives/masteryblank'])
})
