import { numbersText, saysSomething, type NumbersTable } from '../../../shared/poe2/build-tools'
import {
  TABLE_NUMBERS,
  type PathNumbers,
  type TableNumber,
  type TableValues
} from '../../../shared/poe2/paths'
import { FIRST_AT_THE_END, OWN_SLOTS, type OwnSlot } from '../../../shared/poe2/live'
import { isSameDamage, numberIn } from '../../../shared/poe2/live/character-shots'
import type {
  CharacterShot,
  PiecesChange,
  ShotNumber
} from '../../../shared/poe2/live/character-shots'
import type { ChosenBuild, PersonNow } from './choose-build'
import type { MeasuredBuild } from './measure-build'
import { comparison, knownStats, shortOf } from './told-numbers'
import { ToolRefused } from './tool-refused'

const COLUMN: Readonly<Partial<Record<ShotNumber, TableNumber>>> = {
  life: 'life',
  shield: 'energy_shield',
  damage: 'total_dps',
  explosion: 'explosion_dps',
  fire: 'fire_resistance',
  cold: 'cold_resistance',
  lightning: 'lightning_resistance',
  chaos: 'chaos_resistance',
  mana: 'mana'
}
const ELEMENTS = [
  ['fire', 'Fire'],
  ['cold', 'Cold'],
  ['lightning', 'Lightning']
] as const
const LIMIT = 75
/** A smaller fall is the price of any change. */
const FELL = 0.95

export const HOW_TO_COPY =
  'To tell the app what they wear: open "Conferir minhas peças" ("Check my items") in the "Jogando" ("Playing") tab, point at each piece in the game and press Ctrl+C.'

const valuesOf = (shot: CharacterShot, other = shot): Partial<TableValues> =>
  Object.fromEntries(
    Object.entries(COLUMN).map(([id, column]) => [
      column,
      numberIn(shot, other, id as ShotNumber) ?? null
    ])
  )
const totalFrom = ({ damageOf }: CharacterShot): PathNumbers['totalFrom'] =>
  damageOf === 'minions' ? 'minion' : 'player'

/** The same table as every comparison, so the conversation draws it and no AI copies a number wrong. */
function changeTable(change: PiecesChange, whole: PathNumbers): NumbersTable {
  const { before, now } = change
  if (!before) {
    return { now: { ...whole, values: { ...whole.values, ...valuesOf(now) } }, options: [] }
  }
  const [was, is] = [valuesOf(before, now), valuesOf(now, before)]
  // Only what is known of both moments: the rest did not appear with the pieces.
  const isSame = isSameDamage(before, now)
  const both = (values: Partial<TableValues>): TableValues =>
    Object.fromEntries(
      TABLE_NUMBERS.map((id) => [
        id,
        typeof was[id] === 'number' &&
        typeof is[id] === 'number' &&
        (id !== COLUMN.damage || isSame)
          ? values[id]
          : null
      ])
    ) as TableValues
  return {
    now: { ...whole, level: before.level, totalFrom: totalFrom(before), values: both(was) },
    options: [{ ...whole, draft: 'now', name: '', totalFrom: totalFrom(now), values: both(is) }]
  }
}

/** The one thing to say first, in the order in which it hurts. Found here and not by the AI. */
export function worstProblem(
  { stats }: Pick<MeasuredBuild, 'stats'>,
  {
    level,
    short,
    change
  }: {
    readonly level: number
    readonly short: readonly string[]
    readonly change: PiecesChange | null
  }
): string {
  const [lack] = short
  if (lack) {
    return lack
  }
  const isEnd = level >= FIRST_AT_THE_END
  const asked = isEnd ? LIMIT : 0
  const [lowest] = ELEMENTS.flatMap(([id, name]) => {
    const { value } = stats.resistances[id]
    return value !== null && value < asked ? [{ name, value: Math.round(value) }] : []
  }).toSorted((a, b) => a.value - b.value)
  if (lowest) {
    return `${lowest.name} resistance is ${lowest.value}%, ${asked - lowest.value} short of ${asked}%.`
  }
  const before = change?.before
  if (change && before) {
    for (const [id, name] of [
      ['life', 'Life'],
      ['damage', 'Damage'],
      ['explosion', 'The explosion of Herald of Chayula, an estimate,']
    ] as const) {
      const [was, is] = [numberIn(before, change.now, id), numberIn(change.now, before, id)]
      const isSame = id !== 'damage' || isSameDamage(before, change.now)
      if (isSame && was !== undefined && is !== undefined && is < was * FELL) {
        return `${name} fell from ${was} to ${is} with the new items.`
      }
    }
  }
  const chaos = stats.resistances.chaos.value
  if (isEnd && !stats.chaosImmune && chaos !== null && chaos < 0) {
    return `Chaos resistance is ${Math.round(chaos)}%.`
  }
  return ELEMENTS.some(([id]) => stats.resistances[id].value === null)
    ? 'None found, but the elemental resistances are not informed: how far they are in the campaign is not known. Ask what the game shows.'
    : 'None found.'
}

/** Places the build fills at their level and whose piece the person did not keep. */
export function placesNotKept(person: Exclude<PersonNow, string>): readonly OwnSlot[] {
  const { build } = person.saved
  const set = build.sets.items.find(({ id }) => id === String(person.stage.itemSet))
  const kept = new Set(person.own.pieces.map(({ slot }) => slot))
  return OWN_SLOTS.filter((slot) => !slot.endsWith('Swap') && set?.slots[slot] && !kept.has(slot))
}

export function reviewText(of: {
  readonly person: Exclude<PersonNow, string>
  readonly chosen: ChosenBuild
  readonly measured: MeasuredBuild
  readonly change: PiecesChange | null
}): string {
  const { person, chosen, measured, change } = of
  const { now: whole } = comparison(chosen, measured, [])
  const missing = placesNotKept(person)
  const known = { ...measured, stats: knownStats(chosen, measured) }
  const table = change ? changeTable(change, whole) : { now: whole, options: [] }
  const isShown = saysSomething(table)
  return [
    numbersText(table, isShown),
    ...(change?.before
      ? []
      : [
          'How they were before these items is not informed. Give the numbers of now and say in a few words that there is no before to compare.'
        ]),
    `The worst problem: ${worstProblem(known, {
      level: person.own.level,
      short: shortOf(known).filter((line) => line.startsWith('It is short')),
      change
    })}`,
    missing.length > 0
      ? `Items not known to the app: ${missing.join(', ')}. They count as empty, so the real numbers may be higher. ${HOW_TO_COPY}`
      : 'Every item the build asks for is known.',
    ...chosen.notes,
    `${isShown ? 'The player already sees this table: write no other.' : 'No number that matters changed, so the player sees no table: say so in words.'} Answer in this order: whether it got better or worse, the worst problem, and one single step to take against it. Name the items missing in a few words: to copy them is the step only when no problem was found.`
  ].join('\n')
}

export function knownPerson(person: PersonNow): Exclude<PersonNow, string> {
  if (typeof person === 'string') {
    throw new ToolRefused('The app no longer knows the player. Try again in a moment.')
  }
  return person
}
