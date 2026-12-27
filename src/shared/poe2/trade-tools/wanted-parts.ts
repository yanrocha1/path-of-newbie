import { itemKind } from '../build/item-kinds'
import { gameSpelling, officialBase, officialGem, officialUnique } from '../build/game-names'
import type { TradeStatGroup } from '../trade/trade-link'
import type { UniqueRolls } from '../trade/unique-rolls'
import type { NamesInEnglish } from './names-in-english'
import { MECHANIC_NAMES, MECHANICS, type Mechanic, type OtherPiece } from './pieces'
import type { LinesOf } from './stat-texts'
import { UNSURE_CATEGORIES, type UnsureAsk } from './unsure-asks'

/** What the search is for, before its lines. */
export type Sought = {
  readonly of: 'worn' | 'gem' | Exclude<OtherPiece, 'charm'>
  /** Whose lines it has. */
  readonly kind: LinesOf
  readonly type?: string
  readonly category?: string
  readonly stats?: readonly TradeStatGroup[]
}

/** Whether to ask for what was never seen working. False once the site refused it. */
export type MayAsk = (what: UnsureAsk) => boolean

const MECHANIC = MECHANIC_NAMES.join('|')
const TABLET = new RegExp(
  `^(?:(?:(${MECHANIC}) )?(?:precursor )?tablet|(?:tablet|t[aá]bua) (?:de|of) (${MECHANIC}))$`,
  'i'
)
const TIER = '(?:tier|t|n[ií]vel) ?(\\d{1,2})'
const WAYSTONE = new RegExp(
  `^(?:${TIER} )?(?:waystone|pedra-guia)(?: (?:\\(${TIER}\\)|${TIER}))?$`,
  'i'
)
const LOGBOOK = /^(?:expedition logbook|di[aá]rio da expedi[cç][aã]o)$/i

/** The pieces whose names are not on the game's list of bases. */
export function pieceNamed(name: string): {
  readonly piece: OtherPiece
  readonly mechanic?: Mechanic
  readonly tier?: number
} | null {
  const tablet = TABLET.exec(name)
  if (tablet) {
    const mechanic = (tablet[1] ?? tablet[2])?.toLowerCase()
    return { piece: 'tablet', ...(mechanic && { mechanic: mechanic as Mechanic }) }
  }
  const waystone = WAYSTONE.exec(name)
  if (waystone) {
    const tier = waystone.slice(1).find(Boolean)
    return { piece: 'waystone', ...(tier && { tier: Number(tier) }) }
  }
  return LOGBOOK.test(name) ? { piece: 'logbook' } : null
}

type NameRead = { readonly is: 'base' | 'gem' | 'pile'; readonly name: string }
const UNCUT = /^Uncut (?:Skill|Support|Spirit) Gem(?: \(Level \d+\))?$/

/** A base, a gem or what comes in piles, by its name in English or, when nothing has it, in Portuguese.
 *  More than one: only the player knows which. */
export function readName(
  said: string,
  isPile: (name: string) => boolean,
  inEnglish: NamesInEnglish | null
): readonly NameRead[] {
  const read = (name: string): readonly NameRead[] =>
    officialBase(name) === name
      ? [{ is: 'base', name }]
      : officialGem(name)
        ? [{ is: 'gem', name }]
        : UNCUT.test(name) || isPile(name) || inEnglish?.piles.has(name)
          ? [{ is: 'pile', name }]
          : []
  for (const names of [
    [said],
    [gameSpelling(said)],
    inEnglish?.names(said),
    [inEnglish?.pile(said)]
  ]) {
    const found = (names ?? []).flatMap((name) => (name ? read(name) : []))
    if (found.length > 0) {
      return found
    }
  }
  return []
}

const TIERS = 16
/** A tablet by what it does to a map, or any of them. The site has one number for both what it adds and
 *  how many maps it still changes. */
function tablet(
  mechanic: Mechanic | undefined,
  uses: number | undefined,
  may: MayAsk
): Sought | string {
  const kind = null
  if (may('tablet')) {
    const ids = mechanic ? [MECHANICS[mechanic]] : Object.values(MECHANICS)
    const filters = ids.map((id) => (uses === undefined ? { id } : { id, value: { min: uses } }))
    return {
      of: 'tablet',
      kind,
      stats: [mechanic ? { type: 'and', filters } : { type: 'count', value: { min: 1 }, filters }]
    }
  }
  if (!mechanic) {
    return `The site only finds a tablet by its kind. Say in "mechanic" which: ${MECHANIC_NAMES.join(', ')}.`
  }
  return may('tabletName')
    ? { of: 'tablet', kind, type: `${mechanic[0]!.toUpperCase()}${mechanic.slice(1)} Tablet` }
    : 'The site does not let the app look for tablets now. Tell the player.'
}

/** What to look for of a piece the site has under a name the app is not sure of; words for the AI when it
 *  cannot be looked for. */
export function otherPiece(
  piece: OtherPiece,
  asked: { readonly mechanic?: Mechanic; readonly tier?: number; readonly uses?: number },
  may: MayAsk
): Sought | string {
  if (piece === 'tablet') {
    return tablet(asked.mechanic, asked.uses, may)
  }
  const { tier } = asked
  if (piece === 'waystone' && tier !== undefined) {
    return Number.isInteger(tier) && tier >= 1 && tier <= TIERS
      ? { of: 'waystone', kind: null, type: `Waystone (Tier ${tier})` }
      : `"tier" goes from 1 to ${TIERS}.`
  }
  if (!may(piece)) {
    return piece === 'waystone'
      ? 'The site only finds a waystone by its tier. Say it in "tier".'
      : piece === 'charm'
        ? 'The site only finds a charm by its base. Say it in "base", as "Ruby Charm".'
        : `The site does not let the app look for a ${piece} now. Tell the player.`
  }
  const category = UNSURE_CATEGORIES[piece]
  return piece === 'charm'
    ? { of: 'worn', kind: 'charm', category }
    : { of: piece, kind: piece === 'waystone' ? null : piece, category }
}

/** The one thing to ask the player when what they want would match anything. */
export const ASK_FIRST: Readonly<Record<OtherPiece, string>> = {
  tablet: `for which mechanic (${MECHANIC_NAMES.join(', ')})`,
  waystone: 'of which tier',
  relic: 'what it should give',
  logbook: 'what it should have',
  charm: 'against what it should protect'
}

/** The site finds a charm among the flasks. */
export const isAsked = ({ kind }: Pick<Sought, 'kind'>, base: string): boolean =>
  kind !== 'charm' || itemKind(base) === 'charm'

/** The site looks for a unique by its name and base together. */
export function baseOfUnique(name: string, uniques: UniqueRolls): readonly string[] {
  const start = `${name}\n`.toLowerCase()
  return [...uniques.keys()]
    .filter((key) => key.startsWith(start))
    .flatMap((key) => {
      const written = key.slice(start.length).replace(/(^|[ -])\p{L}/gu, (one) => one.toUpperCase())
      const known =
        officialBase(written) ??
        officialBase(written.replace(/ (Of|The) /g, (one) => one.toLowerCase()))
      return known ? [known] : []
    })
}

/** The unique by its name, in English or in Portuguese. */
export function uniqueNamed(said: string, inEnglish: NamesInEnglish | null): string | null {
  const [only, ...others] = inEnglish?.uniques(said) ?? []
  return (
    officialUnique(said) ??
    officialUnique(gameSpelling(said) ?? '') ??
    (only && others.length === 0 ? officialUnique(only) : null)
  )
}
