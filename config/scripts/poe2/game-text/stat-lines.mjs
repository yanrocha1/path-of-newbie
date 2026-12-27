// The game's own rules for writing a number as a sentence, as Path of Building keeps them.
// The numbers follow its Modules/StatDescriber.lua.
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { listOf, readLuaTable } from './lua-data.mjs'

const round = (value, digits = 0) => {
  const by = 10 ** digits
  return Math.floor(value * by + 0.5) / by
}
const over =
  (by, digits = null) =>
  (value) =>
    digits === null ? value / by : round(value / by, digits)
const times = (by) => (value) => value * by

const HANDLERS = {
  negate: times(-1),
  negate_and_double: times(-2),
  invert_chance: (value) => 100 - value,
  divide_by_two_0dp: over(2, 0),
  divide_by_three: over(3),
  divide_by_four: over(4),
  divide_by_five: over(5),
  divide_by_six: over(6),
  divide_by_ten_0dp: over(10, 0),
  divide_by_ten_1dp: over(10, 1),
  divide_by_ten_1dp_if_required: over(10, 1),
  divide_by_twelve: over(12),
  divide_by_fifteen_0dp: over(15, 0),
  divide_by_twenty: over(20),
  divide_by_twenty_then_double_0dp: (value) => round(value / 20) * 2,
  divide_by_fifty: over(50),
  divide_by_one_hundred: over(100),
  divide_by_one_hundred_0dp: over(100, 0),
  divide_by_one_hundred_1dp: over(100, 1),
  divide_by_one_hundred_2dp: over(100, 2),
  divide_by_one_hundred_2dp_if_required: over(100, 2),
  divide_by_one_hundred_and_negate: over(-100),
  divide_by_one_thousand: over(1000),
  divide_by_ten_thousand_1dp: over(10_000, 1),
  per_minute_to_per_second: (value) => Math.floor((value / 60) * 10) / 10,
  per_minute_to_per_second_0dp: over(60, 0),
  per_minute_to_per_second_1dp: over(60, 1),
  per_minute_to_per_second_2dp: over(60, 2),
  per_minute_to_per_second_2dp_if_required: over(60, 2),
  milliseconds_to_seconds: over(1000),
  milliseconds_to_seconds_halved: over(2000),
  milliseconds_to_seconds_0dp: over(1000, 0),
  milliseconds_to_seconds_1dp: over(1000, 1),
  milliseconds_to_seconds_2dp: over(1000, 2),
  milliseconds_to_seconds_2dp_if_required: over(1000, 2),
  deciseconds_to_seconds: over(10),
  '30%_of_value': times(0.3),
  '60%_of_value': times(0.6),
  one_hundred_divide_by_value: (value) => round(100 / value, 2),
  multiplicative_damage_modifier: (value) => 100 + value,
  multiplicative_permyriad_damage_modifier: (value) => 100 + value / 100,
  times_one_point_five: times(1.5),
  double: times(2),
  multiply_by_four: times(4),
  multiply_by_four_and_negate: times(-4),
  multiply_by_ten: times(10),
  times_twenty: times(20),
  multiply_by_one_hundred: times(100),
  plus_two_hundred: (value) => value + 200,
  subtract_one: (value) => value - 1,
  add_one: (value) => value + 1
}
/** These say something of the line, not of its number. */
const SILENT = new Set(['reminderstring', 'canonical_line', 'canonical_stat'])

/** The number the sentence shows, or null when the sentence shows a name in its place. */
export function shownValue(value, handlers) {
  let shown = value
  for (const handler of handlers) {
    if (SILENT.has(handler)) {
      continue
    }
    const change = HANDLERS[handler]
    if (!change) {
      return null
    }
    shown = change(shown)
  }
  return Number(shown.toFixed(4))
}

/** "[Ailment|Ailments]" is a word with a page of its own in the game; the screen shows the last part. */
export const plainText = (text) =>
  text.replace(/\[(?:[^[\]|]*\|)*([^[\]|]*)\]/g, '$1').replaceAll('%%', '%')

const HOLE = /\{(\d?)(?::([+-]?)d?)?\}/g

/** One written variant: which numbers it is for, and its text with `{0}` where each one goes. */
function variantOf(raw) {
  const handlers = {}
  for (const { k, v } of listOf(raw)) {
    // `k` of a line without a number in it carries no place.
    if (typeof v === 'number') {
      ;(handlers[v - 1] ??= []).push(k)
    }
  }
  const signed = new Set()
  const text = plainText(raw.text).replace(HOLE, (_, place, sign) => {
    const at = Number(place || 0)
    if (sign === '+') {
      signed.add(at)
    }
    return `{${at}}`
  })
  return {
    limits: listOf(raw.limit).map((limit) => [limit[1], limit[2]]),
    handlers,
    signed,
    text,
    ofQuality: raw.gem_quality === true
  }
}

export class StatLines {
  #folder
  #scopes = new Map()

  constructor(dataFolder) {
    this.#folder = path.join(dataFolder, 'StatDescriptions')
  }

  #scope(name) {
    const known = this.#scopes.get(name)
    if (known) {
      return known
    }
    const file = `${name.replace(/^specific_skill_stat_descriptions\//, '')}.lua`
    const own = path.join(this.#folder, 'Specific_Skill_Stat_Descriptions', file)
    const raw = readLuaTable(
      readFileSync(existsSync(own) ? own : path.join(this.#folder, file), 'utf8')
    )
    const { parent, ...rest } = raw
    const described = listOf(rest).map((entry) => ({
      stats: listOf(entry.stats),
      variants: listOf(entry[1])
        .filter((variant) => typeof variant.text === 'string')
        .map(variantOf)
    }))
    const byStat = new Map(
      Object.entries(rest).flatMap(([stat, place]) =>
        typeof place === 'number' ? [[stat, place - 1]] : []
      )
    )
    const scope = { described, byStat, parents: parent ? this.scopes(parent) : [] }
    this.#scopes.set(name, scope)
    return scope
  }

  /** The nearest first. */
  scopes(name) {
    const scope = this.#scope(name)
    return [scope, ...scope.parents]
  }

  /** The sentences these numbers make, in the game's order; `texts` has every way to say each. */
  describe(numbers, scopeName, ofQuality = false) {
    const scopes = this.scopes(scopeName)
    const found = new Map()
    for (const [stat, value] of numbers) {
      const depth = value === 0 ? -1 : scopes.findIndex((scope) => scope.byStat.has(stat))
      const order = scopes[depth]?.byStat.get(stat)
      const entry = order === undefined ? undefined : scopes[depth].described[order]
      if (entry && entry.variants.length > 0) {
        found.set(entry.stats[0], { entry, depth, order })
      }
    }
    return [...found.values()]
      .sort((a, b) => b.depth - a.depth || a.order - b.order)
      .flatMap(({ entry }) => {
        const raw = entry.stats.map((stat) => numbers.get(stat) ?? 0)
        const variant = entry.variants.find(
          ({ limits, ofQuality: forQuality }) =>
            (ofQuality || !forQuality) && limits.every((limit, at) => isWithin(raw[at], limit))
        )
        return variant
          ? [
              {
                stats: entry.stats,
                variant,
                values: valuesOf(raw, variant),
                texts: entry.variants.map(({ text }) => text)
              }
            ]
          : []
      })
  }
}

export function isWithin(value, [least, most]) {
  return least === '!'
    ? value !== most
    : (least === '#' || value >= least) && (most === '#' || value <= most)
}

function valuesOf(raw, { handlers, signed }) {
  return raw.map((value, at) => {
    const shown = shownValue(value, handlers[at] ?? [])
    return shown === null ? null : signed.has(at) && shown >= 0 ? `+${shown}` : String(shown)
  })
}
