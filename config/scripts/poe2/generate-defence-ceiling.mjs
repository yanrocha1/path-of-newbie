// Writes the most of each defence that a body armour, a helmet, gloves and boots can have, by the type of
// base, for the app to say how near its best a piece is.
// Usage: node config/scripts/poe2/generate-defence-ceiling.mjs [folder of Path of Building's src/Data]
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { listOf, readLuaEntries, readLuaTable } from './game-text/lua-data.mjs'

const here = (place) => fileURLToPath(new URL(place, import.meta.url))
const data = process.argv[2] ?? here('../../../resources/pob-engine/pob/src/Data')
const read = (file) => readFileSync(path.join(data, file), 'utf8').replaceAll('\r\n', '\n')

const DEFENCES = { ar: 'Armour', ev: 'Evasion', es: 'EnergyShield' }
const KINDS = {
  body: { runes: 2, taken: 'Spirit' },
  helmet: { runes: 1 },
  gloves: { runes: 1 },
  boots: { runes: 1, taken: 'Movement Speed' }
}
/** The tag that says which lines a base may have. */
const TAGS = {
  ar: 'str_armour',
  ev: 'dex_armour',
  es: 'int_armour',
  'ar ev': 'str_dex_armour',
  'ar es': 'str_int_armour',
  'ev es': 'dex_int_armour',
  'ar ev es': 'str_dex_int_armour'
}
const PREFIXES = 3
const QUALITY = 20

const most = (text) => Math.max(...[...text.matchAll(/\d+(?:\.\d+)?/g)].map(([one]) => Number(one)))
/** Which defences the end of a line names: "Armour, Evasion and Energy Shield". */
const namedIn = (words) =>
  /^(?:maximum )?(?:Armour|Evasion(?: Rating)?|Energy Shield|, | and )+$/.test(words)
    ? Object.keys(DEFENCES).filter((one) => words.includes(DEFENCES[one].replace('yS', 'y S')))
    : []

/** What the best roll of a line adds, or null when it says nothing of a defence of the piece itself. */
function defenceOf(text) {
  const [, number, words] = /^(\S+)% increased (.+)$/.exec(text) ?? []
  const [, flat, to] = /^\+(\S+) to (.+)$/.exec(text) ?? []
  const of = namedIn(words ?? to ?? '')
  return of.length > 0
    ? { of, percent: number ? most(number) : 0, flat: flat ? most(flat) : 0 }
    : null
}

const isGiven = (mod, tags) => {
  const at = listOf(mod.weightKey).findIndex((key) => tags.has(key))
  return at !== -1 && listOf(mod.weightVal)[at] > 0
}
const prefixes = Object.values(readLuaTable(read('ModItem.lua')))
  .filter(({ type, group }) => type === 'Prefix' && group.startsWith('Local'))
  .map((mod) => ({
    mod,
    adds: listOf(mod)
      .flatMap((one) => String(one).split('\n'))
      .flatMap((one) => defenceOf(one) ?? [])
  }))
  .filter(({ adds }) => adds.length > 0)

const RUNE = /^(\d+)% increased Armour, Evasion and Energy Shield$/
const rune = Math.max(
  ...Object.values(readLuaTable(read('ModRunes.lua'))).flatMap(({ armour }) =>
    listOf(armour ?? {}).flatMap((one) => Number(RUNE.exec(String(one))?.[1] ?? 0))
  )
)

/** Every way of taking so many, each of another group. */
const taking = (all, many) =>
  many === 0
    ? [[]]
    : all.flatMap((one, at) => taking(all.slice(at + 1), many - 1).map((rest) => [one, ...rest]))

/** What a base shows with these lines, its quality and its runes. */
function shownBy(base, lines, runes) {
  const adds = lines.flatMap((one) => one.adds)
  const sum = (name, by) =>
    adds.filter(({ of }) => of.includes(name)).reduce((all, one) => all + one[by], 0)
  return Object.fromEntries(
    Object.entries(base).map(([name, own]) => [
      name,
      (own + sum(name, 'flat')) *
        (1 + (sum(name, 'percent') + runes * rune) / 100) *
        (1 + QUALITY / 100)
    ])
  )
}

/** The best line of each group: a better one of the same group is better in all that it adds. */
function bestLines(tags) {
  const groups = Map.groupBy(
    prefixes.filter(({ mod }) => isGiven(mod, tags)),
    ({ mod }) => mod.group
  )
  return [...groups.values()].map((some) =>
    some.reduce((one, other) => (other.mod.level > one.mod.level ? other : one))
  )
}

const rounded = (shown) =>
  Object.fromEntries(Object.entries(shown).map(([name, value]) => [name, Math.round(value)]))
const partsOf = (shown, top) =>
  Object.keys(top).reduce((sum, name) => sum + shown[name] / top[name], 0) / Object.keys(top).length

const ceilings = {}
for (const [kind, { runes, taken }] of Object.entries(KINDS)) {
  const pieces = new Map()
  for (const [, base] of readLuaEntries(read(`Bases/${kind}.lua`), 'itemBases')) {
    const own = Object.fromEntries(
      Object.entries(DEFENCES).flatMap(([name, said]) =>
        base.armour?.[said] ? [[name, base.armour[said]]] : []
      )
    )
    const type = Object.keys(own).join(' ')
    // The hidden ones do not drop, and a few reforged ones take the lines of another type.
    if (base.hidden || !base.tags[TAGS[type]]) {
      continue
    }
    const lines = bestLines(new Set(Object.keys(base.tags)))
    const places = pieces.get(type) ?? { all: [], taken: [] }
    pieces.set(type, places)
    for (const [name, many] of [['all', PREFIXES], ...(taken ? [['taken', PREFIXES - 1]] : [])]) {
      places[name].push(
        ...taking(lines, Math.min(many, lines.length)).map((some) => shownBy(own, some, runes))
      )
    }
  }
  ceilings[kind] = Object.fromEntries(
    [...pieces].map(([type, places]) => [
      type,
      Object.fromEntries(
        Object.entries(places)
          .filter(([, some]) => some.length > 0)
          .map(([name, some]) => {
            // Each defence at its own best; with three of them, no piece has all at once: `share` is how much.
            const top = Object.fromEntries(
              type.split(' ').map((one) => [one, Math.max(...some.map((shown) => shown[one]))])
            )
            const share = Math.max(...some.map((shown) => partsOf(shown, top)))
            return [
              name,
              { ...rounded(top), ...(share < 0.995 && { share: Number(share.toFixed(3)) }) }
            ]
          })
      )
    ])
  )
  if (Object.keys(ceilings[kind]).length < 7) {
    throw new Error(`Only ${Object.keys(ceilings[kind])} on ${kind}: the data's format changed.`)
  }
}

const file = here('../../../src/shared/poe2/trade/defence-ceiling.json')
writeFileSync(file, `${JSON.stringify(ceilings, null, 2)}\n`)
for (const [kind, types] of Object.entries(ceilings)) {
  for (const [type, places] of Object.entries(types)) {
    console.log(kind, type, JSON.stringify(places))
  }
}
