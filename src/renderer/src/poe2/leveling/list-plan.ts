import type {
  LevelingAct,
  LevelingAscendancy,
  LevelingBonus,
  LevelingFlask,
  LevelingGem,
  LevelingPiece,
  LevelingPlan,
  LevelingPoints,
  LevelingSkill,
  LevelingSupport
} from '../../../../shared/poe2/leveling'

/** A skill with something new in the act. */
export type ListedSkill = {
  readonly gem: string
  /** Empty when it was in use before. */
  readonly steps: readonly LevelingGem[]
  readonly supports: readonly LevelingSupport[]
  /** Supports it already had. */
  readonly had: readonly string[]
}
export type ListedAct = {
  readonly skills: readonly ListedSkill[]
  /** Skills in use before that the plan no longer has, and that no gem says it replaces. */
  readonly gone: readonly string[]
  /** In use before, with nothing new. */
  readonly kept: readonly string[]
  readonly pieces: readonly (LevelingPiece | LevelingFlask)[]
  readonly campaign: readonly (LevelingBonus | LevelingAscendancy)[]
  readonly points: readonly LevelingPoints[]
}

/** Every step of an act once, by what it is about. `before`: the skills of the last act that says any. */
export function listedAct(act: LevelingAct, before: readonly LevelingSkill[]): ListedAct {
  const gems: LevelingGem[] = []
  const supports: LevelingSupport[] = []
  const pieces: (LevelingPiece | LevelingFlask)[] = []
  const campaign: (LevelingBonus | LevelingAscendancy)[] = []
  const points: LevelingPoints[] = []
  for (const step of act.steps) {
    switch (step.kind) {
      case 'gem':
        gems.push(step)
        break
      case 'support':
        supports.push(step)
        break
      case 'piece':
      case 'flask':
        pieces.push(step)
        break
      case 'bonus':
      case 'ascendancy':
        campaign.push(step)
        break
      case 'points':
        points.push(step)
    }
  }
  const names = new Set([
    ...act.skills.map(({ gem }) => gem),
    ...gems.map(({ gem }) => gem),
    ...supports.map(({ skill }) => skill)
  ])
  const all = [...names].map((gem): ListedSkill => ({
    gem,
    steps: gems.filter((step) => step.gem === gem),
    supports: supports.filter(({ skill }) => skill === gem),
    had: (act.skills.find((skill) => skill.gem === gem)?.supports ?? [])
      .filter(({ step }) => step === null)
      .map((support) => support.gem)
  }))
  const isNew = ({ steps, supports: own }: ListedSkill): boolean => steps.length + own.length > 0
  const firstOf = ({ steps, supports: own }: ListedSkill): number =>
    act.steps.findIndex((step) => [...steps, ...own].some(({ id }) => id === step.id))
  const replaced = new Set(gems.map(({ instead }) => instead))
  return {
    // In the order of the act, by the first thing each one asks.
    skills: all.filter(isNew).toSorted((a, b) => firstOf(a) - firstOf(b)),
    kept: all.filter((skill) => !isNew(skill)).map(({ gem }) => gem),
    gone:
      act.skills.length === 0
        ? []
        : before.map(({ gem }) => gem).filter((gem) => !names.has(gem) && !replaced.has(gem)),
    pieces,
    campaign,
    points
  }
}

export function listedPlan(plan: LevelingPlan): readonly ListedAct[] {
  let before: readonly LevelingSkill[] = []
  return plan.acts.map((act) => {
    const listed = listedAct(act, before)
    before = act.skills.length > 0 ? act.skills : before
    return listed
  })
}

const nameOf = ({ unique, base }: LevelingPiece): string | null => unique ?? base
const kindOf = ({ slot }: LevelingPiece): string => slot.replace(/\d$/, '')

/** By the step of a piece: the one the plan had in that place before it, when it surely leaves. */
export function piecesLeaving(plan: LevelingPlan): ReadonlyMap<string, LevelingPiece> {
  const worn = new Map<string, LevelingPiece>()
  const leaving = new Map<string, LevelingPiece>()
  for (const { steps } of plan.acts) {
    const pieces = steps.filter((step) => step.kind === 'piece')
    const came = pieces.map((step) => {
      const place = `${step.slot} ${step.weaponSet ?? 1}`
      const old = worn.get(place)
      worn.set(place, step)
      if (step.swaps && old) {
        worn.set(`${step.slot} 2`, old)
      }
      return { step, old }
    })
    // One that only goes to the other hand, or to the other ring, does not leave.
    const stays = (old: LevelingPiece): boolean =>
      [...worn.values()].some((one) => kindOf(one) === kindOf(old) && nameOf(one) === nameOf(old))
    for (const { step, old } of came) {
      const name = old && nameOf(old)
      if (old && name && !stays(old) && (step.leaves === undefined || step.leaves === name)) {
        leaving.set(step.id, old)
      }
    }
  }
  return leaving
}
