// Writes which kind of piece each of the game's bases is, for the icon shown when there is no image.
// Usage: node config/scripts/poe2/generate-item-types.mjs <folder of Path of Building for PoE 2>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const [source] = process.argv.slice(2)
if (!source) {
  throw new Error('Give the folder of Path of Building for PoE 2, the one with manifest.xml.')
}
const data = path.join(source, 'src', 'Data')
const read = (...parts) => readFileSync(path.join(...parts), 'utf8').replaceAll('\r\n', '\n')

const KINDS = {
  Amulet: 'amulet',
  Belt: 'belt',
  'Body Armour': 'body',
  Boots: 'boots',
  Bow: 'bow',
  Buckler: 'buckler',
  Charm: 'charm',
  Claw: 'claw',
  'Crest Shield': 'shield',
  Crossbow: 'crossbow',
  Dagger: 'dagger',
  'Fishing Rod': 'fishingRod',
  Flail: 'flail',
  Focus: 'focus',
  Gloves: 'gloves',
  Helmet: 'helmet',
  Jewel: 'jewel',
  'One Hand Axe': 'axe',
  'One Hand Mace': 'mace',
  'One Hand Sword': 'sword',
  Quarterstaff: 'quarterstaff',
  Quiver: 'quiver',
  Ring: 'ring',
  Sceptre: 'sceptre',
  Spear: 'spear',
  Staff: 'staff',
  Talisman: 'talisman',
  Targe: 'shield',
  'Tower Shield': 'shield',
  Trap: 'trap',
  'Two Hand Axe': 'twoHandAxe',
  'Two Hand Mace': 'twoHandMace',
  'Two Hand Sword': 'twoHandSword',
  Wand: 'wand'
}

function kindOf(type, subType) {
  if (type === 'Flask') {
    return subType === 'Life' ? 'lifeFlask' : 'manaFlask'
  }
  return KINDS[type]
}

const kinds = new Map()
for (const file of readdirSync(path.join(data, 'Bases')).filter((name) => name.endsWith('.lua'))) {
  for (const block of read(data, 'Bases', file).split('\nitemBases[').slice(1)) {
    const field = (name) => new RegExp(`^\\t${name} = "([^"]+)",$`, 'm').exec(block)?.[1]
    const name = field('name')
    const kind = kindOf(field('type'), field('subType'))
    if (name && kind) {
      kinds.set(name, kind)
    }
  }
}
// Builds saved before 1.0 still carry the older names.
for (const [, before, now] of [
  ...read(data, 'RenamedBases_1_0.lua').matchAll(/^\t\["([^"]+)"\] = "([^"]+)"/gm),
  // Renamed in 0.28.0 and left out of that list; the engine's harness knows it too.
  ['', 'Runemastered Torment Jacket', 'Runemastered Reckoner Jacket']
]) {
  const kind = kinds.get(now)
  if (kind && !kinds.has(before)) {
    kinds.set(before, kind)
  }
}
if (kinds.size < 1000) {
  throw new Error(`Only ${kinds.size} bases: the data's format changed.`)
}

const byKind = {}
for (const [name, kind] of [...kinds].sort(([a], [b]) => (a < b ? -1 : 1))) {
  ;(byKind[kind] ??= []).push(name)
}
const output = fileURLToPath(
  new URL('../../../src/shared/poe2/build/item-types.json', import.meta.url)
)
writeFileSync(output, `${JSON.stringify(byKind, null, 2)}\n`)
console.log(`${kinds.size} bases in ${Object.keys(byKind).length} kinds`)
