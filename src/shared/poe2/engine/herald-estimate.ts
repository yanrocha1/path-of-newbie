/** Whose the explosion is wherever only its number comes. */
export const HERALD_OF_CHAYULA = 'Herald of Chayula'

/** What the person said of how they play, for the explosion of a Herald: only for the attack they said it of. */
export type HeraldPace = {
  /** The attack that puts the Decay on, by its English name. */
  readonly skill: string
  /** Seconds from one explosion to the next; null for the app's own. */
  readonly cycle: number | null
  /** Hits a second on the target; null for the engine's. */
  readonly hits: number | null
}

/** poe2: the engine has no number for this explosion: the harness works it out, and it is an estimate. */
export type HeraldEstimate = {
  readonly name: string
  readonly level: number
  /** The attack that puts the Decay on. */
  readonly source: string
  /** Of the gem at this level, and the multiplier of the set of weapons the attack uses. */
  readonly decay: number
  readonly increased: number
  readonly decayPerHit: number
  readonly hitSet: 1 | 2
  /** What one of Decay does as chaos damage, in the set of weapons the explosion comes with. */
  readonly scale: number
  readonly explosionSet: 1 | 2
  /** The Decay at which the game marks the target. */
  readonly full: number | null
  /** Seconds of the cycle the explosion takes, with no hit in them. */
  readonly rest: number
  readonly usualHits: number | null
  readonly usualCycle: number | null
  /** In use now: the person's, or the usual ones. */
  readonly hits: number | null
  readonly cycle: number | null
  readonly stored: number | null
  readonly explosion: number | null
  readonly damagePerSecond: number | null
  /** What the attack does, or the sum the person chose, and of which skill; null when it adds up several. */
  readonly attack: number | null
  readonly attackSkill: string | null
  /** How many times a second the attack is used: while the explosion is shown, the speed is its own. */
  readonly attackSpeed: number | null
  /** The damage on the screens is this one: the attack beside it does less. */
  readonly isShown: boolean
}

/** "stored": the number is only of the hit: what the skill gathers comes back as damage the engine does
 *  not count. "zero": the engine has no number for the skill. */
export type UnknownDamage = 'stored' | 'zero'

/** What the app adds to the damage the engine gives. */
export type DamageFacts = {
  /** The explosion the engine does not count: in place of the damage, or beside it. */
  readonly herald?: HeraldEstimate
  /** What the damage leaves out, and of which skill. */
  readonly unknown?: UnknownDamage
  readonly unknownSkill?: string
}

export type ChaosFact = {
  /** Chaos damage does nothing to it, so its chaos resistance means nothing. */
  readonly chaosImmune?: boolean
}

export const PACE_LIMITS = { cycle: { min: 1, max: 120 }, hits: { min: 0.1, max: 50 } } as const
const SKILL = /^[\p{L}\d' ,:().-]{1,60}$/u

/** Null for a number nobody would play at. */
export function paceNumber(what: keyof typeof PACE_LIMITS, value: unknown): number | null {
  const { min, max } = PACE_LIMITS[what]
  return typeof value === 'number' && value >= min && value <= max
    ? Math.round(value * 100) / 100
    : null
}

/** Undefined for what says nothing, whoever wrote it. */
export function heraldPaceIn(raw: unknown): HeraldPace | undefined {
  const { skill, cycle, hits } = (raw ?? {}) as Record<string, unknown>
  const pace = { cycle: paceNumber('cycle', cycle), hits: paceNumber('hits', hits) }
  return typeof skill === 'string' &&
    SKILL.test(skill) &&
    (pace.cycle !== null || pace.hits !== null)
    ? { skill, ...pace }
    : undefined
}
