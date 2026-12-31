import { CAMPAIGN } from './campaign-table'
import { changeLeft } from './change-left'
import type { ActPoints, ActSkill, BuildAct, BuildActs } from './guide-acts'
import {
  bonusStep,
  editsInUse,
  keysOf,
  NO_POINT,
  type LevelingEdits,
  type LevelingMarks
} from './leveling-saved'
import type { SaidCampaign } from './leveling-ipc'
import { nextOf } from './next-step'
import { asksOfAll, bonusesKnown, provenSteps } from './bonuses-known'
import { pointsUnsaid } from './points-purse'
import { whereOf, type LevelingPerson } from './person-now'
import { pointsLeft, type PointsLeft } from './points-left'
import { earnedOf } from './leveling-totals'
import { campaignSteps, gemSteps, idMaker, inOrder, slug } from './plan-steps'
import {
  LEVELING_ACTS,
  type LevelingAct,
  type LevelingPlan,
  type LevelingStep,
  type LevelingUnknown
} from './leveling-types'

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
  /** One nobody spends a point of the levels on. */
  readonly isFree?: (point: number) => boolean
}

const pick = ({ upTo, isMaybe }: PointsLeft) => ({ upTo, isMaybe })

/** More of them would not be read. */
const MOST_NAMED = 3

/** The table, the guide, what the AI wrote and what is known of the person, as one plan. */
export function makePlan(parts: PlanParts): LevelingPlan {
  const { guide, marks, person, said, begins = null } = parts
  const edits = editsInUse(parts.edits)
  const where = whereOf(person, said)
  const idFor = idMaker()

  const turns = new Map<string, NonNullable<ActPoints['turn']>>()
  const bonuses = bonusesKnown(marks, person, parts.isFree)
  const left = pointsLeft(
    LEVELING_ACTS.flatMap((act) => guide[act].points ?? []),
    { ...person, bonuses, isFree: parts.isFree }
  )
  /** What the person can do with the points they have, and what waits for the ones to come. */
  const can = {
    possible: new Set<string>(),
    sure: new Set<string>(),
    waiting: new Set<string>(),
    maybe: new Set<string>()
  }
  /** By a step whose points the person does not have: the bonus that gives them. */
  const giving = new Map<string, string>()
  /** The mark was for fewer points than the person can have by now. */
  const old = new Set<string>()
  const isOld = (id: string, upTo: number | undefined): boolean =>
    marks.steps[id] === true && upTo !== undefined && (marks.points?.[id] ?? 0) < upTo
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
  const isAbsent = ({ id }: LevelingStep): boolean =>
    // With nobody playing it yet, none was taken.
    person.level === null ||
    CAMPAIGN.rewards.some((one) => bonusStep(one.id) === id && bonuses.absent.has(one.id))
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
    const mark = old.has(step.id)
      ? undefined
      : (marks.steps[step.id] ?? marks.steps[sameAs.get(step.id) ?? ''])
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
          const name = slug(piece.unique ?? piece.base ?? 'any')
          const id = idFor(`piece/${slot}/${piece.swaps ? 'swap-' : ''}${name}`, act)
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
        const now = left.get(one)
        // Its mark says nothing of the points that surely come later.
        const ofStep = idFor(`points/${slug(key)}`, act)
        const id = now?.knows !== undefined ? `${NO_POINT}${now.knows}` : ofStep
        if (turn) {
          turns.set(id, turn)
        }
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
        if (isOld(id, isDone || now?.knows !== undefined ? undefined : now?.upTo)) {
          old.add(id)
        }
        const isMarked = id in marks.steps && !old.has(id)
        const rest = now && !isDone ? now.rest : undefined
        const restId = idFor(`points/${slug(key)}/rest`, act)
        if (isOld(restId, rest?.upTo)) {
          old.add(restId)
        }
        if (now) {
          if (now.lacks !== undefined) {
            giving.set(id, bonusStep(now.lacks))
          }
          can[now.isMaybe ? 'maybe' : now.isNow ? 'possible' : 'waiting'].add(id)
          can.waiting.add(restId)
          if (now.isSure) {
            can.sure.add(id)
          }
        }
        const ahead = toward.filter((point) => isDone || !person.taken?.has(point.id))
        const stepOf = (
          own: Pick<PointsLeft, 'take' | 'back' | 'level' | 'moves' | 'upTo' | 'isMaybe'>,
          name: string
        ) =>
          ({
            ...common,
            id: name,
            kind: 'points',
            from: points.from,
            take: own.take,
            back: own.back,
            level: own.level,
            why,
            ...(own.moves && { moves: own.moves }),
            ...(own.upTo !== undefined && { upTo: own.upTo }),
            ...(own.isMaybe && { isMaybe: own.isMaybe }),
            ...(ahead.length > 0 && own.take > 0 && { toward: ahead.slice(0, MOST_NAMED) })
          }) as const
        const isOver = now !== undefined && !isDone && !isMarked
        const isHidden =
          isOver &&
          (now.isPast || (rest !== undefined && !now.isNow && take + back + (moves ?? 0) === 0))
        const when = isOver ? now.level : level
        const isSpread = one.isGradual === true && !isDone && take > 1 && !now?.isNow
        return [
          ...(isHidden
            ? []
            : [
                {
                  ...stepOf(
                    { take, back, moves, level: when, ...(!isDone && now && pick(now)) },
                    id
                  ),
                  ...(isSpread && { isSpread })
                }
              ]),
          ...(rest ? [{ ...stepOf({ ...rest, back: 0 }, restId), isSpread: true as const }] : [])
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

  const all = acts.flatMap(({ steps }) => steps)
  const proven = provenSteps(bonuses, person, parts.isFree ?? (() => false))
  const behind = all.filter(
    ({ id, act, kind, state }) =>
      act < where.now &&
      state === 'later' &&
      (kind === 'bonus' || kind === 'ascendancy') &&
      !proven.has(id)
  )
  const change = changeLeft(all, {
    now: where.now,
    isOver: where.over.is,
    turns,
    oldWeapons,
    taken: person.taken
  })
  const known = {
    steps: all,
    now: where.now,
    level: person.level,
    change,
    ...can,
    giving,
    isAbsent
  }
  const next = nextOf(known)
  const spare = all.find(({ id, state }) => can.maybe.has(id) && state === 'later')
  const beside = nextOf(known, (step) => step.kind === 'points' && step.back === 0)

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
    ...(beside !== next && { beside }),
    ...(spare && { spare: spare.id }),
    unsaid: pointsUnsaid(bonuses),
    ...(asksOfAll(marks, person, bonuses) && { asks: true }),
    ...(marks.all && marks.all.level === person.level && { saidAll: true }),
    left: behind.map(({ id }) => id),
    earned: earnedOf(all, marks, where.over.is)
  }
}
