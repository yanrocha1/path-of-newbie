import { useMemo } from 'react'
import { attributesFor, treeIn, type PointAttribute } from '../../../../shared/poe2/build'
import { selectionAtLevel } from '../../../../shared/poe2/build/phases'
import { treeFor } from '../../../../shared/poe2/tree'
import { ascendancyOrder } from '../../../../shared/poe2/live/ascendancy-order'
import { takenAsSaid } from '../../../../shared/poe2/live/said-points'
import { costBetween, setPath } from '../../../../shared/poe2/live/set-path'
import { placedAs, placedIn } from '../../../../shared/poe2/live/weapon-sets'
import { setsDrawn } from '../playing/tree-of-path'
import { goalOf, TREE_NOW, wantedIn } from '../../../../shared/poe2/live/way-ahead'
import { artName } from '../art/class-art'
import { useBuild } from '../build/current-build'
import { useLive } from '../live/live-store'
import { useSocketed } from '../live/own-jewels-view'
import { useIsOther } from '../live/played'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useGameWords } from '../game-tip/use-game-words'
import type { TipSubject } from '../game-tip/tip-view'
import { liveTree, type LiveTree } from './live-tree'
import type { TreePoint } from './tree-scene'
import { inGameWords, pointSubject } from './tree-words'
import { trialsOf } from './trials'
import { useTreeArt } from './use-tree-art'
import { useTreeData } from './use-tree-data'

const NO_JEWELS = {}

/** The person's own tree, the way to the stage on the screen, and the next point of theirs. Null when
 *  the game's log does not tell the points; undefined while the tree's data is read. */
export function useLiveTree(
  /** Those of theirs that the stage they are in has no use for. */
  giveBack: readonly number[] | undefined
):
  | (LiveTree & {
      /** What the hint over a point is about, by the game's English texts. */
      readonly tipOf: (point: TreePoint) => TipSubject | null
    })
  | null
  | undefined {
  const words = useGameWords()
  const taken = useLive(({ state }) => state?.character?.taken ?? null)
  const said = useLive(({ state }) => state?.character?.said)
  const dropped = useLive(({ state }) => state?.character?.marked?.dropped)
  const rooms = useLive(({ state }) => state?.character?.rooms)
  const setPlaces = useLive(({ state }) => state?.character?.setPlaces)
  const enteredAt = useLive(({ state }) => state?.character?.enteredAt)
  const setsFull = useLive(({ state }) => state?.character?.setsFull)
  const level = useLive(({ state }) => state?.character?.level ?? null)
  const className = useLive(({ state }) => state?.className ?? null)
  const isOther = useIsOther()
  // A build that is not of who is playing is no target of theirs.
  const isBuild = usePoe2Preferences((state) => state.character === 'build') && !isOther
  const { build, selection } = useBuild()
  const spec = isBuild && build && selection ? treeIn(build, selection.treeIndex) : null
  const whole = useTreeData(taken ? TREE_NOW : null)
  const data = useMemo(() => whole && treeFor(whole, className), [whole, className])
  const art = useTreeArt(taken ? TREE_NOW : null)
  const { mine: jewels } = useSocketed()
  const attributes = useMemo(() => {
    if (!isBuild || !build || !spec) {
      return new Map<number, PointAttribute>()
    }
    const now = selectionAtLevel(build, level).treeIndex
    return attributesFor(build.sets.trees, { shown: spec.index, now, taken: taken ?? [] })
  }, [isBuild, build, spec, level, taken])
  // The points the person says the game did not tell count for the way, and are not drawn as theirs.
  const counted = useMemo(
    () =>
      isBuild && build && data && taken
        ? takenAsSaid(build, data, { taken, level, className, said, dropped, enteredAt })
        : taken,
    [isBuild, build, data, taken, level, className, said, dropped, enteredAt]
  )
  const sets = useMemo(() => {
    const path =
      isBuild && build && data && taken
        ? setPath(build, data, { taken, level, dropped, enteredAt })
        : null
    const target = path && spec?.treeVersion === TREE_NOW && data ? placedIn(data, spec) : null
    if (!path || !data || !target) {
      return undefined
    }
    const more = placedAs(data, counted ?? [], [path.placed, target, ...path.wanted])
    return {
      of: new Map([...target, ...setsDrawn(path)]),
      points: path.counts.points,
      missing: costBetween(path, more, target).take
    }
  }, [isBuild, build, data, taken, level, dropped, enteredAt, spec, counted])
  const look = useMemo(
    () => ({
      shown: data ? inGameWords(data, words) : undefined,
      art,
      leaving: new Set(giveBack),
      trials:
        spec && build && data && taken
          ? trialsOf(ascendancyOrder({ build, tree: data, taken }))
          : undefined,
      chosen: attributes,
      own: new Map(jewels.map(({ socket, drawn }) => [socket, drawn])),
      sets
    }),
    [data, words, art, spec, build, taken, giveBack, attributes, sets, jewels]
  )
  const wanted = useMemo(
    () => (build && data && spec?.treeVersion === TREE_NOW ? wantedIn(spec, build, data) : null),
    [spec, build, data]
  )
  const goal = useMemo(
    () =>
      isBuild && build && data && counted
        ? goalOf(build, data, {
            taken: counted,
            level,
            className,
            dropped,
            rooms,
            setPlaces,
            setsFull,
            enteredAt
          })
        : null,
    [
      isBuild,
      build,
      data,
      counted,
      level,
      className,
      dropped,
      rooms,
      setPlaces,
      setsFull,
      enteredAt
    ]
  )
  return useMemo(
    () =>
      taken && data
        ? {
            ...liveTree(
              data,
              taken,
              className && artName(className),
              wanted,
              goal,
              look,
              counted ?? taken
            ),
            tipOf: (point: TreePoint) => {
              const jewel = jewels.find(({ socket }) => socket === point.node.id)
              if (jewel) {
                return { kind: 'item', item: jewel.item, worn: true, mine: true }
              }
              const subject = pointSubject(data, NO_JEWELS, point)
              // Without a build of theirs there is none to say which attribute.
              return subject?.kind === 'point' && !isBuild
                ? { ...subject, attribute: undefined }
                : subject
            }
          }
        : data && null,
    [data, taken, className, wanted, goal, look, counted, isBuild, jewels]
  )
}
