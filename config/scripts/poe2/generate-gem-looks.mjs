// Writes the attribute of each gem, what it is about and which are the same support at other levels,
// for the drawing shown when there is no image.
// Usage: node config/scripts/poe2/generate-gem-looks.mjs <folder of Path of Building for PoE 2>
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const [source] = process.argv.slice(2)
if (!source) {
  throw new Error('Give the folder of Path of Building for PoE 2, the one with src.')
}
const text = readFileSync(path.join(source, 'src', 'Data', 'Gems.lua'), 'utf8').replaceAll(
  '\r\n',
  '\n'
)

const ATTRIBUTES = [
  ['strength', 'reqStr'],
  ['dexterity', 'reqDex'],
  ['intelligence', 'reqInt']
]
/** The first tag present answers: what sets a gem apart comes before how it is used. */
const ABOUT = [
  ['chaos', 'chaos'],
  ['fire', 'fire'],
  ['cold', 'cold'],
  ['lightning', 'lightning'],
  ['minion', 'spirit'],
  ['curse', 'chaos'],
  ['mark', 'find'],
  ['travel', 'speed'],
  ['aura', 'spirit'],
  ['persistent', 'spirit'],
  ['buff', 'shield'],
  ['attack', 'damage'],
  ['spell', 'mana'],
  ['physical', 'damage'],
  ['projectile', 'dexterity'],
  ['ammunition', 'dexterity'],
  ['chaining', 'dexterity'],
  ['area', 'target'],
  ['nova', 'target'],
  ['storm', 'target'],
  ['grenade', 'target'],
  ['trap', 'target'],
  ['hazard', 'target'],
  ['totem', 'spirit'],
  ['command', 'spirit'],
  ['warcry', 'strength'],
  ['trigger', 'sync'],
  ['meta', 'sync'],
  ['remnant', 'mana'],
  ['channelling', 'mana'],
  // Nothing of the above: what it does to a skill is to add to it.
  ['support', 'new']
]
/** The same support at another level has the same id with another number at the end, or none. */
const NUMBER = /(?:One|Two|Three|Four|Five)$/

const looks = {}
const seen = new Set()
const families = new Map()
for (const block of text.split(/\n\t\["Metadata\//).slice(1)) {
  const name = /^\t\tname = "([^"]+)",$/m.exec(block)?.[1]
  const tags = new Set(
    [...(/tags = \{([^}]*)\}/.exec(block)?.[1] ?? '').matchAll(/(\w+) = true/g)].map(
      (match) => match[1]
    )
  )
  if (!name || seen.has(name)) {
    continue
  }
  seen.add(name)
  const gameId = /^\t\tgameId = "([^"]+)",$/m.exec(block)?.[1] ?? ''
  if (tags.has('support')) {
    const family = gameId.replace(NUMBER, '')
    families.set(family, [...(families.get(family) ?? []), name])
  }
  // A support has no tag of its attribute, only what it asks for.
  const asks = ATTRIBUTES.map(([one, field]) => [
    one,
    Number(new RegExp(`^\\t\\t${field} = (\\d+),$`, 'm').exec(block)?.[1] ?? 0)
  ]).toSorted((a, b) => b[1] - a[1])[0]
  const attribute =
    ATTRIBUTES.find(([one]) => tags.has(one))?.[0] ?? (asks[1] > 0 ? asks[0] : 'none')
  const about = ABOUT.find(([tag]) => tags.has(tag))?.[1] ?? 'target'
  ;((looks[attribute] ??= {})[about] ??= []).push(name)
}
if (seen.size < 500) {
  throw new Error(`Only ${seen.size} gems: the data's format changed.`)
}
for (const about of Object.values(looks)) {
  for (const names of Object.values(about)) {
    names.sort()
  }
}
const write = (file, value) =>
  writeFileSync(
    fileURLToPath(new URL(`../../../src/shared/poe2/build/${file}`, import.meta.url)),
    `${JSON.stringify(value, null, 2)}\n`
  )
write('gem-looks.json', looks)
write(
  'gem-levels.json',
  [...families.values()].filter((names) => names.length > 1)
)
console.log(`${seen.size} gems`)
