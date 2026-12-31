import type { Poe2AskedBy, Poe2Attribute, Poe2BuildAsks, Poe2Need } from '../engine'
import type { CopiedHead } from '../copied-item'
import type { OwnSlot } from './own-pieces'

/** What the numbers of the person are made of: only theirs, some of the build's, all of the build's,
 *  or only the few pieces they told of. */
export type AheadOf = 'mine' | 'lent' | 'build' | 'some'

/** The nearest thing the build will ask that the person does not have. */
export type AheadLack = {
  readonly what: Poe2Need
  /** The level of the character when it is asked. */
  readonly level: number
  /** The stage of the build that asks it, when it is not the one of now. */
  readonly stage: string | null
  readonly need: number
  readonly has: number
  readonly by: Poe2AskedBy | null
  /** What the points of the build not taken yet give of it. */
  readonly points: { readonly count: number; readonly gives: number } | null
  /** A reward of the campaign may be enough. */
  readonly unsure: boolean
  /** The rewards nobody knows of may give this much of what lacks: never all of it. */
  readonly maybe?: number
  readonly of: AheadOf
}

/** What the skills the person can already use ask of Spirit, when it is more than they have. */
export type SpiritShort = {
  readonly asked: number
  readonly has: number
  /** What to turn off so that the rest fits, and no more than the best case needs; empty when nothing
   *  can be. */
  readonly off: readonly { readonly name: string; readonly spirit: number }[]
  readonly unsure: boolean
  /** The rewards nobody knows of may give this much of what lacks: never all of it. */
  readonly maybe?: number
  readonly of: AheadOf
}

export type LiveAhead = { readonly next: AheadLack | null; readonly spirit: SpiritShort | null }
export const NOTHING_AHEAD: LiveAhead = { next: null, spirit: null }

/** One way to get what will lack, measured on the person as they are now. */
export type WhereToGet = {
  readonly slot: OwnSlot
  /** Null when the piece there is the build's. */
  readonly own: CopiedHead | null
  readonly lines: readonly string[]
  readonly instead: string | null
  readonly gives: number
  readonly left: number
}
export type AheadWhere = {
  /** The lack the rows are about; it may have changed since the person asked. */
  readonly of: AheadLack | null
  readonly rows: readonly WhereToGet[]
  /** Some of it could not be measured now: the rows are not all there is. */
  readonly missed?: true
}

export type StageAsks = {
  readonly key: string
  /** The first level of the stage. */
  readonly level: number
  /** The first level of the one after it. */
  readonly until: number | null
  readonly asks: Poe2BuildAsks
}

const ATTRIBUTES = ['str', 'dex', 'int'] as const
/** Each support asks this much of its attribute. */
const OF_A_SUPPORT = 5

type Need = { readonly need: number; readonly by: Poe2AskedBy | null }
const NONE: Need = { need: 0, by: null }
const more = (a: Need, b: Need): Need => (b.need > a.need ? b : a)

/** What the stage asks of one attribute at this level: the one that asks the most. */
function attributeAt(asks: Poe2BuildAsks, what: Poe2Attribute, level: number): Need {
  const gems = asks.gems.map(({ name, steps }): Need => {
    const step = steps.findLast(({ from }) => from <= level)
    return step ? { need: step[what], by: { gem: name } } : NONE
  })
  const pieces = asks.pieces
    .filter(({ from }) => from <= level)
    .map((piece): Need => ({ need: piece[what], by: { slot: piece.slot } }))
  const supports = asks.supports.filter(
    ({ from, attribute }) => from <= level && attribute === what
  )
  return [...gems, ...pieces, { need: supports.length * OF_A_SUPPORT, by: null }].reduce(more, NONE)
}

const usedAt = (asks: Poe2BuildAsks, level: number): Poe2BuildAsks['spiritOf'] =>
  asks.spiritOf.filter(({ from }) => from <= level)

const sumOf = (skills: Poe2BuildAsks['spiritOf']): number =>
  skills.reduce((sum, { spirit }) => sum + spirit, 0)

function spiritAt(asks: Poe2BuildAsks, level: number): Need {
  const used = usedAt(asks, level)
  const last = used.toSorted((a, b) => b.from - a.from || b.spirit - a.spirit)[0]
  return { need: sumOf(used), by: last ? { gem: last.name } : null }
}

export const needAt = (asks: Poe2BuildAsks, what: Poe2Need, level: number): Need =>
  what === 'spirit' ? spiritAt(asks, level) : attributeAt(asks, what, level)

/** The levels at which a stage begins to ask for something new, from the nearest. */
function momentsOf({ level, until, asks }: StageAsks, after: number): readonly number[] {
  const froms = [
    level,
    ...asks.gems.flatMap(({ steps }) => steps.map(({ from }) => from)),
    ...[...asks.supports, ...asks.pieces, ...asks.spiritOf].map(({ from }) => from)
  ]
  return [...new Set(froms)]
    .filter((from) => from > after && from >= level && (until === null || from < until))
    .toSorted((a, b) => a - b)
}

export type Having = {
  readonly level: number
  readonly has: Readonly<Record<Poe2Need, number>>
  /** What the person is already asked for: only what goes beyond it is still to come. */
  readonly now: Poe2BuildAsks
  readonly plain: boolean
}

/** The nearest lack of one stage, and the largest when two come at the same level. */
export function lackIn(
  stage: StageAsks,
  { level: now, has, now: asked, plain }: Having
): Pick<AheadLack, 'what' | 'level' | 'need' | 'has' | 'by'> | null {
  const needs: readonly Poe2Need[] =
    plain && stage.asks.plain ? [...ATTRIBUTES, 'spirit'] : ['spirit']
  for (const level of momentsOf(stage, now)) {
    const [found] = needs
      .flatMap((what) => {
        const { need, by } = needAt(stage.asks, what, level)
        return need > has[what] && need > needAt(asked, what, now).need
          ? [{ what, level, need, has: has[what], by }]
          : []
      })
      .toSorted((a, b) => b.need - b.has - (a.need - a.has))
    if (found) {
      return found
    }
  }
  return null
}

/** What the points of the stage the person has not taken give of an attribute. */
export function pointsToCome(
  asks: Poe2BuildAsks,
  what: Poe2Need,
  taken: readonly number[] | null
): AheadLack['points'] {
  if (what === 'spirit' || !taken) {
    return null
  }
  const mine = new Set(taken)
  const left = asks.points.filter((point) => !mine.has(point.id) && point[what] > 0)
  return left.length > 0
    ? { count: left.length, gives: left.reduce((sum, point) => sum + point[what], 0) }
    : null
}

/** What to turn off: the smallest one that is enough, or the largest ones until it is. */
export function whatToTurnOff(
  skills: Poe2BuildAsks['spiritOf'],
  short: number
): SpiritShort['off'] {
  const gems = skills.filter(({ isGem }) => isGem).toSorted((a, b) => b.spirit - a.spirit)
  const enough = gems.findLast(({ spirit }) => spirit >= short)
  if (enough) {
    return [{ name: enough.name, spirit: enough.spirit }]
  }
  const off: { name: string; spirit: number }[] = []
  let left = short
  for (const { name, spirit } of gems) {
    if (left > 0) {
      off.push({ name, spirit })
      left -= spirit
    }
  }
  return left > 0 ? [] : off
}

/** What does not fit of Spirit at this level. Null when everything does. */
export function spiritShortOf(
  asks: Poe2BuildAsks,
  has: number,
  level: number | null,
  /** The most the rewards of the campaign nobody knows of may still give. */
  left = 0
): Pick<SpiritShort, 'asked' | 'has' | 'off' | 'unsure' | 'maybe'> | null {
  const used = level === null ? asks.spiritOf : usedAt(asks, level)
  const asked = used.length === asks.spiritOf.length ? asks.spiritAsked : sumOf(used)
  const short = asked - has
  if (short <= 0) {
    return null
  }
  const unsure = short <= left
  return {
    asked,
    has,
    off: whatToTurnOff(used, unsure ? short : short - left),
    unsure,
    ...(!unsure && left > 0 && { maybe: left })
  }
}
