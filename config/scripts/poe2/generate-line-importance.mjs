// Writes which lines may come on each kind of piece, their group, their tiers and the special set they are
// of, for the weight of each line in the value of an item.
// Usage: node config/scripts/poe2/generate-line-importance.mjs [folder of Path of Building's src/Data]
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { listOf, readLuaEntries, readLuaTable } from './game-text/lua-data.mjs'

const here = (place) => fileURLToPath(new URL(place, import.meta.url))
const data = process.argv[2] ?? here('../../../resources/pob-engine/pob/src/Data')
const read = (file) => readFileSync(path.join(data, file), 'utf8').replaceAll('\r\n', '\n')
const typesOfBases = JSON.parse(
  readFileSync(here('../../../src/shared/poe2/build/item-types.json'), 'utf8')
)
const kindOfBase = new Map(
  Object.entries(typesOfBases).flatMap(([kind, names]) => names.map((name) => [name, kind]))
)
const ANY = '*'

/** Every different set of tags that the bases of each kind have. */
const basesByTags = new Map()
for (const file of readdirSync(path.join(data, 'Bases')).toSorted()) {
  for (const [, base] of readLuaEntries(read(`Bases/${file}`), 'itemBases')) {
    const kind = kindOfBase.get(base.name)
    if (kind) {
      const tags = Object.keys(base.tags ?? {})
      basesByTags.set(`${kind} ${tags.toSorted().join(' ')}`, { kind, tags: new Set(tags) })
    }
  }
}
const KINDS = [...new Set([...basesByTags.values()].map(({ kind }) => kind))].toSorted()
if (KINDS.length < 30) {
  throw new Error(`Only ${KINDS.length} kinds of piece: the data's format changed.`)
}
const isWeapon = (kind) =>
  [...basesByTags.values()].some((base) => base.kind === kind && base.tags.has('weapon'))

/** What no base has by itself: a rune, a bone or a vial gives it to a piece. */
const GIVEN_TAGS = {
  chronomancy: { on: ['boots'], set: 'rune' },
  marksman: { on: ['gloves'], set: 'rune' },
  decay: { on: ['gloves'], set: 'rune' },
  berserking: { on: ['helmet'], set: 'rune' },
  soul: { on: ['body'], set: 'rune' },
  destruction: {
    on: KINDS.filter((kind) => isWeapon(kind) || /wand|staff/.test(kind)),
    set: 'rune'
  },
  genesis_tree_minion: { on: [], set: 'breach' },
  genesis_tree_caster: { on: [], set: 'breach' },
  breach_desecration: { on: ['ring', 'amulet', 'belt'], set: 'breach' },
  gloves_elder: { on: ['gloves'], set: 'old' },
  gloves_shaper: { on: ['gloves'], set: 'old' },
  amulet_elder: { on: ['amulet'], set: 'old' },
  amulet_shaper: { on: ['amulet'], set: 'old' },
  // Path of Building does not say on what these come.
  watcher_abyss_suffix: { on: [ANY], set: 'abyss' },
  kulemak_abyss_special_prefix: { on: [ANY], set: 'abyss' },
  heart_unique_jewel_prefix: { on: ['jewel'], set: 'abyss' },
  heart_unique_jewel_suffix: { on: ['jewel'], set: 'abyss' },
  historic_abyss_jewel_1: { on: ['jewel'], set: 'abyss' },
  historic_abyss_jewel_2: { on: ['jewel'], set: 'abyss' }
}

const lines = new Map()
const RANGE = /([+-]?)\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)|[+-]?\d+(?:\.\d+)?/g
const mean = (numbers) =>
  Math.round((numbers.reduce((sum, one) => sum + one, 0) / (numbers.length || 1)) * 100) / 100

/** The words as `readLine` of the app gives them, and the least and the most of the mean of its numbers. */
function lineOf(text) {
  const [low, high] = [[], []]
  const shape = text
    // A few still have the number inside its rule of writing: "{(5-8):+%}".
    .replace(/\{([^{}:]+):[^{}]*\}/g, '$1')
    .replace(RANGE, (said, sign, one, other) => {
      const ends = (one === undefined ? [said, said] : [one, other]).map((number) =>
        Math.abs(Number(number))
      )
      low.push(Math.min(...ends))
      high.push(Math.max(...ends))
      return '#'
    })
    .toLowerCase()
  return { shape, tier: low.length > 0 ? [mean(low), mean(high)] : null }
}

function add(mod, kind, set) {
  for (const text of listOf(mod).flatMap((one) => String(one).split('\n'))) {
    const { shape, tier } = lineOf(text)
    const places = lines.get(shape) ?? new Map()
    lines.set(shape, places)
    const key = `${mod.group}|${set}`
    const place = places.get(key) ?? { group: mod.group, set, tiers: new Map() }
    places.set(key, place)
    const tiers = place.tiers.get(kind) ?? new Map()
    place.tiers.set(kind, tiers)
    if (tier) {
      tiers.set(tier.join(), tier)
    }
  }
}

/** The tag that decides is the first of the mod's that the base has. */
function addByTags(mod, set) {
  const keys = listOf(mod.weightKey)
  const chances = listOf(mod.weightVal)
  // A real chance here would say how rare a line is, and the app would have to use it.
  if (chances.some((chance) => chance !== 0 && chance !== 1)) {
    throw new Error('The chances are no longer only 0 and 1.')
  }
  let found = false
  for (const { kind, tags } of basesByTags.values()) {
    const at = keys.findIndex((key) => tags.has(key))
    if (at !== -1 && chances[at] > 0) {
      add(mod, kind, keys[at].startsWith('genesis_tree') ? 'breach' : set)
      found = true
    }
  }
  for (const [at, key] of keys.entries()) {
    const given = GIVEN_TAGS[key]
    if (given && chances[at] > 0) {
      given.on.forEach((kind) => add(mod, kind, given.set))
      found = true
    }
  }
  return found
}

const FLASKS = ['lifeFlask', 'manaFlask']
const onlyOn = (kinds, table) =>
  Object.values(table).forEach((mod) => {
    for (const { kind, tags } of basesByTags.values()) {
      const at = listOf(mod.weightKey).findIndex((key) => tags.has(key))
      if (kinds.includes(kind) && at !== -1 && listOf(mod.weightVal)[at] > 0) {
        add(mod, kind, '')
      }
    }
  })

const own = readLuaTable(read('ModItem.lua'))
const exclusive = readLuaTable(read('ModItemExclusive.lua'))
const ofJewels = readLuaTable(read('ModJewel.lua'))
const notWorn = (mod) => listOf(mod.weightKey).some((key) => /flask|charm/.test(key))

for (const [id, mod] of Object.entries(own)) {
  if (!notWorn(mod) && addByTags(mod, '')) {
    continue
  }
  // No chance at all, and it is there: a currency turns another line into it, or it is of an older version.
  const set = id.includes('Converted') ? 'converted' : id.startsWith('Alloy') ? 'alloy' : 'old'
  add(mod, ANY, set)
}
Object.values(ofJewels).forEach((mod) => addByTags(mod, '') || add(mod, 'jewel', 'old'))
for (const [file, set] of [
  ['ModBloodmarked.lua', 'blood'],
  ['ModVeiled.lua', 'abyss'],
  ['ModCorrupted.lua', 'corrupted']
]) {
  Object.values(readLuaTable(read(file))).forEach(
    (mod) => addByTags(mod, set) || add(mod, ANY, set)
  )
}
Object.entries(exclusive)
  .filter(([id]) => id.startsWith('CorruptionUpgrade'))
  .forEach(([, mod]) => addByTags(mod, 'corrupted') || add(mod, ANY, 'corrupted'))
onlyOn(FLASKS, readLuaTable(read('ModFlask.lua')))
onlyOn(['charm'], readLuaTable(read('ModCharm.lua')))

const PIECE_OF_ESSENCE = {
  Helmet: 'helmet',
  'Body Armour': 'body',
  Gloves: 'gloves',
  Boots: 'boots',
  TowerShield: 'shield',
  Targe: 'shield',
  CrestShield: 'shield',
  Buckler: 'buckler',
  Focus: 'focus',
  Belt: 'belt',
  Ring: 'ring',
  Amulet: 'amulet',
  Quiver: 'quiver',
  Wand: 'wand',
  Staff: 'staff',
  Sceptre: 'sceptre',
  Warstaff: 'quarterstaff',
  Spear: 'spear',
  Dagger: 'dagger',
  Claw: 'claw',
  Flail: 'flail',
  Talisman: 'talisman',
  Bow: 'bow',
  Crossbow: 'crossbow',
  TrapTool: 'trap',
  'One Hand Sword': 'sword',
  'One Hand Axe': 'axe',
  'One Hand Mace': 'mace',
  'Two Hand Sword': 'twoHandSword',
  'Two Hand Axe': 'twoHandAxe',
  'Two Hand Mace': 'twoHandMace'
}
const byId = (id) => own[id] ?? exclusive[id] ?? ofJewels[id]
for (const { mods } of Object.values(readLuaTable(read('Essence.lua')))) {
  for (const [piece, id] of Object.entries(mods)) {
    const kind = PIECE_OF_ESSENCE[piece]
    if (!kind) {
      throw new Error(`An essence is for a piece not known here: ${piece}`)
    }
    if (byId(id)) {
      add(byId(id), kind, 'essence')
    }
  }
}
for (const { mods } of Object.values(readLuaTable(read('LiquidEmotions.lua')))) {
  for (const id of Object.values(mods).flatMap((places) => Object.values(places))) {
    if (byId(id)) {
      add(byId(id), 'jewel', 'essence')
    }
  }
}

// Path of Building has no mods of tablets, waystones and relics: only the site's list of their words.
const OF_MAPS =
  /^(?:map|areas?|monsters?|players|natural rare|rare monsters|unique monsters|breach(?:es)?|unstable breaches|abyss(?:es| pits| cracks)|abyssal monsters|deliri(?:um|ous)|ritual (?:altars|favours)|revived monsters|rerolling|deferring|favours|slaying rare|expeditions?|verisium remnants|runic monsters|the first unearthed|strongboxes|essence monsters|wombgifts|can reroll favours) | in (?:map|area|this area)\b|^#% (?:increased (?:number of (?:monster packs|expedition)|monster |experience gain|quantity of (?:items|waystones|expedition|breach|artifacts)|rarity of items (?:found in|dropped by map)|expedition|effect of (?:expedition )?remnants)|more monster|monster |less effect of curses on monsters)|^# additional rare monsters/
const site = [
  ...read('TradeSiteStats.lua').matchAll(
    /"((?:explicit|sanctum)\.[^"]+)",\s*\["text"\] = "((?:[^"\\]|\\.)*)"/g
  )
]
const wordsOf = (kind) =>
  site
    .filter(([, id]) => id.startsWith(`${kind}.`))
    .flatMap(([, , text]) => text.split('\\n'))
    .map((text) => lineOf(text.replaceAll('+#', '#').replace(' (Gold Piles)', '')).shape.trim())
const ofMaps = [...new Set(wordsOf('explicit').filter((shape) => OF_MAPS.test(shape)))].toSorted()
const ofRelics = [
  ...new Set(wordsOf('sanctum').filter((shape) => shape && !/^has\b/.test(shape)))
].toSorted()

const sorted = (map) => [...map].toSorted(([a], [b]) => (a < b ? -1 : 1))
const best = (tiers) => [...tiers.values()].toSorted((a, b) => b[1] - a[1] || b[0] - a[0])
/** Kinds with the same tiers go together, and the best tier comes first: "23-25 20-22". */
function placesOf(places) {
  return sorted(places).flatMap(([, { group, set, tiers }]) => {
    const together = new Map()
    for (const [kind, of] of sorted(tiers)) {
      const said = best(of)
        .map((ends) => ends.join('-'))
        .join(' ')
      together.set(said, [...(together.get(said) ?? []), kind])
    }
    return [...together].map(([said, kinds]) => ({
      on: kinds.join(' '),
      group,
      ...(set && { set }),
      tiers: said
    }))
  })
}
const output = here('../../../src/shared/poe2/trade/line-importance.json')
// Of an older version, only the words that no line of today has are of use.
for (const places of lines.values()) {
  const isOfToday = [...places.values()].some(({ set }) => set !== 'old')
  for (const [key, { set }] of places) {
    if (isOfToday && set === 'old') {
      places.delete(key)
    }
  }
}
const rows = sorted(lines).map(
  ([shape, places]) => `    ${JSON.stringify(shape)}: ${JSON.stringify(placesOf(places))}`
)
if (rows.length < 700 || ofMaps.length < 100 || ofRelics.length < 50) {
  throw new Error(`Only ${rows.length}, ${ofMaps.length} and ${ofRelics.length} lines.`)
}
writeFileSync(
  output,
  `{\n  "ofMaps": ${JSON.stringify(ofMaps)},\n  "ofRelics": ${JSON.stringify(ofRelics)},\n  "lines": {\n${rows.join(',\n')}\n  }\n}\n`
)
console.log(
  `${rows.length} lines of pieces, ${ofMaps.length} of maps, ${ofRelics.length} of relics`
)
