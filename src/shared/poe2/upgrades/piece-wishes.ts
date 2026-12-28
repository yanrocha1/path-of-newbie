import type { Poe2CheckUpFinding } from '../engine/check-up'
import type { Poe2PieceWish, Poe2PieceWishes, Poe2WishGain } from '../engine/piece-wishes'
import type { DamageSkill } from '../engine/shown-numbers'
import type { Poe2MeasuredChange, Poe2UpgradeMends } from '../engine/upgrade-values'
import { losesNothing, worthOf } from './gain'

type Numbers = Readonly<Record<string, number>>

/** The worn piece with one mod more, or in the place of another, measured whole. */
export type WishTried = Poe2MeasuredChange & {
  readonly key: string
  readonly side: 'prefix' | 'suffix'
  readonly lines: readonly string[]
  readonly gone: string | null
  readonly better: boolean
  readonly mends: Poe2UpgradeMends
  /** Only the numbers that changed. */
  readonly after: Numbers
}

export type WishesTried = {
  readonly before: Numbers
  readonly minion: boolean
  readonly skill?: DamageSkill
  /** How many more mods of each side the worn piece takes. */
  readonly room: Readonly<Record<'prefix' | 'suffix', number>>
  /** Lines whose loss PoB2 shows in some number. */
  readonly seen: readonly string[]
  readonly tried: readonly WishTried[]
}

export const MOST_WISHES = 3
const WORTH_LOOKING = 0.01
const RESISTS = { fire: 'FireResist', cold: 'ColdResist', lightning: 'LightningResist' } as const
const ELEMENTS = ['fire', 'cold', 'lightning'] as const
type Element = (typeof ELEMENTS)[number]

/** What it does is all known, even when it does nothing today because the limit was reached. */
const PLAIN = /^\+[\d.]+% to (?:Fire|Cold|Lightning|all Elemental) Resistances?$/

const WHAT_BROKE = ['spirit', 'str', 'dex', 'int'] as const

/** In the order the project follows: what does not work, the holes in the resistances, then damage and
 *  toughness; slow boots are advice, so they come last. */
const ORDER = { broken: 0, resistance: 1, worth: 2, speed: 3 } as const

type Wish = {
  readonly from: WishTried
  readonly order: number
  readonly size: number
  /** Between two of the same size: the deepest hole, then what it is worth besides. */
  readonly tie: number
  readonly gain: Poe2WishGain
}

const changeIn = (
  { before }: Pick<WishesTried, 'before'>,
  { after }: WishTried,
  name: string
): number => (after[name] ?? before[name] ?? 0) - (before[name] ?? 0)

/** The elements that rise the most, together when they rise by the same. */
function resistanceGain(
  all: WishesTried,
  one: WishTried,
  elements: readonly Element[]
): Extract<Poe2WishGain, { is: 'number' }> | null {
  const rises = elements.map((element) => changeIn(all, one, `=${RESISTS[element]}`))
  const by = Math.max(0, ...rises)
  return by >= 1
    ? {
        is: 'number',
        what: elements.filter((_, at) => rises[at] === by),
        minion: false,
        by,
        short: null
      }
    : null
}

/** One number the person knows; the whole toughness only when no other says it. */
function worthGain(all: WishesTried, one: WishTried): Poe2WishGain {
  const { minion, skill } = all
  const damage = worthOf(one.gain, 'damage', minion)
  if (damage >= worthOf(one.gain, 'toughness', minion)) {
    const by = (minion ? one.gain.hits : one.gain.damage) ?? 0
    return { is: 'share', what: 'damage', minion, by, ...(skill !== undefined && { skill }) }
  }
  for (const [name, what] of [
    ['=Life', 'life'],
    ['=EnergyShield', 'shield']
  ] as const) {
    const by = changeIn(all, one, name)
    if (by >= 1) {
      return { is: 'number', what: [what], minion: false, by, short: null }
    }
  }
  const chaos = changeIn(all, one, '=ChaosResist')
  return (
    resistanceGain(all, one, ELEMENTS) ??
    (chaos >= 1
      ? { is: 'number', what: ['chaos'], minion: false, by: chaos, short: null }
      : { is: 'share', what: 'effectiveLife', minion: false, by: one.gain.toughness ?? 0 })
  )
}

function wishOf(
  all: WishesTried,
  from: WishTried,
  findings: readonly Poe2CheckUpFinding[]
): Wish | null {
  const [mended] = WHAT_BROKE.flatMap((what) => {
    const found = from.mends[what]
    return found ? [{ is: 'mend' as const, what, missing: found.was, left: found.left }] : []
  }).toSorted((a, b) => a.left / a.missing - b.left / b.missing)
  const worth = worthOf(from.gain, 'both', all.minion)
  if (mended) {
    const size = 1 - mended.left / mended.missing
    return { from, order: ORDER.broken, size, tie: worth, gain: mended }
  }
  const missing = findings.flatMap((one) =>
    one.kind === 'resistance' && one.basis === 'missing' && one.element !== 'chaos'
      ? [{ element: one.element, short: one.cap - one.now }]
      : []
  )
  const holes = missing.map(({ element }) => element)
  const resistance = resistanceGain(all, from, holes)
  if (resistance) {
    const size = holes.reduce(
      (sum, element) => sum + Math.max(0, changeIn(all, from, `=${RESISTS[element]}`)),
      0
    )
    const [first] = resistance.what
    const tie = missing.find(({ element }) => element === first)?.short ?? 0
    const short = resistance.what.length === 1 ? tie : null
    return { from, order: ORDER.resistance, size, tie, gain: { ...resistance, short } }
  }
  if (worth >= WORTH_LOOKING) {
    return { from, order: ORDER.worth, size: worth, tie: 0, gain: worthGain(all, from) }
  }
  const speed = changeIn(all, from, '=EffectiveMovementSpeedMod')
  return speed >= 0.01 && findings.some(({ kind }) => kind === 'slow-boots')
    ? {
        from,
        order: ORDER.speed,
        size: speed,
        tie: 0,
        gain: { is: 'number', what: ['moveSpeed'], minion: false, by: speed, short: null }
      }
    : null
}

/** At most three things to look for in a worn piece. Each one leaves nothing worse, no line that may do
 *  something unseen goes away, and together they fit in one piece. */
export function pieceWishes(
  all: WishesTried,
  findings: readonly Poe2CheckUpFinding[]
): Poe2PieceWishes {
  const known = all.tried.filter(
    ({ gone, better }) => gone === null || better || all.seen.includes(gone) || PLAIN.test(gone)
  )
  const helpful = known.flatMap((from) => wishOf(all, from, findings) ?? [])
  const room = { ...all.room }
  const taken = new Set<string>()
  const chosen: Poe2PieceWish[] = []
  for (const { from, gain } of helpful
    .filter((wish) => losesNothing(wish.from))
    .toSorted((a, b) => a.order - b.order || b.size - a.size || b.tie - a.tie)) {
    const { key, side, lines, gone, better } = from
    const fits = gone === null ? room[side] > 0 : !taken.has(gone)
    // One need is said once, by what solves most of it.
    const need = gain.is === 'mend' ? `need|${gain.what}` : key
    if (chosen.length === MOST_WISHES || !fits || taken.has(key) || taken.has(need)) {
      continue
    }
    taken.add(key).add(need)
    if (gone === null) {
      room[side] -= 1
    } else {
      taken.add(gone)
    }
    chosen.push({ lines, instead: gone, better, gain })
  }
  const status = chosen.length > 0 ? 'wishes' : helpful.length > 0 ? 'costs' : 'good'
  return { status, wishes: chosen }
}
