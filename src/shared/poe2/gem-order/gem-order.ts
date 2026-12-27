import { skillFacts, supportFacts, type GemRole, type GemSource } from './gem-facts'
import { saidOfGem } from './said-by-author'

// The one place that says which gem to raise first and which skill gets the next support: the Build tab
// and the AI both read it here.

/** Each is a few words on the screen (`gem-order-words.ts`) and a few to the AI (`gem-order-told.ts`). */
export type GemWhy =
  | 'main'
  | 'main-skill'
  | 'main-ascendancy'
  | 'main-item'
  | 'starts-main'
  | 'author-main'
  | 'boss'
  | 'counted'
  | 'more-minions'
  | 'more-damage'
  | 'uses-skills'
  | 'weakens'
  | 'effect'
  | 'guard'
  | 'move'
  | 'ascendancy'
  | 'item'
  | 'off'

/** One skill of the phase, as the build has it. */
export type AskedGem = {
  /** Unique in the phase. */
  readonly id: string
  readonly name: string
  readonly enabled: boolean
  /** Its place in the guide's list. Skills of the same place share their supports. */
  readonly group: number
  readonly supports: readonly string[]
  /** The build says that no gem gives it, even with a gem of the same name in the game. */
  readonly givenBy?: 'item' | 'ascendancy'
  /** The author counts it in the damage of the whole build. */
  readonly isCounted?: boolean
  /** What the author wrote of it: only the few words `saidOfGem` knows are taken. */
  readonly notes?: readonly string[]
  /** The level the guide brings it in, and each of its supports. */
  readonly from?: number
  readonly supportsFrom?: readonly (number | undefined)[]
}

export type GemOrderAsked = {
  /** In the guide's order. */
  readonly gems: readonly AskedGem[]
  /** The id of the main skill of the phase. */
  readonly main: string | null
  /** The person's own level; null while nobody knows it. */
  readonly level: number | null
  /** What one more level of a gem gives, by the gem's name: 0.12 is 12% more. */
  readonly gains?: ReadonlyMap<string, number>
  /** The supports the person marked as already in place, by their keys. */
  readonly placed?: ReadonlySet<string>
}

export type OrderedSupport = {
  readonly name: string
  /** The mark of the person is kept by it. It is the same in every phase that has the pair. */
  readonly key: string
  /** Its place in the guide's list. */
  readonly at: number
  readonly isPlaced: boolean
  /** The character level it waits for; null when it can go in now, or nobody knows. */
  readonly later: number | null
}

export type OrderedGem = {
  readonly id: string
  readonly name: string
  readonly why: GemWhy | null
  readonly givenBy?: 'item' | 'ascendancy'
  /** In the order to put them in. */
  readonly supports: readonly OrderedSupport[]
  /** The skill that shares these supports and was already said, so nobody counts them twice. */
  readonly sharesWith: string | null
  /** A level more changes something the build uses, and an uncut gem gives it. */
  readonly raises: boolean
  readonly later: number | null
}

export type GemOrder = {
  /** The most important first. Every skill of the phase, once. */
  readonly skills: readonly OrderedGem[]
  /** The ids of those worth raising, the first one first. */
  readonly raise: readonly string[]
  readonly raiseFirst: OrderedGem | null
  readonly nextSupport: { readonly skill: OrderedGem; readonly support: OrderedSupport } | null
}

type Ranked = { readonly rank: number; readonly why: GemWhy | null }

const OFF: Ranked = { rank: 100, why: 'off' }
/** What makes the build work, then what adds damage, then comfort. */
const RANKS = {
  main: 0,
  startsMain: 1,
  authorMain: 2,
  boss: 3,
  counted: 4,
  damage: 5,
  otherDamage: 6,
  uses: 7,
  effect: 8,
  guard: 9,
  move: 10
} as const

const WHY_FROM = { ascendancy: 'ascendancy', item: 'item' } as const
const WHY_MAIN = { ascendancy: 'main-ascendancy', item: 'main-item', other: 'main-skill' } as const

/** Of these the effect is what counts, and it hardly changes with a level. */
const FOR_ITS_EFFECT: ReadonlySet<GemRole> = new Set(['curse', 'effect', 'guard', 'move'])
const deals = (role: GemRole | undefined): boolean => role === 'damage' || role === 'minion'

function byRole(role: GemRole | undefined, mainRole: GemRole | undefined): Ranked {
  switch (role) {
    case 'damage':
    case 'minion': {
      const isSame = role === mainRole || !deals(mainRole)
      return {
        rank: isSame ? RANKS.damage : RANKS.otherDamage,
        why: isSame ? (role === 'minion' ? 'more-minions' : 'more-damage') : null
      }
    }
    case 'meta':
      return { rank: RANKS.uses, why: 'uses-skills' }
    case 'curse':
      return { rank: RANKS.effect, why: 'weakens' }
    case 'effect':
      return { rank: RANKS.effect, why: 'effect' }
    case 'guard':
      return { rank: RANKS.guard, why: 'guard' }
    case 'move':
      return { rank: RANKS.move, why: 'move' }
    // Not known to be anything: between the damage and the comfort, with no reason made up.
    default:
      return { rank: RANKS.uses, why: null }
  }
}

const sourceOf = ({ name, givenBy }: AskedGem): GemSource | null =>
  givenBy ?? skillFacts(name)?.source ?? null

function rankOf(gem: AskedGem, main: AskedGem | undefined): Ranked {
  if (!gem.enabled) {
    return OFF
  }
  const facts = skillFacts(gem.name)
  const mainRole = main && skillFacts(main.name)?.role
  if (gem === main) {
    const source = sourceOf(gem)
    const why = deals(facts?.role) ? 'main' : 'main-skill'
    return { rank: RANKS.main, why: source ? WHY_MAIN[source] : why }
  }
  const own = byRole(facts?.role, mainRole)
  const said = saidOfGem(gem.notes ?? [], gem.name)
  const mayDeal = !facts || deals(facts.role) || facts.role === 'meta' || facts.role === 'other'
  const ranked: Ranked =
    facts?.role === 'meta' && gem.group === main?.group
      ? { rank: RANKS.startsMain, why: 'starts-main' }
      : said === 'main' && mayDeal
        ? { rank: RANKS.authorMain, why: 'author-main' }
        : said === 'boss' && mayDeal
          ? { rank: RANKS.boss, why: 'boss' }
          : gem.isCounted && mayDeal
            ? { rank: RANKS.counted, why: 'counted' }
            : own
  // Where it comes from is what the person needs to know: they would look for it in a gem.
  const source = sourceOf(gem) ?? 'other'
  return source === 'other' ? ranked : { ...ranked, why: WHY_FROM[source] }
}

/** In whole percents: less than that is no reason to change places. */
const gainOf = (name: string, gains: GemOrderAsked['gains']): number =>
  Math.max(0, Math.round((gains?.get(name) ?? 0) * 100))

const waitsFor = (
  level: number | null,
  ...from: readonly (number | undefined)[]
): number | null => {
  const most = Math.max(0, ...from.map((one) => one ?? 0))
  return level !== null && most > level ? most : null
}

/** The skill the marks of a group go by: the first of the guide, however the order changes. */
function keysOf(gems: readonly AskedGem[]): ReadonlyMap<number, string> {
  const keys = new Map<number, string>()
  const seen = new Map<string, number>()
  for (const { group, name } of gems) {
    if (!keys.has(group)) {
      const copy = (seen.get(name) ?? 0) + 1
      seen.set(name, copy)
      keys.set(group, copy > 1 ? `${name}\n#${copy}` : name)
    }
  }
  return keys
}

function supportsOf(
  gem: AskedGem,
  key: string,
  { level, placed }: GemOrderAsked
): readonly OrderedSupport[] {
  const isPaidInSpirit = skillFacts(gem.name)?.keepsSpirit === true
  const seen = new Map<string, number>()
  const inGuide = gem.supports.map((name, at) => {
    const copy = (seen.get(name) ?? 0) + 1
    seen.set(name, copy)
    const facts = supportFacts(name)
    const own = `${key}\n+${name}${copy > 1 ? `\n#${copy}` : ''}`
    return {
      usesSpirit: facts?.spirit === 'own' || (facts?.spirit === 'cost' && isPaidInSpirit),
      support: {
        name,
        key: own,
        at,
        isPlaced: placed?.has(own) ?? false,
        later: waitsFor(level, gem.supportsFrom?.[at])
      }
    }
  })
  return inGuide
    .toSorted(
      (one, other) =>
        Number(one.usesSpirit) - Number(other.usesSpirit) || one.support.at - other.support.at
    )
    .map(({ support }) => support)
}

/** Which gem to raise and which support to put in first, each with its reason. Only a suggestion of the
 *  app's: a guide says neither. What cannot be told apart stays in the guide's order. */
export function gemOrder(asked: GemOrderAsked): GemOrder {
  const { gems, gains, level } = asked
  const main = gems.find(({ id, enabled }) => id === asked.main && enabled)
  const keys = keysOf(gems)
  const ranked = gems
    .map((gem, at) => ({ gem, at, ...rankOf(gem, main), gain: gainOf(gem.name, gains) }))
    .toSorted((one, other) => one.rank - other.rank || other.gain - one.gain || one.at - other.at)
  const said = new Map<number, string>()
  const skills = ranked.map(({ gem, why, gain }): OrderedGem => {
    const { id, name, group, enabled } = gem
    const facts = skillFacts(name)
    const source = sourceOf(gem)
    const sharesWith = said.get(group) ?? null
    said.set(group, sharesWith ?? id)
    return {
      id,
      name,
      why,
      ...(gem.givenBy && { givenBy: gem.givenBy }),
      supports: supportsOf(gem, keys.get(group) ?? name, asked),
      sharesWith,
      raises:
        enabled &&
        !source &&
        (gem === main || !facts || !FOR_ITS_EFFECT.has(facts.role) || gain > 0),
      later: waitsFor(level, source ? 0 : facts?.from, gem.from)
    }
  })
  const raise = skills.filter(({ raises }) => raises)
  const open = skills
    .filter(({ why, later }) => why !== 'off' && later === null)
    .flatMap((skill) => skill.supports.map((support) => ({ skill, support })))
  return {
    skills,
    raise: raise.map(({ id }) => id),
    raiseFirst: raise.find(({ later }) => later === null) ?? null,
    nextSupport: open.find(({ support }) => !support.isPlaced && support.later === null) ?? null
  }
}
