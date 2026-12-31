import { itemKind, type ItemKind } from '../build/item-kinds'
import type { Poe2Build } from '../build'
import { classNameId, type ClassNameId } from '../class-names'
import { spiritForEach, spiritOf, weaponFor } from '../gem-order/gem-asks'
import { givenByTrial } from '../live/ascendancy-gems'
import { baseClassOf } from '../live/game-class-names'
import type { GemLevels } from '../live/level-news'
import { LAST_LEVEL } from './act-levels'
import { CAMPAIGN } from './campaign-table'
import type { ActGem, ActSkill, BuildAct } from './guide-acts'
import { levelOf, type Piece } from './guide-pieces'
import type { InUseAt } from './guide-skills'
import type { GemWarnings } from './leveling-types'
import { spiritKept, spiritRules, spiritThere, type SpiritRules } from './spirit-kept'

/** What each class has in hand before any piece of a guide; missing where nobody is sure. */
const BEGINS_WITH: Partial<Record<ClassNameId, ItemKind>> = {
  warrior: 'mace',
  ranger: 'bow',
  monk: 'quarterstaff',
  mercenary: 'crossbow',
  huntress: 'spear'
}

const SPIRIT = CAMPAIGN.rewards.flatMap(({ act, level, gives }) =>
  gives.spirit
    ? [{ level: level ?? CAMPAIGN.acts.find(({ id }) => id === act)!.from, spirit: gives.spirit }]
    : []
)
const ofCampaign = (level: number): number =>
  SPIRIT.reduce((sum, one) => sum + (one.level <= level ? one.spirit : 0), 0)

/** An author who writes only this may mean one of two hands. */
const OF_ANY_HANDS: ReadonlySet<ItemKind> = new Set(['mace', 'axe', 'sword'])

const isHand = ({ slot }: Piece): boolean => slot === 'weapon' || slot === 'offhand'
const isWorn = (piece: Piece, level: number): boolean =>
  levelOf(piece) <= level && level < (piece.until ?? LAST_LEVEL + 1)

type Asked = {
  readonly build: Poe2Build
  readonly gems: GemLevels
  readonly asked: readonly Piece[]
  readonly ready: ReadonlyMap<number, NonNullable<BuildAct['ready']>>
  readonly inUse: ReadonlyMap<number, InUseAt>
  /** What the points and jewels of the guide say by a level; null when nobody can read them. */
  readonly linesAt: (level: number) => readonly string[] | null
}

/** What to say of each gem of the plan before it goes in: a weapon it does not have yet, or more Spirit
 *  than there is by then. */
export function gemWarnings({ build, gems, asked, ready, inUse, linesAt }: Asked) {
  const hands = asked.filter(isHand)
  const { className } = build.character
  const own = classNameId(className)
  const begins = own ? BEGINS_WITH[baseClassOf(own)] : undefined

  const needsOf = (gem: string, level: number): GemWarnings['needs'] => {
    const wanted = weaponFor(gem)
    if (!wanted) {
      return undefined
    }
    const fits = (kind: ItemKind | null | undefined): boolean =>
      kind != null && wanted.kinds.has(kind)
    const kindOf = ({ base, held: said }: Piece): ItemKind | null =>
      base !== null ? itemKind(base) : said && !OF_ANY_HANDS.has(said) ? said : null
    const held = hands.filter((piece) => isWorn(piece, level))
    const [next] = hands
      .filter((piece) => levelOf(piece) > level && fits(kindOf(piece)))
      .toSorted((a, b) => levelOf(a) - levelOf(b))
    // One the author only described may be of any kind.
    const isKnown = held.every((piece) => kindOf(piece) !== null)
    const works = held.length > 0 ? held.some((piece) => fits(kindOf(piece))) : fits(begins)
    return works || !isKnown || (held.length === 0 && !next)
      ? undefined
      : {
          weapons: wanted.names,
          from: next ? levelOf(next) : null,
          ...(next?.weaponSet && { weaponSet: next.weaponSet })
        }
  }

  const readyGems = [...ready.values()].flatMap((early) => early.gems)
  const keepingAt = (level: number): ReadonlyMap<string, ReadonlySet<string>> => {
    const now = inUse.get(level)?.skills
    return new Map(
      now
        ? [...now].map(([skill, { supports }]) => [skill, supports])
        : readyGems
            .filter((gem) => (gem.level ?? 0) <= level)
            .map(({ gem }) => [gem, new Set<string>()])
    )
  }
  /** The other skills the build has in the same group: a curse inside a Blasphemy. */
  const groups = build.sets.skills.flatMap((set) => set.groups)
  const besides = (skill: string): readonly string[] =>
    groups
      .map(({ activeGems }) => activeGems.map(({ name }) => name))
      .filter((names) => names.includes(skill))
      .flat()
  const keptBy = (level: number, rules: SpiritRules): ReadonlyMap<string, number> => {
    const all = keepingAt(level)
    const insideOf = (skill: string): readonly string[] =>
      besides(skill).filter((one) => one !== skill && all.has(one))
    // What is inside one that keeps for it keeps nothing of its own.
    const held = new Set([...all.keys()].filter((one) => spiritForEach(one)).flatMap(insideOf))
    return new Map(
      [...all]
        .filter(([skill]) => !held.has(skill))
        .map(([skill, supports]) => {
          const gemLevel = gems.mostAt({ gemId: '', name: skill }, level)
          const kept = spiritKept(
            { skill, supports, inside: insideOf(skill), gemLevel },
            rules,
            level
          )
          return [skill, kept] as const
        })
    )
  }
  const NONE = spiritRules([])
  /** The gem of each level that says it, for all that come in at once. */
  const speaks = new Map<number, { readonly gem: string; isSaid: boolean }>()
  const note = (gem: string, skill: string, level: number | null): void => {
    const isAsking =
      level !== null &&
      (gem === skill
        ? (keptBy(level, NONE).get(skill) ?? 0) > 0
        : spiritOf(gem, null) > 0 && (keptBy(level, NONE).get(skill) ?? 0) > 0)
    if (isAsking) {
      speaks.set(level, { gem, isSaid: false })
    }
  }
  const spiritAt = (gem: string, level: number): GemWarnings['spirit'] => {
    const speaker = speaks.get(level)
    const known = linesAt(level)
    if (!speaker || speaker.gem !== gem || speaker.isSaid || known === null) {
      return undefined
    }
    const ofTree = spiritRules(known)
    if (ofTree.isOpen) {
      return undefined
    }
    const worn = asked.filter((piece) => isWorn(piece, level))
    const linesOf = (some: readonly Piece[]): readonly string[] =>
      some.flatMap(({ ofSpirit = [] }) => ofSpirit)
    const inSet = (set: 1 | 2): readonly Piece[] =>
      worn.filter((piece) => isHand(piece) && (piece.weaponSet ?? 1) === set)
    // Only one of the two sets of weapons is in hand: the better one counts.
    const [best] = ([1, 2] as const)
      .map((set) => {
        const ofPieces = linesOf([...worn.filter((piece) => !isHand(piece)), ...inSet(set)])
        const rules = spiritRules([...known, ...ofPieces])
        const asks = [...keptBy(level, rules).values()].reduce((sum, one) => sum + one, 0)
        const has = spiritThere(ofCampaign(level), rules)
        const { isSure, isOpen } = rules
        return { asks, has, ofPieces: ofPieces.length > 0, isSure, isOpen }
      })
      .toSorted((a, b) => Number(a.isSure) - Number(b.isSure) || b.has - b.asks - (a.has - a.asks))
    if (!best?.isSure || best.asks <= best.has) {
      return undefined
    }
    speaker.isSaid = true
    const { asks, has, ofPieces, isOpen } = best
    return isOpen
      ? { asks, has: spiritThere(ofCampaign(level), ofTree), ofPieces: false, isOpen }
      : { asks, has, ofPieces }
  }

  for (const [level, { skills }] of inUse) {
    const before = inUse.get(level - 1)?.skills
    for (const [skill, { supports }] of skills) {
      const had = before?.get(skill)
      const came = [
        ...(had ? [] : [skill]),
        ...[...supports].filter((one) => !had?.supports.has(one))
      ]
      came.forEach((one) => note(one, skill, level))
    }
  }
  readyGems.forEach(({ gem, level }) => note(gem, gem, level))

  const gem = <Gem extends ActGem>(one: Gem): Gem => {
    const { level } = one
    const given = givenByTrial(build, one.gem)
    const needs = level === null ? undefined : needsOf(one.gem, level)
    const spirit = level === null ? undefined : spiritAt(one.gem, level)
    return {
      ...one,
      ...(given && { given: { upTo: given.upTo, points: given.points } }),
      ...(needs && { needs }),
      ...(spirit && { spirit })
    }
  }
  return {
    gem,
    skill: (skill: ActSkill): ActSkill => ({ ...gem(skill), supports: skill.supports.map(gem) })
  }
}
