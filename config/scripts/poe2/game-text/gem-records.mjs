// What the app shows of each gem, level by level, from the data of Path of Building.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { listOf, readLuaEntries, readLuaTable } from './lua-data.mjs'
import { plainText } from './stat-lines.mjs'

const LEVELS = 40
const BEST_QUALITY = 40
const read = (...parts) => readFileSync(path.join(...parts), 'utf8').replaceAll('\r\n', '\n')

/** The same at every level is written once. */
function column(values) {
  const list = Array.from(values, (value) => value ?? null)
  return list.every((value) => value === list[0]) ? list[0] : list
}

/** "+12" keeps its sign; the others are numbers. */
const compact = (value) => (value === null || value.startsWith('+') ? value : Number(value))

function numbersAt(statSet, level) {
  const numbers = new Map()
  const add = (stat, value) => numbers.set(stat, (numbers.get(stat) ?? 0) + value)
  const own = statSet.levels?.[level] ?? statSet.levels?.[1] ?? {}
  const kinds = listOf(own.statInterpolation)
  if (kinds.some((kind) => kind > 1)) {
    // Needs the actor's own level, which the gem alone does not say.
    return null
  }
  listOf(statSet.stats).forEach((stat, place) => add(stat, own[place + 1] ?? 1))
  for (const { 1: stat, 2: value } of listOf(statSet.constantStats)) {
    add(stat, value ?? 0)
  }
  return numbers
}

const holesOf = (text) => [...new Set([...text.matchAll(/\{(\d)\}/g)].map(([, hole]) => hole))]

/** The holes are numbered again, in the order they are first read. */
function renumbered(text) {
  const holes = holesOf(text)
  return text.replace(/\{(\d)\}/g, (_, hole) => `{${holes.indexOf(hole)}}`)
}

/** `[text, numbers of {0}, numbers of {1}...]`; a text absent at a level has null there. */
function linesBy(count, linesAt) {
  const rows = new Map()
  for (let at = 0; at < count; at += 1) {
    for (const { variant, values } of linesAt(at)) {
      const holes = holesOf(variant.text)
      if (holes.some((hole) => values[hole] === null || values[hole] === undefined)) {
        continue
      }
      const row = rows.get(variant.text) ?? { holes, seen: Array(count).fill(null), columns: {} }
      rows.set(variant.text, row)
      row.seen[at] = true
      for (const hole of holes) {
        ;(row.columns[hole] ??= Array(count).fill(null))[at] = compact(values[hole])
      }
    }
  }
  return [...rows].map(([text, { holes, seen, columns }]) => {
    const isAlways = seen.every(Boolean)
    return [
      renumbered(text),
      ...(holes.length === 0 && !isAlways
        ? [column(seen)]
        : holes.map((hole) => column(columns[hole])))
    ]
  })
}

function partOf(statSet, lines, count, quality) {
  const at = (level) => statSet.levels?.[level] ?? statSet.levels?.[1] ?? {}
  const field = (name) => {
    const values = column(Array.from({ length: count }, (_, place) => at(place + 1)[name]))
    return values === null ? undefined : values
  }
  const said = linesBy(count, (place) => {
    const numbers = numbersAt(statSet, place + 1)
    return numbers ? lines.describe(numbers, statSet.statDescriptionScope) : []
  })
  return {
    label: statSet.label || undefined,
    crit: field('critChance'),
    damage: allOfIt(field('baseMultiplier')),
    lines: said,
    quality: qualityOf(statSet, quality, lines, count, new Set(said.map(([text]) => text)))
  }
}

/** Without a number of its own, an attack deals all of its weapon's damage. */
const allOfIt = (values) =>
  Array.isArray(values) ? values.map((value) => value ?? 1) : (values ?? undefined)

const SHOWN_LEVEL = 20

/**
 * What quality changes in one part: `more` adds to a number the part already says, `lines` says
 * something new, and `instead` has the part's sentences another takes the place of, as "1 time"
 * and "2 times".
 */
function qualityOf(statSet, stats, lines, count, own) {
  const before = stats.length > 0 && numbersAt(statSet, Math.min(SHOWN_LEVEL, count))
  if (!before) {
    return undefined
  }
  const scope = statSet.statDescriptionScope
  const said = new Map(lines.describe(before, scope).map((line) => [line.stats[0], line]))
  const at = Array.from({ length: BEST_QUALITY }, (_, place) => {
    const alone = new Map()
    for (const { 1: stat, 2: each } of stats) {
      alone.set(stat, (alone.get(stat) ?? 0) + Math.trunc(each * (place + 1)))
    }
    const after = new Map(before)
    for (const [stat, value] of alone) {
      after.set(stat, (after.get(stat) ?? 0) + value)
    }
    const whole = lines.describe(after, scope)
    const known = new Set([...said.keys(), ...whole.map((line) => line.stats[0])])
    return {
      whole,
      // The game's own sentences about quality tell what it adds, never the whole.
      added: [
        ...whole.filter((line) => !said.has(line.stats[0])),
        ...lines.describe(alone, scope, true).filter((line) => !known.has(line.stats[0]))
      ]
    }
  })
  const instead = {}
  const more = linesBy(BEST_QUALITY, (place) =>
    at[place].whole.flatMap(({ stats: [stat], variant, values, texts }) => {
      const was = said.get(stat)?.values
      if (!was || values.every((value, hole) => value === was[hole])) {
        return []
      }
      const others = texts.map(renumbered).filter((text) => own.has(text))
      const text = renumbered(variant.text)
      if (others.some((other) => other !== text)) {
        instead[text] = others.filter((other) => other !== text)
      }
      return [
        {
          variant,
          values: values.map((value, hole) =>
            value === null ? null : String(Number((value - was[hole]).toFixed(4)))
          )
        }
      ]
    })
  )
  const added = linesBy(BEST_QUALITY, (place) => at[place].added)
  return more.length + added.length > 0
    ? {
        more: more.length ? more : undefined,
        instead: Object.keys(instead).length ? instead : undefined,
        lines: added.length ? added : undefined
      }
    : undefined
}

function costsAt(level, costs) {
  const said = costs.flatMap(({ Resource, ResourceString, Divisor }) => {
    const amount = level?.cost?.[Resource]
    return amount ? [ResourceString.replace('{0}', Number((amount / Divisor).toFixed(2)))] : []
  })
  return said.length > 0 ? said.join(', ') : null
}

/** Each says which of the skill's parts it changes; without that, all of them. */
const qualityStatsOf = (effect, place) =>
  listOf(effect.qualityStats).filter(({ 3: places }) => {
    const parts = listOf(places)
    return parts.length === 0 || parts.includes(place)
  })

function effectOf(effect, lines, costs, isAttack) {
  const count = Math.min(LEVELS, Math.max(1, listOf(effect.levels).length))
  const field = (name) => {
    const values = column(
      Array.from({ length: count }, (_, place) => effect.levels?.[place + 1]?.[name])
    )
    return values === null ? undefined : values
  }
  const cost = column(
    Array.from({ length: count }, (_, place) => costsAt(effect.levels?.[place + 1], costs))
  )
  return {
    about: effect.description ? plainText(effect.description) : undefined,
    // An attack takes the time of its weapon.
    cast: effect.support || isAttack ? undefined : effect.castTime,
    level: field('levelRequirement'),
    cost: cost ?? undefined,
    crit: field('critChance'),
    cooldown: field('cooldown'),
    uses: field('storedUses'),
    spirit: field('spiritReservationFlat'),
    speed: field('attackSpeedMultiplier'),
    attackTime: field('attackTime'),
    damage: allOfIt(field('baseMultiplier')),
    costMore: field('manaMultiplier'),
    parts: listOf(effect.statSets)
      .map((statSet, place) => partOf(statSet, lines, count, qualityStatsOf(effect, place)))
      .filter((part) => part.lines.length > 0 || part.crit || part.damage || part.quality)
  }
}

/** The tiers only Spirit gems have in the game's data. */
const SPIRIT_TIERS = [4, 8, 14]

/** The lowest uncut gem that gives it, by its kind. Tier 0 is of a gem no uncut gem gives. */
function uncutOf({ name, Tier: tier, gemType, tagString }) {
  if (!Number.isInteger(tier) || tier < 0) {
    throw new Error(`${name} has no tier: the data's format changed.`)
  }
  if (tier === 0) {
    return undefined
  }
  if (gemType === 'Support') {
    return ['support', tier]
  }
  const isSpirit = SPIRIT_TIERS.includes(tier)
  if (isSpirit && !tagString.includes('Persistent')) {
    throw new Error(`${name}: tier ${tier} is no longer only of Spirit gems.`)
  }
  return [isSpirit ? 'spirit' : 'skill', tier]
}

/** The one a person can have comes before one that only an item gives. */
const isOnlyFromItem = ([id, gem]) => /Unique|Triggered/.test(`${id}${gem.variantId}`)

export function gemRecords(dataFolder, lines) {
  const gems = readLuaTable(read(dataFolder, 'Gems.lua'))
  const costs = listOf(readLuaTable(read(dataFolder, 'Costs.lua')))
  const effects = new Map(
    readdirSync(path.join(dataFolder, 'Skills'))
      .filter((file) => /^(?:act|sup|other)/.test(file))
      .flatMap((file) => readLuaEntries(read(dataFolder, 'Skills', file), 'skills'))
  )
  const records = {}
  const ordered = Object.entries(gems).sort((a, b) => isOnlyFromItem(a) - isOnlyFromItem(b))
  for (const [id, gem] of ordered) {
    const main = effects.get(gem.grantedEffectId)
    if (!main || records[gem.name]) {
      continue
    }
    const more = [1, 2, 3, 4]
      .map((place) => effects.get(gem[`additionalGrantedEffectId${place}`]))
      .filter((effect) => effect && !effect.support && !effect.hidden)
    const isAttack = gem.tags?.attack === true
    records[gem.name] = {
      id,
      skill: gem.grantedEffectId,
      type: gem.gemType,
      tags: gem.tagString || undefined,
      support: main.support === true || undefined,
      req: [gem.reqStr, gem.reqDex, gem.reqInt],
      best: gem.naturalMaxLevel,
      uncut: uncutOf(gem),
      family: gem.gemFamily?.split(', '),
      needs: gem.weaponRequirements,
      ...effectOf(main, lines, costs, isAttack),
      more: more.length
        ? more.map((effect) => ({
            name: effect.name,
            ...effectOf(effect, lines, costs, isAttack)
          }))
        : undefined
    }
  }
  return records
}
