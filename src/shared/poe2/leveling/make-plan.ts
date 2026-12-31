import { actOfLevel, CAMPAIGN, type CampaignGives } from './campaign-table'
import { changeLeft } from './change-left'
import type { ActPoints, ActSkill, BuildAct, BuildActs } from './guide-acts'
import {
  bonusStep,
  editsInUse,
  keysOf,
  type LevelingEdits,
  type LevelingMarks
} from './leveling-saved'
import type { SaidCampaign } from './leveling-ipc'
import { nextIn } from './next-step'
import { pointsLeft } from './points-left'
import { campaignSteps, gemSteps, idMaker, inOrder, slug } from './plan-steps'
import {
  ENDGAME_ACT,
  LEVELING_ACTS,
  type LevelingAct,
  type LevelingActId,
  type LevelingPlan,
  type LevelingStep,
  type LevelingTotals,
  type LevelingUnknown
} from './leveling-types'

/** What the game's log told of who plays the build. */
export type LevelingPerson = {
  readonly level: number | null
  /** The highest act of its areas, and the one they are in now. */
  readonly act: LevelingActId | null
  readonly actNow: LevelingActId | null
  /** The bonuses the game wrote as taken, by their ids in the table. */
  readonly rewards: ReadonlySet<string>
  /** Points spent in the ascendancy. */
  readonly ascended: number
  /** All the points spent; null when the game did not tell them. */
  readonly taken: ReadonlySet<number> | null
}
export const NOBODY: LevelingPerson = {
  level: null,
  act: null,
  actNow: null,
  rewards: new Set(),
  ascended: 0,
  taken: null
}

export type PlanParts = {
  readonly build: string
  readonly path: string
  readonly guide: BuildActs
  /** The level the guide begins at, when it says it. */
  readonly begins?: number | null
  readonly edits: LevelingEdits
  readonly marks: LevelingMarks
  readonly person: LevelingPerson
  readonly said: SaidCampaign
}

/** More of them would not be read. */
const MOST_NAMED = 3

/** By this level nobody is still in the campaign. */
const SURELY_OVER = 70
/** And below this one nobody has ended it. */
const EARLIEST_END = 50

type Where = Pick<LevelingPlan, 'now' | 'nowFrom' | 'backIn' | 'over'>

/** The game itself shows that the campaign is over. */
export const hasEnded = ({ level, act }: Pick<LevelingPerson, 'level' | 'act'>): boolean =>
  act === ENDGAME_ACT || (level ?? 0) >= SURELY_OVER

/** The act they are in. The app may have begun to read the areas only now, with the person back in an
 *  early one: an act far behind their level is not their highest. */
export function whereOf(person: LevelingPerson, said: SaidCampaign): Where {
  const { level, act, actNow } = person
  const byLevel = level === null ? null : actOfLevel(level)
  const isBehind = act !== null && byLevel !== null && byLevel - act > 1
  const game = isBehind ? null : act
  const isOver = hasEnded(person)
  // Said of another character: the level of this one is still far from the end.
  const isOfAnother = level !== null && level < EARLIEST_END
  if (isOver || (said === 'done' && !isOfAnother)) {
    const backIn = actNow !== null && actNow !== ENDGAME_ACT ? actNow : null
    return {
      now: ENDGAME_ACT,
      nowFrom: isOver ? 'game' : 'person',
      backIn,
      over: { is: true, from: isOver ? 'game' : 'person' }
    }
  }
  // The level alone never says that the campaign ended.
  const likely = byLevel === ENDGAME_ACT ? 6 : byLevel
  const now = game ?? likely ?? 1
  return {
    now,
    nowFrom: game !== null ? 'game' : likely !== null ? 'level' : null,
    backIn: actNow !== null && actNow < now ? actNow : null,
    over: { is: false, from: null }
  }
}

/** False for who is surely still in it, whatever was said of another character. */
export function mayBeOver(person: LevelingPerson): boolean {
  const { now, nowFrom } = whereOf(person, null)
  const isInside = nowFrom === 'game' && now !== ENDGAME_ACT
  return !isInside && (person.level ?? EARLIEST_END) >= EARLIEST_END
}

const NOTHING: LevelingTotals = {
  points: 0,
  spirit: 0,
  fire: 0,
  cold: 0,
  lightning: 0,
  life: 0,
  lifePercent: 0,
  manaPercent: 0,
  charms: 0,
  ascendancy: 0
}

const summed = (all: readonly CampaignGives[]): LevelingTotals => {
  const sums = { ...NOTHING }
  for (const one of all) {
    for (const key of Object.keys(sums) as (keyof LevelingTotals)[]) {
      sums[key] += one[key] ?? 0
    }
  }
  return sums
}

/** The table, the guide, what the AI wrote and what is known of the person, as one plan. */
export function makePlan(parts: PlanParts): LevelingPlan {
  const { guide, marks, person, said, begins = null } = parts
  const edits = editsInUse(parts.edits)
  const where = whereOf(person, said)
  const idFor = idMaker()

  const turns = new Map<string, NonNullable<ActPoints['turn']>>()
  const left = pointsLeft(
    LEVELING_ACTS.flatMap((act) => guide[act].points ?? []),
    person
  )
  const seen = new Set<string>()
  const isSeen = (step: LevelingStep): boolean =>
    step.kind === 'bonus'
      ? CAMPAIGN.rewards.some(({ id }) => bonusStep(id) === step.id && person.rewards.has(id))
      : step.kind === 'points'
        ? seen.has(step.id)
        : step.kind === 'gem' && step.given
          ? step.given.points.some((id) => person.taken?.has(id))
          : // The first point of each trial spent is proof of it.
            step.kind === 'ascendancy' && person.ascended >= step.upTo - 1
  /** What was asked before the guide began, by the id it has in the guide; and then the other way. */
  const early = new Map<string, string>()
  const sameAs = new Map<string, string>()
  const isAskedAgain = ({ id }: LevelingStep): void => {
    const [wanted = ''] = id.split('@')
    const before = early.get(wanted)
    if (before !== undefined) {
      sameAs.set(id, before)
      early.delete(wanted)
    }
  }
  const stated = (step: LevelingStep): LevelingStep => {
    const mark = marks.steps[step.id] ?? marks.steps[sameAs.get(step.id) ?? '']
    const state = mark === true ? 'done' : mark === undefined && isSeen(step) ? 'seen' : 'later'
    return { ...step, state }
  }

  /** The next in its place already came, and the person never said they had it. */
  const oldWeapons: number[] = []
  const isGone = (until: number | undefined, id: string): boolean =>
    until !== undefined && person.level !== null && until <= person.level && !(id in marks.steps)

  let before: readonly ActSkill[] = []
  const acts = LEVELING_ACTS.map((act): LevelingAct => {
    const written = edits.acts[act] ?? {}
    const partOf = <Part extends keyof BuildAct>(part: Part) =>
      ({
        value: (written[part] ?? guide[act][part]) as BuildAct[Part],
        from: written[part] ? 'ai' : 'guide'
      }) as const
    const [skills, pieces, points] = [partOf('skills'), partOf('pieces'), partOf('points')]
    const gems = gemSteps(act, skills.value ?? [], before, skills.from, idFor)
    before = skills.value ?? before
    const common = { act, state: 'later' } as const
    const ready = guide[act].ready
    const readyGems = (skills.value === null ? (ready?.gems ?? []) : []).map(
      (one): LevelingStep => ({
        ...common,
        id: idFor(`ready/${slug(one.gem)}`, act),
        kind: 'gem',
        from: 'guide',
        ...one
      })
    )
    const steps: LevelingStep[] = [
      ...readyGems,
      ...campaignSteps(act, { edits, marks }),
      ...gems.steps,
      ...(pieces.value ?? ready?.pieces ?? []).flatMap(
        ({ slot, until, ...piece }): readonly LevelingStep[] => {
          const id = idFor(`piece/${slot}/${slug(piece.unique ?? piece.base ?? 'any')}`, act)
          if (isGone(until, id)) {
            oldWeapons.push(
              ...(slot === 'weapon' && piece.weaponSet !== 2 ? [piece.level ?? 0] : [])
            )
            return []
          }
          return [{ ...common, id, kind: 'piece', from: pieces.from, slot, ...piece }]
        }
      ),
      ...(points.value ?? []).flatMap((one): readonly LevelingStep[] => {
        const { key, level, why, toward = [], turn } = one
        const id = idFor(`points/${slug(key)}`, act)
        if (turn) {
          turns.set(id, turn)
        }
        const now = left.get(one)
        const isDone = now
          ? now.isSeen
          : // What the AI wrote names no point: with all of the guide's in the act taken, so is it.
            (guide[act].points?.length ?? 0) > 0 &&
            guide[act].points!.every((other) => left.get(other)?.isSeen)
        if (isDone) {
          seen.add(id)
        }
        // Once done it says what it was.
        const { take, back, moves } = now && !isDone ? now : one
        const ahead = toward.filter((point) => isDone || !person.taken?.has(point.id))
        return now?.isPast && !isDone && !(id in marks.steps)
          ? []
          : [
              {
                ...common,
                id,
                kind: 'points',
                from: points.from,
                take,
                back,
                level,
                why,
                ...(moves && { moves }),
                ...(ahead.length > 0 && take > 0 && { toward: ahead.slice(0, MOST_NAMED) })
              }
            ]
      })
    ]
    steps.filter(({ kind }) => kind === 'gem' || kind === 'piece').forEach(isAskedAgain)
    readyGems.forEach(({ id }) => early.set(id.replace('ready/', 'gem/'), id))
    if (pieces.value === null) {
      steps.filter(({ kind }) => kind === 'piece').forEach(({ id }) => early.set(id, id))
    }
    const { from, to, penalty, goal } = CAMPAIGN.acts[act - 1]!
    const unknown = (
      [
        ['gems', skills.value],
        ['pieces', pieces.value],
        ['points', points.value]
      ] as const
    ).flatMap(([name, value]): LevelingUnknown[] => (value === null ? [name] : []))
    return {
      id: act,
      state: act < where.now ? 'done' : act === where.now ? 'now' : 'later',
      from,
      to,
      penalty,
      goal,
      steps: inOrder(steps).map(stated),
      skills: gems.skills,
      unknown
    }
  })

  const isLeft = ({ state }: LevelingStep): boolean => state === 'later'
  const behind = acts
    .filter(({ id }) => id < where.now)
    .flatMap(({ steps }) =>
      steps.filter(({ kind }) => kind === 'bonus' || kind === 'ascendancy').filter(isLeft)
    )
  const ahead = acts
    .filter(({ id }) => id >= where.now)
    .flatMap(({ steps }) => steps.filter(isLeft))
  const change = changeLeft(
    acts.flatMap(({ steps }) => steps),
    { now: where.now, isOver: where.over.is, taken: person.taken, turns, oldWeapons }
  )
  const next =
    change?.id ??
    nextIn(
      ahead.filter(({ act }) => act === where.now),
      person.level,
      (step) => step.kind === 'points' && step.take + step.back > 0 && person.taken !== null
    )?.id ??
    behind[0]?.id ??
    ahead[0]?.id ??
    null

  const has = (id: string): boolean =>
    acts.some(({ steps }) =>
      steps.some((step) => step.id === id && (step.state === 'done' || step.state === 'seen'))
    )
  const counted = CAMPAIGN.rewards.filter(({ act }) => act !== ENDGAME_ACT || where.over.is)
  const taken = counted.filter(({ id }) => has(bonusStep(id)))
  // What a choice adds is only of who took it: it counts on both sides.
  const chosen = taken.flatMap(({ id, options }) =>
    options.filter((one) => one.id === marks.options[bonusStep(id)]).map(({ adds }) => adds)
  )
  const trials = CAMPAIGN.ascensions.filter(({ act }) => act !== ENDGAME_ACT || where.over.is)
  const passed = trials.filter(({ upTo }) => has(`ascendancy/${upTo}`))
  const ofTrials = (some: typeof trials): CampaignGives => ({ ascendancy: some.length * 2 })

  return {
    build: parts.build,
    path: parts.path,
    byAi: keysOf(edits).length > 0,
    hasAi: keysOf(parts.edits).length > 0,
    begins,
    acts: acts.map((act) => ({
      ...act,
      steps: act.steps.map((step) => (step.id === next ? { ...step, state: 'now' } : step))
    })),
    ...where,
    level: person.level,
    next,
    left: behind.map(({ id }) => id),
    earned: {
      has: summed([...taken.map(({ gives }) => gives), ...chosen, ofTrials(passed)]),
      all: summed([...counted.map(({ gives }) => gives), ...chosen, ofTrials(trials)])
    }
  }
}
