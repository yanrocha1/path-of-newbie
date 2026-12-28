import { asOverrides, attributesFor, type Poe2PlannerPlan } from '../../../../shared/poe2/build'
import {
  notesOf,
  type LevelWords,
  type NotedStage
} from '../../../../shared/poe2/build/planner-notes'
import { ascendancyOrder } from '../../../../shared/poe2/live/ascendancy-order'
import type { Poe2LiveCharacter } from '../../../../shared/poe2/live/live-character'
import type { SetPath } from '../../../../shared/poe2/live/set-path'
import type { SetsNow } from '../../../../shared/poe2/live/sets-now'
import { put, unitsOf, type Placed } from '../../../../shared/poe2/live/weapon-sets'
import type { PlayingTree } from '../../../../shared/poe2/windows/playing'
import type { PlayingSetsNow } from '../../../../shared/poe2/windows/playing-sets'
import { levelWords, stageOf } from '../build/author-notes'
import { phaseName } from '../build/PhaseStrip'
import type { Poe2Texts } from '../i18n/texts'
import { placesOf } from '../tree/trials'
import { canClick } from './click-point'
import { useLive } from './live-character'
import type { Path } from './path-of-build'

/** The game told each point: there is nothing to mark, only a number to correct. While the first ones
 *  are only supposed from the build, what the person marks says how many they have. */
const isToldByGame = (game: Poe2LiveCharacter | null): boolean =>
  game !== null && game.taken !== null && game.source === 'game-log'

function pointTips(
  { notes }: Poe2PlannerPlan,
  points: readonly number[],
  stage: NotedStage,
  levels: LevelWords
): NonNullable<PlayingTree['tips']> {
  const noted = new Set(notes.flatMap(({ kind, about }) => (kind === 'point' ? [about] : [])))
  return points
    .filter((id) => noted.has(String(id)))
    .map((point) => ({
      point,
      texts: notesOf(notes, { kind: 'point', about: String(point) }, stage, levels)
    }))
    .filter(({ texts }) => texts.length > 0)
}

/** Of which set of weapons each point is: theirs where they are, and the rest where the build wants it. */
export function setsDrawn({ placed, steps }: SetPath): Placed {
  return steps
    .flatMap((step) => step.put)
    .filter(({ id }) => !placed.has(id))
    .reduce(put, new Map(placed))
}

function drawnSets(path: SetPath): NonNullable<PlayingTree['sets']> {
  const units = unitsOf(setsDrawn(path))
  const of = (wanted: 1 | 2): number[] =>
    units.filter(({ set }) => set === wanted).map(({ id }) => id)
  return { one: of(1), two: of(2) }
}

/** Of `sets-now`, what the panel says of each. */
function setsShown({ sets, paid, isLost }: SetsNow, most: number): PlayingSetsNow {
  const [one, two] = sets.map((now) => ({
    has: now.has,
    of: now.of,
    open: now.open,
    missing: now.missing,
    most,
    ...(now.said && { said: now.said }),
    ...(isLost && { lost: true as const }),
    ...(now.isToCheck && { check: true as const }),
    ...(now.toFree > 0 && { free: now.toFree }),
    ...(now.back.length > 0 && { back: [...new Set(now.back.map(({ id }) => id))] }),
    ...(now.returning > 0 && { returning: now.returning }),
    ...(now.unnamed > 0 && { unnamed: now.unnamed }),
    ...(now.off && { off: now.off }),
    ...(paid[now.set - 1]! > 0 && { paid: paid[now.set - 1] })
  }))
  return [one!, two!]
}

/** The points somebody told the person has; null for those that only stand in for them. */
export function takenKnown({ points, live }: Path): readonly number[] | null {
  const { game } = useLive.getState()
  return points && !points.estimated && live.taken !== null && game?.source !== 'build-file'
    ? points.taken
    : null
}

export function treeOfPath(
  texts: Poe2Texts,
  path: Path,
  plan: Poe2PlannerPlan | null,
  doubt: string | null
): PlayingTree | null {
  const { points, spec, phases, live } = path
  // Its points are won in trials: worth a word only where this stage already has them.
  const inStage = points?.ascendancy.filter(({ stage }) => stage <= points.stage) ?? []
  const { game } = useLive.getState()
  // The person gives a number then, and that says nothing of the trials.
  const isCounted = game !== null && !isToldByGame(game)
  const taken = takenKnown(path)
  const order =
    points && path.data && !game?.elsewhere
      ? ascendancyOrder({
          build: path.build,
          tree: path.data,
          taken
        })
      : null
  // While nobody told the points, the way begins at the first.
  const now = taken === null ? order?.places.find(({ place }) => place === 1)?.id : order?.next
  const isTold = inStage.length > 0 && !isCounted
  return points && spec
    ? {
        version: spec.treeVersion,
        taken: points.taken,
        count: points.count,
        total: points.total,
        stages: phases.map((phase, index) => ({
          name: phaseName(texts, phase),
          points: points.wholeAt[index] ?? 0
        })),
        stage: points.stage,
        goal: points.goal,
        left: points.left,
        ahead: points.next.map(({ id }) => id),
        ascendancy: isTold && inStage.some(({ id }) => id === now) ? (now ?? null) : null,
        ...(isTold && order && now == null && { trialOpen: true }),
        ...(order && { trials: placesOf(order), won: order.taken }),
        offPath: points.offPath.length,
        giveBack: points.giveBack.length,
        ...(points.giveBack.length > 0 && { leaving: points.giveBack }),
        estimated: points.estimated,
        corrected: live.said !== undefined,
        inner: points.ascendancy.map(({ id }) => id),
        markable: !isToldByGame(game) && !game?.elsewhere,
        clickable: canClick(path),
        ...(game?.elsewhere && { elsewhere: true }),
        doubt,
        ...((doubt === texts.t('liveNotSeenYet') || doubt === texts.t('liveNotSeenOther')) && {
          unseen: true
        }),
        ...(path.begins && { begins: true }),
        ...(doubt === texts.t('liveOldTree') && { oldTree: true }),
        attributes: asOverrides(
          attributesFor(path.build.sets.trees, {
            shown: spec.index,
            now: path.stage?.selection.treeIndex ?? spec.index,
            taken: points.taken
          })
        ),
        ...(path.sets && { sets: drawnSets(path.sets) }),
        ...(path.sets && path.setsNow && { setsNow: setsShown(path.setsNow, path.sets.mostOpen) }),
        tips: plan
          ? pointTips(
              plan,
              [...points.taken, ...points.next.map(({ id }) => id)],
              {
                level: stageOf(phases[points.stage] ?? null).level,
                until: stageOf(phases[points.goal ?? points.stage] ?? null).until
              },
              levelWords(texts.t)
            )
          : []
      }
    : null
}
