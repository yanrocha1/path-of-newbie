import { TABLE_NUMBERS, type PathNumbers, type TableNumber } from './path-numbers'

// The only rule for which numbers matter to whoever plays a build, and for what each change means. The
// AI is told by it, and the conversation, the card and the comparison draw by it.

/** `immune`: chaos damage does nothing, so there is no number to give. */
export type PathValue = number | 'immune' | null

export type PathCell = {
  readonly value: PathValue
  /** Null when the two cannot be told apart by a number. */
  readonly change: number | null
  /** Null when it is no better and no worse. */
  readonly tone: 'gain' | 'loss' | null
  /** It says the same as the first side. */
  readonly same: boolean
}
export type PathRow = {
  readonly id: TableNumber
  readonly before: PathValue
  /** One for each build beside the first. */
  readonly cells: readonly PathCell[]
}

type Facts = Pick<PathNumbers, 'values' | 'chaosImmune' | 'totalFrom'>
type Side = Facts & Pick<PathNumbers, 'damageFrom' | 'penalty'>

/** Less Energy Shield than this part of the whole pool comes with the pieces, and nobody counts on it. */
const LEAST_SHIELD = 0.1

/** With Chaos Inoculation life is always 1. Immune by something else, life still keeps it alive. */
const isInoculated = ({ chaosImmune, values }: Facts): boolean =>
  chaosImmune && (values.life ?? 1) <= 1

function usesShield(side: Facts): boolean {
  const { life, energy_shield: shield } = side.values
  return (
    shield === null ||
    (shield > 0 &&
      (isInoculated(side) || life === null || shield >= (life + shield) * LEAST_SHIELD))
  )
}

/** Which numbers say something of this build. Only what the engine proves to say nothing is left out,
 *  and the screen still has it one click away. */
export function numbersThatMatter(side: Facts): readonly TableNumber[] {
  const { values, chaosImmune, totalFrom } = side
  const hasTotal = values.total_dps !== null
  // One minion's damage, or the player's own hit, says little where all the minions together are known.
  const isMainApart = totalFrom !== 'minion' && values.main_skill_dps !== values.total_dps
  const isOut: Partial<Record<TableNumber, boolean>> = {
    total_dps: !hasTotal,
    main_skill_dps: hasTotal && !isMainApart,
    explosion_dps: values.explosion_dps === null,
    life: isInoculated(side),
    energy_shield: !usesShield(side),
    spirit_left: (values.spirit_left ?? 0) >= 0,
    max_chaos_hit: chaosImmune,
    chaos_resistance: chaosImmune
  }
  return TABLE_NUMBERS.filter((id) => isOut[id] !== true)
}

/** Less than this part of a number is nothing to win or to lose. */
const NOTICED = 0.01
/** They only serve what the build asks for, which is told apart. */
const ONLY_ASKED: ReadonlySet<TableNumber> = new Set(['strength', 'dexterity', 'intelligence'])
const CHAOS: ReadonlySet<TableNumber> = new Set(['max_chaos_hit', 'chaos_resistance'])
const ELEMENTAL: ReadonlySet<TableNumber> = new Set([
  'fire_resistance',
  'cold_resistance',
  'lightning_resistance'
])

export const isPercent = (id: TableNumber): boolean => id.endsWith('_resistance')

const valueOf = ({ values, chaosImmune }: Facts, id: TableNumber): PathValue =>
  chaosImmune && CHAOS.has(id) ? 'immune' : values[id]

/** What each side counts is not the same thing. */
function isApart(id: TableNumber, one: Side, other: Side): boolean {
  if (id === 'total_dps') {
    return (one.totalFrom === 'minion') !== (other.totalFrom === 'minion')
  }
  if (id === 'main_skill_dps') {
    return one.damageFrom !== other.damageFrom
  }
  // Another penalty changes the number without the build having changed.
  return ELEMENTAL.has(id) && one.penalty !== other.penalty
}

function cellOf(id: TableNumber, first: Side, side: Side): PathCell {
  const [before, value] = [valueOf(first, id), valueOf(side, id)]
  const apart = isApart(id, first, side)
  const change =
    typeof before === 'number' && typeof value === 'number' && !apart ? value - before : null
  const isNeutral =
    ONLY_ASKED.has(id) ||
    // It is 1 by choice, which is no loss.
    (id === 'life' && isInoculated(first) !== isInoculated(side)) ||
    (change !== null &&
      !isPercent(id) &&
      Math.abs(change) < Math.abs(typeof before === 'number' ? before : 0) * NOTICED)
  return {
    value,
    change,
    tone: isNeutral || !change ? null : change > 0 ? 'gain' : 'loss',
    same: before === value && (!apart || before === null)
  }
}

const isOfMinions = ({ totalFrom, damageFrom }: Side): boolean =>
  (totalFrom ?? damageFrom) === 'minion'

export type PathTable = {
  /** What matters to one of them and is not the same in all. */
  readonly changed: readonly PathRow[]
  readonly rest: readonly PathRow[]
  /** One side has Chaos Inoculation and another does not. */
  readonly isInoculationApart: boolean
  /** The damage is of the player on one side and of the minions on another. */
  readonly isDamageApart: boolean
}

/** Beside a build with an explosion, one without it has none: that is zero, and may be a loss. */
function withExplosion(sides: readonly Side[]): readonly Side[] {
  return sides.every(({ values }) => values.explosion_dps === null)
    ? sides
    : sides.map((side) => ({
        ...side,
        values: { ...side.values, explosion_dps: side.values.explosion_dps ?? 0 }
      }))
}

export function pathTable(first: Side, others: readonly Side[]): PathTable {
  const [now, ...options] = withExplosion([first, ...others]) as [Side, ...Side[]]
  const matters = new Set([now, ...options].flatMap(numbersThatMatter))
  const ids = TABLE_NUMBERS.filter(
    (id) => id !== 'explosion_dps' || now.values.explosion_dps !== null
  )
  const rows = ids.map((id): PathRow => ({
    id,
    before: valueOf(now, id),
    cells: options.map((option) => cellOf(id, now, option))
  }))
  const isChanged = ({ id, cells }: PathRow): boolean =>
    matters.has(id) && cells.some(({ same }) => !same)
  return {
    changed: rows.filter(isChanged),
    rest: rows.filter((row) => !isChanged(row)),
    isInoculationApart: options.some((option) => isInoculated(option) !== isInoculated(now)),
    isDamageApart: options.some((option) => isOfMinions(option) !== isOfMinions(now))
  }
}

/** Where a build wins and where it loses against another. `unknown`: not informed for one of the two. */
export function winsAndLosses(
  now: Side,
  then: Side
): Readonly<Record<'better' | 'worse' | 'unknown', readonly TableNumber[]>> {
  const { changed } = pathTable(now, [then])
  const ids = (of: (row: PathRow, cell: PathCell) => boolean): readonly TableNumber[] =>
    changed.filter((row) => of(row, row.cells[0]!)).map(({ id }) => id)
  return {
    better: ids((_, { tone }) => tone === 'gain'),
    worse: ids((_, { tone }) => tone === 'loss'),
    unknown: ids(({ before }, { value }) => before === null || value === null)
  }
}

const MOST_HIGHLIGHTS = 4

/** The size of a change beside what there was. */
const weight = ({ before, cells }: PathRow): number => {
  const change = cells[0]?.change ?? null
  return change === null
    ? 0
    : Math.abs(change) / Math.max(typeof before === 'number' ? Math.abs(before) : 0, 1)
}

/** Three or four numbers of a path, the ones that matter most first. */
export function pathHighlights(before: Side, after: Side): readonly PathRow[] {
  const { changed, rest } = pathTable(before, [after])
  const matters = new Set([before, after].flatMap(numbersThatMatter))
  const rows = [...changed, ...rest.filter(({ id }) => matters.has(id))]
  const told = (id: TableNumber): readonly PathRow[] =>
    rows.filter((row) => row.id === id && (row.before !== null || row.cells[0]?.value !== null))
  const { life, energy_shield: shield } = after.values
  const pool: TableNumber =
    !isInoculated(after) && (life ?? 0) >= (shield ?? 0) ? 'life' : 'energy_shield'
  const [total, main] = [told('total_dps'), told('main_skill_dps')]
  const explosion = told('explosion_dps')
  const damage = total.some(({ cells }) => cells[0]?.change !== null) || main.length === 0
  const first = [...(damage ? total : main), ...explosion, ...told('effective_life'), ...told(pool)]
  // The price of a path is never left for the whole table.
  const left = changed.filter((row) => row.cells[0]?.tone !== null && !first.includes(row))
  const isLoss = ({ cells }: PathRow): number => Number(cells[0]?.tone === 'loss')
  const heaviest = left.toSorted(
    (one, other) => isLoss(other) - isLoss(one) || weight(other) - weight(one)
  )
  return [...first, ...heaviest].slice(0, MOST_HIGHLIGHTS)
}
