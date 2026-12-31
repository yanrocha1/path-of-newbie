// Writes what a gem asks for besides a level: its weapon, its Spirit and the point that gives it.
// Usage: node config/scripts/poe2/generate-gem-asks.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  isChosenInside,
  isFreePoint
} from '../../../src/shared/poe2/live/free-ascendancy-points.ts'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const jsonOf = (...parts) => JSON.parse(readFileSync(path.join(root, ...parts), 'utf8'))
const { gems } = jsonOf('src/renderer/src/poe2/game-tip/data/gems.json')
const { skills } = jsonOf('src/shared/poe2/gem-order/gem-roles.json')

/** How many points of the ascendancy it takes to have each one, by the shortest way. */
function costsIn({ version, nodes }) {
  const costs = new Map()
  const free = (id) => isFreePoint(id, version) || isChosenInside(id, version)
  let edge = Object.values(nodes).filter(({ kind }) => kind === 'ascendancy-start')
  edge.forEach(({ id }) => costs.set(id, 0))
  while (edge.length > 0) {
    edge = edge.flatMap(({ id, edges }) =>
      edges.flatMap((other) => {
        const node = nodes[other]
        const cost = costs.get(id) + (free(other) ? 0 : 1)
        if (!node?.ascendancy || cost >= (costs.get(other) ?? Infinity)) {
          return []
        }
        costs.set(other, cost)
        return [node]
      })
    )
  }
  return costs
}

const given = {}
for (const file of readdirSync(path.join(root, 'resources/poe2-trees')).filter((name) =>
  /^\d/.test(name)
)) {
  const tree = jsonOf('resources/poe2-trees', file)
  const costs = costsIn(tree)
  for (const { id, ascendancy, stats = [] } of Object.values(tree.nodes)) {
    for (const stat of ascendancy ? stats : []) {
      const name = /Grants Skill: (?:Level (?:\([\d-]+\)|\d+) )?([^\n]+)/.exec(stat)?.[1]?.trim()
      if (name && skills[name] && costs.has(id)) {
        // The newest tree is read last, and has the last word.
        given[name] = { ...given[name], [id]: costs.get(id) }
      }
    }
  }
}
const needs = {}
const spirit = {}
/** For each gem of a kind inside it. */
const keepsEach = {}
const kinds = {}
/** Percent of reservation efficiency with twenty of quality. */
const efficient = {}
/** Percent less that a support makes its skill keep. */
const less = {}
/** Takes whoever uses it to another place first, and hits by the way. No tag of the game says it. */
const moves = {}
const AWAY =
  /^(?:Shapeshift into an? \w+ and )?(?:spin|leap|flip|step|dash|launch yourself) (?:for|back)wards?\b/i
for (const [name, gem] of Object.entries(gems)) {
  if (gem.needs && !gem.support) {
    needs[name] = gem.needs
  }
  if (!gem.support && skills[name]?.[0] === 'damage' && AWAY.test(gem.about ?? '')) {
    moves[name] = 1
  }
  const [each] = (gem.parts ?? []).flatMap(({ lines = [] }) =>
    lines.flatMap(([line, value]) => {
      const of = /^Reserves \{0\} Spirit per socketed (\w+)/.exec(line)?.[1]
      return of ? [[value, of.toLowerCase()]] : []
    })
  )
  if (each) {
    keepsEach[name] = each
  }
  if (gem.spirit || each) {
    const tags = (gem.tags ?? '').split(', ')
    const has = (...some) => some.some((one) => gem.type === one || tags.includes(one))
    const own = [
      ...(tags.includes('Persistent') && has('Buff', 'Banner') ? ['buff'] : []),
      ...(has('Herald') ? ['herald'] : []),
      ...(has('Minion', 'Undead') ? ['minion'] : []),
      ...(has('Companion') ? ['companion'] : []),
      ...(has('Meta') ? ['meta'] : []),
      ...(has('Banner') ? ['banner'] : [])
    ]
    if (!gem.support) {
      kinds[name] = own
    }
    const better = (gem.parts ?? []).flatMap(({ quality }) =>
      (quality?.lines ?? []).filter(([line]) => /increased Reservation Efficiency/.test(line))
    )[0]?.[1]
    if (better) {
      efficient[name] = Array.isArray(better) ? better[20] : better
    }
  }
  const isFree = (gem.parts ?? []).some(({ lines = [] }) =>
    lines.some(([line]) => /have no base spirit reservation/.test(line))
  )
  if (gem.support && /Reserve Life instead of Spirit/.test(gem.about ?? '')) {
    less[name] = 100
  } else if (gem.support && gem.costMore < 0 && /reducing .*Reservation/.test(gem.about ?? '')) {
    less[name] = -gem.costMore
  }
  // The first ones of these keep none, and no file says how many there are.
  if (gem.spirit && !isFree) {
    // Up to the level twenty, which is as far as a gem goes by itself.
    spirit[name] = Array.isArray(gem.spirit) ? gem.spirit.slice(0, 20) : gem.spirit
  }
}
if (
  Object.keys(needs).length < 200 ||
  Object.keys(spirit).length < 90 ||
  !given['Into the Breach'] ||
  !moves['Whirling Blades'] ||
  !keepsEach.Blasphemy ||
  !less["Dialla's Desire"]
) {
  throw new Error("The data's format changed.")
}
const rows = (all) =>
  Object.entries(all)
    .map(
      ([name, row]) =>
        `    ${JSON.stringify(name)}: ${JSON.stringify(row).replaceAll(/([,:])(?=\S)/g, '$1 ')}`
    )
    .join(',\n')
writeFileSync(
  path.join(root, 'src/shared/poe2/gem-order/gem-asks.json'),
  `{\n${Object.entries({
    needs,
    spirit,
    keepsEach,
    kinds,
    efficient,
    less,
    given,
    moves
  })
    .map(([name, all]) => `  "${name}": {\n${rows(all)}\n  }`)
    .join(',\n')}\n}\n`
)
