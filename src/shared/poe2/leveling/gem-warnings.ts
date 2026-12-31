import { itemKind, type ItemKind } from '../build/item-kinds'
import type { Poe2Build } from '../build'
import { classNameId, type ClassNameId } from '../class-names'
import { spiritOf, weaponFor } from '../gem-order/gem-asks'
import { givenByTrial } from '../live/ascendancy-gems'
import { baseClassOf } from '../live/game-class-names'
import type { GemLevels } from '../live/level-news'
import { LAST_LEVEL } from './act-levels'
import { CAMPAIGN } from './campaign-table'
import type { ActGem, ActSkill, BuildAct } from './guide-acts'
import { levelOf, type Piece } from './guide-pieces'
import type { InUseAt } from './guide-skills'
import type { GemWarnings } from './leveling-types'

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
}

/** What to say of each gem of the plan before it goes in: a weapon it does not have yet, or more Spirit
 *  than there is by then. */
export function gemWarnings({ build, gems, asked, ready, inUse }: Asked) {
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
  const keepingAt = (level: number): readonly string[] => {
    const now = inUse.get(level)?.skills
    return now
      ? [...now].flatMap(([skill, { supports }]) => [skill, ...supports])
      : readyGems.filter((gem) => (gem.level ?? 0) <= level).map(({ gem }) => gem)
  }
  const spiritFor = (gem: string, level: number): number =>
    spiritOf(gem, gems.mostAt({ gemId: '', name: gem }, level))
  /** The gem of each level that says it, for all that come in at once. */
  const speaks = new Map<number, string>()
  const note = (gem: string, level: number | null): void => {
    if (level !== null && spiritFor(gem, level) > 0) {
      speaks.set(level, gem)
    }
  }
  const spiritAt = (gem: string, level: number): GemWarnings['spirit'] => {
    if (speaks.get(level) !== gem) {
      return undefined
    }
    const asks = keepingAt(level).reduce((sum, one) => sum + spiritFor(one, level), 0)
    const worn = asked.filter((piece) => isWorn(piece, level))
    const of = (some: readonly Piece[]): number =>
      some.reduce((sum, { spirit = 0 }) => sum + spirit, 0)
    const inSet = (set: 1 | 2): number =>
      of(worn.filter((piece) => isHand(piece) && (piece.weaponSet ?? 1) === set))
    // Only one of the two sets of weapons is in hand.
    const ofPieces = of(worn.filter((piece) => !isHand(piece))) + Math.max(inSet(1), inSet(2))
    const has = ofCampaign(level) + ofPieces
    return asks > has ? { asks, has, ofPieces: ofPieces > 0 } : undefined
  }

  for (const [level, { skills }] of inUse) {
    const before = inUse.get(level - 1)?.skills
    for (const [skill, { supports }] of skills) {
      const had = before?.get(skill)
      const came = [
        ...(had ? [] : [skill]),
        ...[...supports].filter((one) => !had?.supports.has(one))
      ]
      came.forEach((one) => note(one, level))
    }
  }
  readyGems.forEach(({ gem, level }) => note(gem, level))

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
