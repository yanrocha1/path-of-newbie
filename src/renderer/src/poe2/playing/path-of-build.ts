import { useEffect, useMemo } from 'react'
import type { Poe2Build, Poe2TreeSpec } from '../../../../shared/poe2/build'
import { saidLevel, treeIn } from '../../../../shared/poe2/build/build-view'
import { classNameId } from '../../../../shared/poe2/class-names'
import { pointsAhead, type PointsAhead } from '../../../../shared/poe2/live/points-ahead'
import { mostPointsAt } from '../../../../shared/poe2/live/level-points'
import { supposedFrom } from '../../../../shared/poe2/live/point-clicks'
import { pathStages, stepsWithin } from '../../../../shared/poe2/live/said-points'
import { setPath, type SetPath } from '../../../../shared/poe2/live/set-path'
import { setsNow, type SetsNow } from '../../../../shared/poe2/live/sets-now'
import { countSets } from '../../../../shared/poe2/live/weapon-sets'
import { inOrder, TREE_NOW } from '../../../../shared/poe2/live/way-ahead'
import { stageKey } from '../build/calculated'
import { chooseSets, useBuild } from '../build/current-build'
import { useKeptBuilds } from '../build/kept-builds'
import { usePhases } from '../build/PhaseStrip'
import { useLive as useLog } from '../live/live-store'
import { isStillToCome } from '../live/other-build'
import type { BuildPhase } from '../../../../shared/poe2/build/phases'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useTreeData } from '../tree/use-tree-data'
import { countPoints, passivesOf, pointsSpent, setCounts, stageCounts } from './count-points'
import { liveCharacter, useLive } from './live-character'
import { ownerOf } from './live-owner'
import { withCount } from './points-by-hand'

export type Path = {
  readonly build: Poe2Build
  readonly owner: string
  readonly points:
    | (ReturnType<typeof pointsAhead> &
        ReturnType<typeof countPoints> &
        ReturnType<typeof stageCounts>)
    | null
  readonly spec: Poe2TreeSpec | null
  readonly data: ReturnType<typeof useTreeData>
  /** The tree of the game itself, once it told of any point: the build may be of an older one. */
  readonly inGame: ReturnType<typeof useTreeData>
  readonly phases: readonly BuildPhase[]
  /** The stage of the character, not the one being looked at. */
  readonly stage: BuildPhase | null
  readonly live: ReturnType<typeof liveCharacter>
  /** Nobody the app knows plays this build yet: it is shown from its first stage. */
  readonly begins: boolean
  /** Only of a build with points of one set of weapons: in which each point goes. */
  readonly sets: SetPath | null
  /** How each set is, and what stops it. */
  readonly setsNow: SetsNow | null
  /** Which points they would be with another number of them. */
  readonly pointsFor: (count: number) => readonly number[] | null
  readonly canUndo: boolean
}

export function usePath(): Path | null {
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  const build = useBuild((state) => (isBuild ? state.build : null))
  const { phases, shown } = usePhases()
  const game = useLive((state) => state.game)
  const owner = build ? ownerOf(build) : ''
  const byHand = useLive((state) => state.byHand[owner])
  const log = useLog(({ state }) => state)
  const kept = useKeptBuilds((state) => state.kept)
  const stages = useMemo(() => (build ? pathStages(build, phases) : []), [build, phases])
  const version = build && treeIn(build, build.sets.activeTreeIndex)?.treeVersion
  const data = useTreeData(version ?? null)
  // The build may be of an older tree, which lacks points the game now has.
  const inGame = useTreeData(game?.taken ? TREE_NOW : null)
  return useMemo(() => {
    if (!build) {
      return null
    }
    const isElsewhere = game?.elsewhere === true
    // What was marked by hand is of who follows this build, and not of a character of another class.
    const known = liveCharacter(
      { game, byHand: isElsewhere ? undefined : byHand },
      saidLevel(build)
    )
    // The file is saved at its last stage, which is of nobody who still has to begin.
    const begins =
      known.source === 'build-file' && phases[0]?.level != null && isStillToCome(log, build, kept)
    // Who is at the first level took no point yet.
    const isNew = known.level === 1 && known.taken === null && known.source !== 'build-file'
    const live = begins ? { ...known, level: null } : isNew ? { ...known, taken: [] } : known
    // Nobody said the level: every tab speaks of the stage on the screen, and so does this one.
    const looked = live.source === 'build-file' && shown && !begins ? phases.indexOf(shown) : -1
    // Whoever marks points by hand says nothing of the level, and the file's may be far from theirs:
    // the stage then goes by the points.
    // So it is while the game told the points and not yet the level.
    const level =
      live.source === 'by-hand' ? (byHand?.level ?? null) : game?.taken ? game.level : live.level
    const follow = (taken: readonly number[] | null): PointsAhead | null =>
      data
        ? pointsAhead({ tree: data, stages, level, taken, stage: looked < 0 ? undefined : looked })
        : null
    const { className, ascendancy } = build.character
    const dropped = game ? game.marked?.dropped : isElsewhere ? undefined : byHand?.dropped
    const who = {
      className: classNameId(ascendancy) ?? classNameId(className),
      level: live.level,
      dropped,
      enteredAt: isElsewhere ? undefined : live.enteredAt
    }
    const isAscendancy = (id: number): boolean => Boolean(data?.nodes[String(id)]?.ascendancy)
    const countOf = (taken: readonly number[]): number =>
      data ? pointsSpent(data, taken, build, who) : 0
    const setsOf = (
      { stage, taken }: Pick<PointsAhead, 'stage' | 'taken'>,
      /** What they read of each set has all they have in it: never while points are being supposed. */
      rooms?: typeof live.rooms
    ): SetPath | null =>
      data
        ? setPath(build, data, {
            ...who,
            isLevelTold: level !== null,
            stage,
            taken,
            rooms,
            setPlaces: isElsewhere ? undefined : live.setPlaces,
            setsFull: isElsewhere ? undefined : live.setsFull
          })
        : null
    const nextOf = (from: PointsAhead, sets = setsOf(from)): PointsAhead['next'] => {
      const { next, taken } = from
      if (sets) {
        const stageOf = new Map(
          sets.steps.flatMap(({ put, stage }) => put.map(({ id }) => [id, stage] as const))
        )
        return [...stageOf].map(([id, stage]) => ({ id, stage }))
      }
      return data ? inOrder(next, build, data, { ...who, taken }) : []
    }
    /** What the person has when they say how many points: worked out only then. */
    const countedFrom = (from: PointsAhead | null, count: number): readonly number[] | null => {
      const own = from && stages[from.stage]
      if (!own || !data) {
        return null
      }
      // Too few for that stage, which nobody but the file told: the way begins at the first one.
      const isEarlier = game?.level == null && count < countOf(own.points)
      const sets = setsOf(from)
      if (sets) {
        const more = count - sets.counts.points
        const begin = setsOf({ stage: isEarlier ? 0 : from.stage, taken: [] })
        return more >= 0
          ? [...from.taken, ...stepsWithin(sets.steps, more)]
          : [...stepsWithin(begin?.steps ?? [], count), ...from.taken.filter(isAscendancy)]
      }
      const start = pointsAhead({
        tree: data,
        stages: isEarlier ? stages : [own],
        level: isEarlier ? null : live.level,
        taken: []
      })
      const fromStart = inOrder(start.next, build, data, { ...who, taken: [] }).map(({ id }) => id)
      return withCount(count, {
        taken: isEarlier ? fromStart : from.taken,
        fromStart,
        next: supposedFrom(
          nextOf(from).map(({ id }) => id),
          { tree: data, held: from.taken, dropped }
        ),
        isAscendancy
      })
    }
    const told = follow(live.taken)
    const read = told ? countOf(told.taken) : 0
    const toldCount =
      told && inGame && game?.taken ? pointsSpent(inGame, game.taken, build, who) : read
    // The points of the build stand in for those nobody told, and a stage may have more of them than
    // the level allows: only as many as fit are shown.
    const most = game?.level == null ? Infinity : mostPointsAt(game.level)
    const isSupposed =
      live.taken === null ||
      game?.source === 'build-file' ||
      (game?.taken === null && toldCount > most)
    const { said = isSupposed ? Math.min(toldCount, most) : toldCount } = live
    // A number never takes away a point the game told; more of them are the next ones of the way.
    const isGuessed = said > toldCount || (said < toldCount && game?.taken == null)
    const found = isGuessed ? follow(countedFrom(told, said - (toldCount - read))) : told
    const walked = found && setsOf(found, isElsewhere ? undefined : live.rooms)
    const next = found ? nextOf(found, walked) : []
    const sets = isElsewhere ? null : walked
    const isEstimated = isSupposed && live.said === undefined
    const alone = isElsewhere ? (game.taken ?? []) : null
    const points =
      found && data
        ? {
            ...found,
            // What the person says counts, even where fewer points than the game told would fit.
            count: said,
            total: sets
              ? countSets(sets.wanted.at(-1) ?? new Map()).points
              : countPoints(data, stages, []).total,
            ...(sets
              ? setCounts(sets, stages)
              : stageCounts(data, stages, next, {
                  stage: found.stage,
                  held: said - countOf(found.giveBack)
                })),
            next,
            nextStage: next[0]?.stage ?? found.nextStage,
            estimated: isEstimated,
            // Of this build there is nothing for them: only what they have, as in the Tree tab.
            ...(alone && {
              taken: alone,
              count: live.said ?? (inGame ? passivesOf(inGame, alone).length : alone.length),
              next: [],
              ascendancy: [],
              offPath: [],
              giveBack: [],
              left: 0,
              goal: null
            })
          }
        : null
    const stage = (points && !isElsewhere && phases[points.stage]) || null
    const wanted = points ? (phases[points.nextStage] ?? stage) : null
    return {
      build,
      owner,
      points,
      sets,
      // Of points only supposed from the build there is nothing to say as theirs.
      setsNow: sets && !isEstimated && !begins ? setsNow(sets, build, { ...who, level }) : null,
      spec: treeIn(build, wanted?.selection.treeIndex ?? build.sets.activeTreeIndex),
      data,
      inGame,
      phases,
      stage,
      live,
      begins,
      pointsFor: (count: number) => countedFrom(found, count),
      canUndo: game === null && (byHand?.past.length ?? 0) > 0
    }
  }, [build, owner, stages, phases, shown, data, inGame, game, byHand, log, kept])
}

/** The stage last put on the screen by the character's own progress, so that looking at another one
 *  is not undone right after. */
const followed = new Map<string, string>()

export function useFollowedStage(path: Path | null): void {
  // The same build saved again in its own file leaves the person at the stage they look at.
  const buildKey = path?.build.source.importedAt ?? ''
  const selection = path?.stage?.selection ?? null
  const key = selection && `${stageKey(buildKey, selection)}`
  const isTold = path !== null && (path.begins || path.live.source !== 'build-file')
  useEffect(() => {
    // The app opens on the stage the file was saved with, unless somebody said the level, or is still
    // to begin.
    if (!isTold) {
      followed.delete(buildKey)
    } else if (key && selection && followed.get(buildKey) !== key) {
      followed.set(buildKey, key)
      showStage(selection)
    }
  }, [buildKey, key, selection, isTold])
}

export function showStage(wanted: BuildPhase['selection']): void {
  const { selection } = useBuild.getState()
  if (selection && stageKey('', selection) !== stageKey('', wanted)) {
    chooseSets(wanted)
  }
}
