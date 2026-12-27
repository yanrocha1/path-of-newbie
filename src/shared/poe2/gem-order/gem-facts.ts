import roles from './gem-roles.json'

export type GemRole = 'damage' | 'minion' | 'meta' | 'curse' | 'effect' | 'guard' | 'move' | 'other'
/** Where a skill comes from when no uncut gem gives it. `other`: the game's data does not say. */
export type GemSource = 'ascendancy' | 'item' | 'other'

type SkillFacts = {
  readonly role: GemRole
  /** The character level that can first use it. */
  readonly from: number
  readonly keepsSpirit: boolean
  /** The lowest uncut skill or Spirit gem that gives it; null when none does. */
  readonly uncut: number | null
  /** Null for one the person cuts, and raises, with uncut gems. */
  readonly source: GemSource | null
}
type SupportFacts = {
  /** The lowest uncut support gem that gives it; null when none does. The character level it asks for
   *  is not in the game's data. */
  readonly uncut: number | null
  /** The game's names for the supports it is one of. */
  readonly families: readonly string[]
  /** `own`: Spirit of its own. `cost`: raises what its skill costs, which is Spirit in some. */
  readonly spirit: 'own' | 'cost' | null
}

/** The character level each uncut skill gem asks for, by its level. */
const TIER_LEVELS = [0, 3, 6, 10, 14, 18, 22, 26, 31, 36, 41, 46, 52, 58, 64, 66, 72, 78, 84, 90]
const levelOf = (tier: number): number => TIER_LEVELS[Math.max(1, tier) - 1] ?? 0

type Row = readonly (string | number)[]
const SKILLS = new Map<string, Row>(Object.entries(roles.skills))
const SUPPORTS = new Map<string, Row>(Object.entries(roles.supports))

/** "Spectre: Some Monster" is in the list as "Spectre: {0}". */
const rowOf = (name: string): Row | undefined =>
  SKILLS.get(name) ?? SKILLS.get(name.replace(/: .+$/, ': {0}'))

/** Null for a gem the game's data does not have. */
export function skillFacts(name: string): SkillFacts | null {
  const [role, tier, spirit, source] = rowOf(name) ?? []
  return role === undefined
    ? null
    : {
        role: role as GemRole,
        from: levelOf(Number(tier)),
        uncut: Number(tier) || null,
        keepsSpirit: spirit === 1,
        source: (source as GemSource | undefined) ?? null
      }
}

export function supportFacts(name: string): SupportFacts | null {
  const [tier, spirit, ...families] = SUPPORTS.get(name) ?? []
  return tier === undefined
    ? null
    : {
        uncut: Number(tier) || null,
        families: families.map(String),
        spirit: spirit === 1 ? 'own' : spirit === 2 ? 'cost' : null
      }
}

/** Every support of the game's data that is of one of these families, in the data's order. */
export const supportsOfFamilies = (families: readonly string[]): readonly string[] =>
  [...SUPPORTS]
    .filter(([, [, , ...own]]) => own.some((family) => families.includes(String(family))))
    .map(([name]) => name)

/** Whether a text names a skill that is not `own`: "Use Comet for bosses" is not said of another. */
export const otherSkillIn = (text: string, own: string): boolean => {
  const rest = own === '' ? text : text.replaceAll(own, '')
  return [...SKILLS.keys()].some((name) => rest.includes(name))
}
