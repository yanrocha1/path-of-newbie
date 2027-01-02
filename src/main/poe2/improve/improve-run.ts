import { uncountedRewards } from '../../../shared/poe2/build/campaign-rewards'
import type {
  Poe2CalculatedStats,
  Poe2CheckUp,
  Poe2PhaseReading,
  Poe2PieceWishes,
  Poe2PlanGem,
  Poe2UnreadReason
} from '../../../shared/poe2/engine'
import { numberFacts, shownNumbers } from '../../../shared/poe2/engine/shown-numbers'
import {
  MOST_IMPROVE_STEPS,
  type BrokenStep,
  type FreeStep,
  type ImproveAbout,
  type ImproveStage,
  type ImproveStep,
  type PieceReport
} from '../../../shared/poe2/improve'
import { brokenSteps } from '../../../shared/poe2/improve/broken-steps'
import {
  bestFix,
  goalIn,
  pieceOrder,
  searchFor,
  shortAtBest,
  type WishesBySlot
} from '../../../shared/poe2/improve/piece-steps'
import type { PlanGoal, PlanState } from '../../../shared/poe2/plan'
import { losesNothing, worthOf } from '../../../shared/poe2/upgrades'
import type { PlanByTheApp } from '../plan/plan-desk'
import type { ImproveEngine, ImproveSubject } from './improve-engine'
import { pieceBoard } from './piece-board'
import { withoutTurnedOff } from './turned-off'

/** The engine says nothing of this build. */
export class NotMeasured extends Error {
  constructor(readonly reason: Poe2UnreadReason) {
    super(reason)
  }
}

export type ImproveSteps = {
  readonly steps: readonly ImproveStep[]
  readonly about: ImproveAbout | null
  readonly pieces?: readonly PieceReport[]
  /** Where to find what is missing is still to be measured from this one on. */
  readonly whole?: number
}

export type ImproveRunParts = {
  readonly engine: Pick<ImproveEngine, 'gems'>
  readonly subject: ImproveSubject
  readonly signal: AbortSignal
  /** Works out the plan of small steps, and answers when it ends. */
  readonly plan: (goal: PlanGoal, more: PlanByTheApp) => Promise<{ id: string; state: PlanState }>
  readonly tell: (stage: ImproveStage, so: ImproveSteps) => void
}

/** The person waits for this one: less than the search a conversation asks for. */
const SEARCH_SECONDS = 20
/** Far below the level of the build, what helps it is of no use to who is still getting there. */
const FAR_FROM_BUILD = 5
/** Most of what is missing is found in these, so they are asked first. */
const FIRST_PLACES = ['Ring 1', 'Ring 2', 'Amulet', 'Belt', 'Boots', 'Gloves']

const isNeed = (step: ImproveStep) =>
  step.kind === 'attribute' || step.kind === 'spirit' || step.kind === 'resistance'
type Need = Extract<BrokenStep, { kind: 'attribute' | 'spirit' | 'resistance' }>

/** Up to five steps, in the order they help: what does not work, what costs nothing, what to buy. Each
 *  one is told as soon as it is known, and one already told never changes place. */
export async function findImprovements(parts: ImproveRunParts): Promise<{
  readonly steps: readonly ImproveStep[]
  readonly pieces: readonly PieceReport[]
  readonly about: ImproveAbout
}> {
  const { engine, subject, signal, plan, tell } = parts
  const { build } = subject
  const isFarBelow = (level: number | null): boolean =>
    subject.of === 'person' && (level === null || subject.level < level - FAR_FROM_BUILD)
  let steps: readonly ImproveStep[] = []
  const unmeasured = new Set<ImproveStep>()
  let missed = false
  const valued = async <T>(work: Promise<Poe2PhaseReading<T>>): Promise<T | null> => {
    const answer = await work
    signal.throwIfAborted()
    if (answer.status === 'not-calculated') {
      missed = true
      return null
    }
    return answer.values
  }
  const board = pieceBoard(subject, valued, signal)
  const { wishes, wishesOf, valuesOf } = board

  tell('broken', { steps, about: null })
  const checked = await subject.checkUp(signal)
  signal.throwIfAborted()
  if (checked.status === 'not-calculated') {
    throw new NotMeasured(checked.reason)
  }
  const hasMainHand = !checked.values.facts.emptySlots.some((slot) => slot.startsWith('Weapon 1'))
  // Without them the engine counts a naked character: what it lacks is not what the person lacks.
  const withoutPieces = subject.unknown.length > 0
  const needsMainHand =
    !withoutPieces &&
    checked.values.findings.some(
      (one) => one.kind === 'empty-slot' && one.slot.startsWith('Weapon 2')
    )
  const [mainHandPlace = 'Weapon 1'] = subject.places
  const mainHand =
    needsMainHand && hasMainHand ? ((await valuesOf(mainHandPlace))?.category ?? null) : null
  const brokenIn = (checkUp: Poe2CheckUp): ReturnType<typeof brokenSteps> =>
    brokenSteps(checkUp, {
      level: subject.level,
      uncounted: subject.rewardsLeft
        ? { left: subject.rewardsLeft }
        : uncountedRewards(build, {
            itemSetId: build.sets.activeItemSetId,
            weaponSet: 1,
            skillSetId: build.sets.activeSkillSetId,
            treeIndex: build.sets.activeTreeIndex
          }),
      mainHand,
      // What a person copied is all that is known of them, and a guide of the planner has no plain pieces.
      unseen: subject.of === 'person' || build.source.kind === 'planner',
      bare: subject.bare
    })
  const { steps: broken, ...known } = withoutPieces
    ? whatToCopy(subject)
    : await withoutTurnedOff(checked.values, subject.level, brokenIn, () =>
        valued(subject.asks(signal))
      )
  let stats: Poe2CalculatedStats | null = null
  let isRead = false
  const about = (): ImproveAbout => {
    const facts = stats && numberFacts(stats)
    const isKnown = stats !== null && shownNumbers(stats).damage !== undefined
    // Until it is read, nobody says that it cannot be.
    const unknownDamage = !isRead ? null : (facts?.unknownDamage?.why ?? (isKnown ? null : 'zero'))
    const lacksWeapon = !hasMainHand || subject.unknown.some((slot) => slot === mainHandPlace)
    return {
      of: subject.of,
      lent: subject.lent,
      level: subject.saidLevel,
      unknownDamage,
      ...(stats && unknownDamage === 'zero' && lacksWeapon && { withoutWeapon: true as const }),
      skill: facts?.unknownDamage?.skill ?? stats?.phase.mainSkill ?? '',
      ...known,
      missed,
      ...(withoutPieces && { withoutPieces })
    }
  }
  const told = (stage: ImproveStage): void => {
    const whole = steps.findIndex((step) => unmeasured.has(step))
    tell(stage, {
      steps,
      about: about(),
      pieces: board.pieces(),
      ...(whole !== -1 && { whole })
    })
  }
  // What a jewel would give is asked first; with no answer the step only closes the list.
  const socket = broken.find((step) => step.kind === 'socket')
  steps = broken.filter((step) => step !== socket).slice(0, MOST_IMPROVE_STEPS)
  steps.filter(isNeed).forEach((step) => unmeasured.add(step))
  const room = (): number => MOST_IMPROVE_STEPS - steps.length
  if (room() > 0 && subject.point?.next) {
    const { point, to } = subject.point.next
    steps = [...steps, { kind: 'point', point, to }]
  }
  // All of this is known already: where to find each thing takes the engine most of a minute.
  told('broken')
  const isFar = isFarBelow(await subject.piecesFrom())
  // A piece of the finished build says nothing of what to look for that far below it.
  const theirs = subject.places.filter((slot) => !isFar || subject.wears(slot))
  stats = await valued(subject.stats(signal))
  isRead = true
  const today = stats && shownNumbers(stats)
  const knowsDamage =
    stats !== null && !numberFacts(stats).unknownDamage && today?.damage !== undefined
  const own = today && { life: today.life ?? 0, shield: today.shield ?? 0 }
  told('broken')
  for (const step of steps) {
    if (isNeed(step)) {
      const fixed = await withFix(step as Need)
      unmeasured.delete(step)
      steps = steps.map((one) => (one === step ? fixed : one))
      told('broken')
    }
  }

  let unknownSocket: ImproveStep | null = null
  if (socket && room() > 0) {
    const slot = `Jewel ${socket.point}`
    await wishesOf(slot)
    const found = wishes.get(slot)?.wishes ?? []
    if (found.length > 0) {
      steps = [...steps, { ...socket, wishes: found }]
      told('broken')
    } else {
      unknownSocket = socket
    }
  }

  if (room() > 0) {
    told('free')
    if (room() > 0 && !isFarBelow(await subject.stepsFrom())) {
      steps = [...steps, ...(await smallSteps(Math.max(1, room() - 1)))]
    }
  }

  if (!withoutPieces) {
    told('pieces')
    for (const slot of theirs) {
      await wishesOf(slot)
      told('pieces')
    }
    const ofBody = new Map([...wishes].filter(([slot]) => theirs.includes(slot)))
    const order = pieceOrder(ofBody, { today: own, knowsDamage, broken: steps.filter(isBroken) })
    for (const { slot, wishes: ofSlot } of order) {
      if (room() === 0) {
        break
      }
      const measured = await valuesOf(slot)
      if (measured) {
        const search = searchFor(measured, goalIn(slot, knowsDamage))
        steps = [...steps, { kind: 'piece', buy: { slot, wishes: ofSlot, search } }]
        told('pieces')
      }
    }
    if (unknownSocket && room() > 0) {
      steps = [...steps, unknownSocket]
      told('pieces')
    }
    await board.finish(knowsDamage, () => told('pieces'))
  }
  return { steps, about: about(), pieces: board.pieces() }

  /** Where to find what is missing without losing what the worn piece holds up. */
  async function withFix(step: Need): Promise<Need> {
    const taken = new Set(
      steps.flatMap((one) =>
        one !== step && 'buy' in one && (one.kind === 'empty' || one.buy.wishes.length > 0)
          ? [one.buy.slot]
          : []
      )
    )
    const places = theirs.toSorted((a, b) => orderOf(a) - orderOf(b))
    const asked = new Map<string, Poe2PieceWishes>()
    const found = step.kind === 'resistance' ? wishes : asked
    const shortOf =
      step.kind === 'resistance'
        ? null
        : step.kind === 'spirit'
          ? { what: 'spirit' as const, short: shortAtBest(step) }
          : { what: step.attribute, short: shortAtBest(step) }
    for (const slot of places) {
      if (shortOf === null) {
        await wishesOf(slot)
        continue
      }
      const some = await valued(subject.wishes(slot, shortOf, signal))
      if (some) {
        asked.set(slot, some)
      }
      if (some?.wishes.some(({ gain }) => gain.is === 'mend' && gain.left === 0)) {
        break
      }
    }
    const fix = bestFix(step, found as WishesBySlot, taken)
    const slot = fix?.slot ?? step.buy.slot
    const measured = theirs.includes(slot) ? await valuesOf(slot) : null
    if (!measured) {
      return step
    }
    const fixed = { ...step, buy: { ...step.buy, slot, wishes: fix?.wishes ?? [] } }
    const search = searchFor(measured, goalIn(slot, knowsDamage), fixed)
    return { ...fixed, buy: { ...fixed.buy, search } }
  }

  async function smallSteps(most: number): Promise<readonly FreeStep[]> {
    const goal: PlanGoal = knowsDamage ? 'both' : 'toughness'
    const raised = await valued(engine.gems())
    const gems: readonly Poe2PlanGem[] =
      raised?.gems.flatMap(({ group, toQuality }) =>
        toQuality && losesNothing(toQuality) && worthOf(toQuality.gain, goal, raised.minion) > 0
          ? [{ group, quality: toQuality.to }]
          : []
      ) ?? []
    const [spare, held] = [await subject.spare(), await subject.held()]
    signal.throwIfAborted()
    const { id, state } = await plan(goal, {
      gems,
      ownFirst: true,
      ...(held && { held }),
      extraSeconds: SEARCH_SECONDS,
      ...(spare > 0 && { sparePoints: spare })
    })
    signal.throwIfAborted()
    if (state.status !== 'ready') {
      missed ||= !(state.status === 'stopped' && state.reason === 'nothing-better')
      return []
    }
    return state.steps
      .slice(0, most)
      .map((card, at) => ({ kind: 'plan', plan: id, step: at + 1, card }))
  }
}

const whatToCopy = ({ canCopy, unknown }: ImproveSubject): ReturnType<typeof brokenSteps> => ({
  steps: canCopy ? [{ kind: 'copy', slots: unknown }] : [],
  unsure: [],
  lacks: true
})

const orderOf = (slot: string): number => {
  const at = FIRST_PLACES.indexOf(slot)
  return at === -1 ? FIRST_PLACES.length : at
}

const BROKEN: readonly ImproveStep['kind'][] = [
  'attribute',
  'spirit',
  'resistance',
  'copy',
  'empty',
  'charm',
  'socket'
]
const isBroken = (step: ImproveStep): step is BrokenStep => BROKEN.includes(step.kind)
