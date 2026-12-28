import type { Poe2PieceFacts, Poe2PieceJudgement, Poe2PieceMod } from '../engine/piece-judgement'
import demandByCategory from './mod-demand.json'

/** Which styles of build want each mod, by its number on the trade site. There is one sample build of
 *  each style, and PoB2 measured every mod on each of their pieces: a style wants the ones that give at
 *  least 2% of damage or toughness. Resistances and a few mods that PoB2 gives no number to are wanted
 *  by all of them. */
type ModDemand = {
  readonly styles: readonly string[]
  readonly wanted: Readonly<
    Record<string, { readonly mod: string; readonly styles: readonly string[] }>
  >
  /** Measured, and no style wants them. A mod in neither list was never measured. */
  readonly unwanted: readonly string[]
}
const MOD_DEMAND: Readonly<Record<string, ModDemand>> = demandByCategory

/** From the worst tier to the best one: near the top, and at least in the better half. */
const NEAR_THE_TOP = 0.75
const AT_THE_TOP = 0.9
const BETTER_HALF = 0.5
/** With fewer tiers than this only the best one says something. */
const ENOUGH_TIERS = 4
/** From here on a piece without mods can still become one with the best of them. */
const CRAFTING_LEVEL = 81
/** Fewer sample builds than this are not enough to say that nobody wants a good mod. */
const ENOUGH_STYLES = 4
/** Even at their best these move no price, whoever is looking: light radius, attributes and their
 *  requirements, stun threshold, thorns, leech, what a kill or a hit gives back, and shorter ailments. */
const LITTLE = new Set([
  '2881298780',
  '3261801346',
  '328541901',
  '4080418644',
  '915769802',
  '3639275092',
  '1692879867',
  '1263695895',
  '3301100256',
  '1874553720',
  '2160282525',
  '986397080',
  '99927264',
  '2797971005',
  '3695891184',
  '1368271171',
  '821021828',
  '2557965901',
  '707457662',
  '55876295',
  '669069897'
])
const SKILL_LEVEL = /^\+\d+ to Level of all .*Skills$/

export type WantedMod = {
  readonly mod: Poe2PieceMod
  /** Empty when no measured style wants it. */
  readonly styles: readonly string[]
  readonly strong: boolean
}

export type PieceTriage = {
  readonly answer: /** Worth a look at the price before leaving it behind. */
    | 'check-price'
    /** Some good sign, but not enough: it may sell, or serve to craft on. */
    | 'maybe'
    /** No sign that it sells, which is not a promise that nobody wants it. */
    | 'vendor'
    | 'cannot-tell'
  readonly why:
    | 'unique'
    | 'many-wanted'
    | 'some-wanted'
    | 'fair-together'
    | 'unsure-tier'
    | 'crafting-base'
    /** Mods at their best, but not for one of the styles measured. */
    | 'best-for-others'
    /** It has good mods, but others like it are plenty and cheap. */
    | 'not-enough'
    | 'nothing-wanted'
    | 'not-measured'
    | 'not-read'
  readonly wanted: readonly WantedMod[]
  /** The styles of build the answer is about. */
  readonly styles: readonly string[]
}

/** What to do with an item the person will not wear. It looks for a
 *  style of build that wants several of its good mods together; it knows no price. */
export function triagePiece({
  facts,
  unread
}: Pick<Poe2PieceJudgement, 'facts' | 'unread'>): PieceTriage {
  if (!facts) {
    return { answer: 'cannot-tell', why: 'not-read', ...NOBODY }
  }
  if (facts.unique) {
    return { answer: 'check-price', why: 'unique', ...NOBODY }
  }
  const demand = demandFor(facts.category)
  if (!demand) {
    return { answer: 'cannot-tell', why: 'not-measured', ...NOBODY }
  }
  const asked = facts.mods.flatMap((mod): WantedMod[] => {
    const styles = mod.ids.flatMap((id) => demand.wanted[numberOf(id)]?.styles ?? [])
    return styles.length > 0
      ? [{ mod, styles: [...new Set(styles)], strong: qualityOf(mod) >= NEAR_THE_TOP }]
      : []
  })
  const good = asked.filter(({ mod }) => qualityOf(mod) >= BETTER_HALF)
  const answerWith = (styles: readonly string[]): Pick<PieceTriage, 'wanted' | 'styles'> => ({
    styles,
    wanted: good
      .filter((one) => one.styles.some((style) => styles.includes(style)))
      .toSorted((a, b) => Number(b.strong) - Number(a.strong) || b.styles.length - a.styles.length)
  })
  const needed = isWeapon(facts.category) ? 2 : 3
  /** The styles that want at least this many of its good mods, and of its strong ones. */
  const wanting = (mods: number, strong: number): readonly string[] =>
    demand.styles.filter((style) => {
      const forStyle = good.filter((one) => one.styles.includes(style))
      return forStyle.length >= mods && forStyle.filter((one) => one.strong).length >= strong
    })
  const buyers = wanting(needed, 2)
  if (buyers.length > 0) {
    return { answer: 'check-price', why: 'many-wanted', ...answerWith(buyers) }
  }
  // Pieces with a single strong mod, even beside three fair ones, are listed at the lowest prices.
  const some = isWeapon(facts.category) ? wanting(needed, 1) : wanting(needed - 1, 2)
  if (some.length > 0) {
    return { answer: 'maybe', why: 'some-wanted', ...answerWith(some) }
  }
  const fair = wanting(needed + 2, 0)
  if (fair.length > 0) {
    return { answer: 'maybe', why: 'fair-together', ...answerWith(fair) }
  }
  const bare = facts.mods.length === 0
  if (bare && (facts.exceptional || (facts.itemLevel ?? 0) >= CRAFTING_LEVEL)) {
    return { answer: 'maybe', why: 'crafting-base', ...NOBODY }
  }
  // Only its base has a price, and nothing here knows it.
  if (bare && unread.length === 0) {
    return { answer: 'cannot-tell', why: 'not-measured', ...NOBODY }
  }
  if (asked.some(({ mod }) => mod.likeTier === null)) {
    return { answer: 'maybe', why: 'unsure-tier', ...NOBODY }
  }
  // The samples cannot say that nobody wants a mod, only that they do not.
  const top = facts.mods.filter(
    (mod) => qualityOf(mod) >= AT_THE_TOP && !mod.ids.some((id) => LITTLE.has(numberOf(id)))
  )
  if (top.length >= 2 || top.some(({ line }) => SKILL_LEVEL.test(line))) {
    const wanted = top.map((mod) => ({ mod, styles: [], strong: true }))
    return { answer: 'maybe', why: 'best-for-others', wanted, styles: [] }
  }
  if (unread.length > 0) {
    return { answer: 'cannot-tell', why: 'not-read', ...NOBODY }
  }
  const unmeasured = facts.mods.some(
    (mod) =>
      (mod.likeTier === null || qualityOf(mod) >= BETTER_HALF) &&
      !mod.ids.map(numberOf).some((id) => demand.wanted[id] || demand.unwanted.includes(id))
  )
  const anyGood = facts.mods.some((mod) => qualityOf(mod) >= BETTER_HALF)
  if (unmeasured || (anyGood && demand.styles.length < ENOUGH_STYLES)) {
    return { answer: 'cannot-tell', why: 'not-measured', ...NOBODY }
  }
  return good.length > 0
    ? { answer: 'vendor', why: 'not-enough', ...answerWith(wanting(1, 0)) }
    : { answer: 'vendor', why: 'nothing-wanted', ...NOBODY }
}

const NOBODY = { wanted: [], styles: [] } as const
const numberOf = (id: string): string => id.split('stat_')[1] ?? ''
const isWeapon = (category: Poe2PieceFacts['category']): boolean =>
  category?.startsWith('weapon.') ?? false

/** 1 for the best tier, close to 0 for the worst; -1 when the text does not say it. */
function qualityOf({ likeTier: tier, likeTiers: tiers }: Poe2PieceMod): number {
  if (tier === null || tiers === null) {
    return -1
  }
  return tiers < ENOUGH_TIERS && tier > 1 ? 0 : (tiers - tier + 1) / tiers
}

/** Weapons want the same mods as others that hit, or cast, the same way. */
function demandFor(category: Poe2PieceFacts['category']): ModDemand | undefined {
  if (category === 'armour.buckler') {
    return MOD_DEMAND['armour.shield']
  }
  if (category === 'weapon.wand' || category === 'weapon.staff') {
    return MOD_DEMAND.caster
  }
  if (category === 'weapon.sceptre' || !isWeapon(category)) {
    return category === null ? undefined : MOD_DEMAND[category]
  }
  return MOD_DEMAND.attack
}
