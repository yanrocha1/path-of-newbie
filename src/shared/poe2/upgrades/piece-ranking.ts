import type {
  Poe2JudgedPlace,
  Poe2PieceAnswer,
  Poe2PieceJudgement
} from '../engine/piece-judgement'
import type { SearchGoal } from '../trade/item-search'
import { solvedBy, worthOf } from './gain'

/** `currency` is the word the text brings, like `exalted`. */
export type PiecePrice = { readonly amount: number; readonly currency: string }

export type JudgedCopy = {
  readonly raw: string
  readonly judgement: Poe2PieceJudgement
  /** Whether the person still cannot use it, by what the game or their level says. Without it, the
   *  judgement tells. */
  readonly later?: boolean
}

export type RankedPiece = JudgedCopy & {
  /** 1 is the best. Pieces as good as each other share it, and those this order says nothing about
   *  come last without one: for `cannot-tell`, the judgement has the reason. */
  readonly rank: number | null
  /** Where it does best in this order, or the place asked for; null when nothing measured it. */
  readonly place: Poe2JudgedPlace | null
  /** With the new runes, when it is only better with them. */
  readonly change: Poe2JudgedPlace['change'] | null
  /** Of the minions, when they are the ones who fight. */
  readonly damage: number | null
  readonly toughness: number | null
  /** `takes`: it gives damage or toughness, but takes something else away. `later`: whatever it gives,
   *  the person cannot use it yet. */
  readonly group: 'gives' | 'takes' | 'later' | 'nothing' | 'cannot-tell'
  /** What the seller wrote in it; null when the text does not say. */
  readonly price: PiecePrice | null
}

export type RankingOptions = {
  readonly by: 'best' | 'damage' | 'toughness' | 'price' | 'value'
  readonly goal?: SearchGoal
  /** What one of each currency is worth, all in the same one. Without it, only prices in the same
   *  currency can be compared. */
  readonly rates?: Readonly<Record<string, number>>
}

type Unranked = Omit<RankedPiece, 'rank'> & { readonly comparable: boolean }

const GIVES_NOTHING: readonly Poe2PieceAnswer[] = ['not-better', 'cannot-tell']
const GROUPS: readonly RankedPiece['group'][] = [
  'gives',
  'takes',
  'later',
  'nothing',
  'cannot-tell'
]
/** Less than this nobody feels, so it does not make one piece better than another either. */
const FELT = 0.01
/** Whoever loses all of it, or more by an odd number, has no logarithm to compare. */
const MOST_LOST = -0.99
const kept = (share: number | null): number | null => share && Math.max(share, MOST_LOST)

export function priceIn(raw: string): PiecePrice | null {
  const note = /^\s*Note: *~(?:b\/o|price) +(\d+(?:\.\d+)?)(?:\/(\d+))? +(\S+)\s*$/m.exec(raw)
  if (!note) {
    return null
  }
  const amount = Number(note[1]) / Number(note[2] ?? 1)
  return Number.isFinite(amount) && amount > 0 ? { amount, currency: note[3] } : null
}

/** The pieces the person copied, the best for the build first. Each gain is of that piece alone in
 *  the build of today, so two of them do not add up. What it does in the second weapon set is about
 *  another skill, so it only has a rank in `rankBySlot`. */
export function rankPieces(
  copies: readonly JudgedCopy[],
  options: RankingOptions
): readonly RankedPiece[] {
  return inOrder(
    withoutRepeats(copies).map((copy) => measured(copy, options.by, null)),
    options
  )
}

/** The same, for each place on its own: a ring does not take the place of a pair of boots. A piece
 *  that fits in two is in both. */
export function rankBySlot(
  copies: readonly JudgedCopy[],
  options: RankingOptions
): ReadonlyMap<string, readonly RankedPiece[]> {
  const bySlot = new Map<string, Unranked[]>()
  for (const copy of withoutRepeats(copies)) {
    for (const { slot } of copy.judgement.places) {
      bySlot.set(slot, [...(bySlot.get(slot) ?? []), measured(copy, options.by, slot)])
    }
  }
  return new Map([...bySlot].map(([slot, pieces]) => [slot, inOrder(pieces, options)]))
}

const withoutRepeats = (copies: readonly JudgedCopy[]): readonly JudgedCopy[] => [
  ...new Map(copies.map((copy) => [copy.raw.trim(), copy])).values()
]

function inOrder(
  pieces: readonly Unranked[],
  { by, goal = 'both', rates }: RankingOptions
): readonly RankedPiece[] {
  const worth = ({ change, judgement }: Unranked): number => {
    if (!change) {
      return -Infinity
    }
    const { damage, hits, toughness } = change.gain
    const gain = {
      ...change.gain,
      damage: kept(damage),
      hits: kept(hits),
      toughness: kept(toughness)
    }
    return worthOf(gain, goal, judgement.minion)
  }
  const cost = priceScale(pieces, rates)
  // Something that does not work today goes before any number.
  const solved = ({ change }: Unranked): number => (by === 'best' && change ? solvedBy(change) : 0)
  /** Null when this order says nothing about it. What gives nothing is always cheap. */
  const score = (piece: Unranked): number | null => {
    if (piece.group === 'cannot-tell' || !piece.change || !piece.comparable) {
      return null
    }
    if (by === 'best') {
      return worth(piece)
    }
    if (by === 'damage' || by === 'toughness') {
      return piece[by]
    }
    const price = piece.group === 'nothing' ? null : cost(piece)
    if (price === null || by === 'price') {
      return price && -price
    }
    return worth(piece) < FELT ? null : worth(piece) / price
  }
  const byGroup = (a: Unranked, b: Unranked): number =>
    GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group)
  const scored = pieces
    .map((piece) => ({ piece, score: score(piece) }))
    .toSorted(
      (a, b) =>
        Number(a.score === null) - Number(b.score === null) ||
        (by === 'best' ? byGroup(a.piece, b.piece) : 0) ||
        more(solved(a.piece), solved(b.piece)) ||
        more(a.score ?? 0, b.score ?? 0) ||
        byGroup(a.piece, b.piece) ||
        more(worth(a.piece), worth(b.piece))
    )
  let first = { rank: 1, score: Infinity, group: '', solves: 0 }
  return scored.map(({ piece: { comparable: _comparable, ...piece }, score: now }, at) => {
    const solves = solved({ ...piece, comparable: true })
    if (now === null) {
      return { ...piece, rank: null }
    }
    const felt = by === 'price' || by === 'value' ? Math.abs(first.score) * FELT : FELT
    const isTied =
      Math.abs(first.score - now) < felt &&
      (by !== 'best' || (first.group === piece.group && first.solves === solves))
    if (!isTied) {
      first = { rank: at + 1, score: now, group: piece.group, solves }
    }
    return { ...piece, rank: first.rank }
  })
}

/** `Infinity - Infinity` is no number, and a sort needs one. */
const more = (a: number, b: number): number => (a === b ? 0 : b > a ? 1 : -1)

function measured(
  { raw, judgement, later }: JudgedCopy,
  by: RankingOptions['by'],
  slot: string | null
): Unranked {
  const { places, withRunes, minion } = judgement
  const numbersOf = (place: Poe2JudgedPlace) => {
    const { gain } = (place === places[0] && withRunes ? withRunes : place).change
    return { damage: (minion ? gain.hits : gain.damage) ?? 0, toughness: gain.toughness ?? 0 }
  }
  const main = places.filter(({ otherSetSkill }) => otherSetSkill === null)
  // Good only in the second set, it is not a bad piece: what it does in the main one says nothing.
  const onlyInOtherSet =
    places[0]?.otherSetSkill != null && main.every(({ answer }) => GIVES_NOTHING.includes(answer))
  const mainFits = onlyInOtherSet ? [] : main
  const fits = slot === null ? mainFits : places.filter((one) => one.slot === slot)
  // The places come with the best answer first, which is not always the one with most damage.
  const [place = places[0] ?? null] =
    by === 'damage' || by === 'toughness'
      ? fits.toSorted((a, b) => numbersOf(b)[by] - numbersOf(a)[by])
      : fits
  const runes = place === places[0] ? withRunes : null
  const { damage = null, toughness = null } = place ? numbersOf(place) : {}
  const unknown = slot === null && judgement.answer === 'cannot-tell'
  const answer = runes || unknown || !place ? judgement.answer : place.answer
  return {
    raw,
    judgement,
    ...(later === undefined ? {} : { later }),
    place,
    change: runes?.change ?? place?.change ?? null,
    damage,
    toughness,
    group: groupOf(answer, helps(runes?.change ?? place?.change ?? null, damage, toughness), later),
    price: priceIn(raw),
    comparable: fits.length > 0
  }
}

/** A resistance or an attribute that was missing counts too, though no damage or toughness shows it. */
const helps = (
  change: Poe2JudgedPlace['change'] | null,
  damage: number | null,
  toughness: number | null
): boolean =>
  Math.max(damage ?? 0, toughness ?? 0) >= FELT ||
  (change?.better.length ?? 0) > 0 ||
  Object.keys(change?.mends ?? {}).length > 0

function groupOf(
  answer: Poe2PieceJudgement['answer'],
  gives: boolean,
  later = answer === 'better-later'
): RankedPiece['group'] {
  switch (answer) {
    case 'better':
    case 'better-later':
    case 'with-runes':
      return gives ? (later ? 'later' : 'gives') : 'nothing'
    case 'trade-off':
      return later ? 'later' : 'takes'
    case 'not-better':
    case 'same':
    case 'other-build':
      return 'nothing'
    case 'cannot-tell':
      return 'cannot-tell'
  }
}

/** One scale for all the prices, or none for those that do not fit in it: without rates it is the
 *  currency most of them ask for. */
function priceScale(
  pieces: readonly Unranked[],
  rates: RankingOptions['rates']
): (piece: Unranked) => number | null {
  const asked = pieces.flatMap(({ price }) => (price ? [price.currency] : []))
  const times = (currency: string): number => asked.filter((one) => one === currency).length
  const usual = [...new Set(asked)].toSorted((a, b) => times(b) - times(a))[0]
  return ({ price }) => {
    if (!price) {
      return null
    }
    const rate = rates ? rates[price.currency] : price.currency === usual ? 1 : undefined
    return rate === undefined ? null : price.amount * rate
  }
}
