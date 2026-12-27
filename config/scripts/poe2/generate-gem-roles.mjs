// Writes what the order of the gems goes by, from the Path of Building and the trees the app has.
// Usage: node config/scripts/poe2/generate-gem-roles.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const at = (...parts) => path.join(root, ...parts)
const textOf = (...parts) => readFileSync(at(...parts), 'utf8').replaceAll('\r\n', '\n')
const data = ['resources', 'pob-engine', 'pob', 'src', 'Data']

const tips = JSON.parse(textOf('src/renderer/src/poe2/game-tip/data/gems.json')).gems
const granted = (text) =>
  [...text.matchAll(/Grants Skill: (?:Level (?:\([\d-]+\)|\d+) )?([^"\n\\\]]+)/g)].map(([, name]) =>
    name.trim().replace(/ Minions?$/, '')
  )
const ofAscendancy = new Set(
  readdirSync(at('resources/poe2-trees'))
    .filter((name) => /^\d/.test(name))
    .flatMap((name) => Object.values(JSON.parse(textOf('resources/poe2-trees', name)).nodes))
    .filter(({ ascendancy }) => ascendancy)
    .flatMap(({ stats = [] }) => stats.flatMap(granted))
)
const ofItems = new Set(
  ['Bases', 'Uniques'].flatMap((folder) =>
    readdirSync(at(...data, folder))
      .filter((name) => name.endsWith('.lua'))
      .flatMap((name) => granted(textOf(...data, folder, name)))
  )
)

const deals = ({ parts }) =>
  parts.some(
    ({ damage, lines }) =>
      damage !== undefined || lines.some(([rule]) => /^Deals \{|damage per second/i.test(rule))
  )

function roleOf(gem) {
  const { type, damage } = gem
  const tags = new Set((gem.tags ?? '').split(', '))
  const has = (...names) => names.some((name) => type === name || tags.has(name))
  if (tags.has('Curse') || type === 'Mark') {
    return 'curse'
  }
  if (tags.has('Travel')) {
    return 'move'
  }
  if (type === 'Blocking') {
    return 'guard'
  }
  if (tags.has('Undead') || ((type === 'Minion' || tags.has('Companion')) && !tags.has('Buff'))) {
    return 'minion'
  }
  if (tags.has('Meta')) {
    return 'meta'
  }
  if (
    has('Banner', 'Warcry', 'Aura', 'Herald', 'Persistent') ||
    ['Buff', 'Shapeshift'].includes(type) ||
    (tags.has('Buff') && !deals(gem))
  ) {
    return 'effect'
  }
  return type === 'Attack' || tags.has('Attack') || tags.has('Trap') || damage || deals(gem)
    ? 'damage'
    : 'other'
}

/** Without a tier, no uncut gem gives it. Those with a hole are named after a monster: not known. */
function sourceOf(name, { id, uncut }) {
  if (uncut || name.includes('{0}')) {
    return undefined
  }
  return ofAscendancy.has(name) || id.includes('Ascendancy')
    ? 'ascendancy'
    : ofItems.has(name) || id.includes('PlayerDefault')
      ? 'item'
      : 'other'
}

/** The character level each uncut skill gem asks for: `gem-facts.ts` has the same. */
const LEVELS = [0, 3, 6, 10, 14, 18, 22, 26, 31, 36, 41, 46, 52, 58, 64, 66, 72, 78, 84, 90]
const roles = {}
const supports = {}
for (const [name, gem] of Object.entries(tips)) {
  const [kind, tier] = gem.uncut ?? ['', 0]
  if (kind !== 'support' && tier > 1 && gem.level[tier - 1] !== LEVELS[tier - 1]) {
    throw new Error(`${name} asks for another level than the others.`)
  }
  if (gem.support) {
    // 1: it keeps Spirit by itself. 2: it raises what the skill costs, which may be Spirit.
    supports[name] = [tier, gem.spirit ? 1 : gem.costMore ? 2 : 0, ...(gem.family ?? [])]
  } else {
    const source = sourceOf(name, gem)
    roles[name] = [roleOf(gem), tier, gem.spirit ? 1 : 0, ...(source ? [source] : [])]
  }
}
if (Object.keys(roles).length < 500 || Object.keys(supports).length < 500) {
  throw new Error("The data's format changed.")
}
const rows = (all) =>
  Object.entries(all)
    .map(
      ([name, row]) => `    ${JSON.stringify(name)}: ${JSON.stringify(row).replaceAll(',', ', ')}`
    )
    .join(',\n')
writeFileSync(
  at('src/shared/poe2/gem-order/gem-roles.json'),
  `{\n  "skills": {\n${rows(roles)}\n  },\n  "supports": {\n${rows(supports)}\n  }\n}\n`
)
