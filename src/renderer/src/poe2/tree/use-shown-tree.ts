import { useMemo } from 'react'
import { attributesFor, type Poe2BuildItem, type Poe2TreeSpec } from '../../../../shared/poe2/build'
import { treeIn } from '../../../../shared/poe2/build/build-view'
import { useAuthorNotes } from '../build/author-notes'
import { useBuild } from '../build/current-build'
import { usePhases } from '../build/PhaseStrip'
import type { BuildPhase } from '../../../../shared/poe2/build/phases'
import { itemName } from '../game-tip/item-tip'
import type { TipSubject } from '../game-tip/tip-view'
import { useGameWords } from '../game-tip/use-game-words'
import { classNameId } from '../../../../shared/poe2/class-names'
import { treeFor } from '../../../../shared/poe2/tree'
import { ascendancyOrder } from '../../../../shared/poe2/live/ascendancy-order'
import { treesNear } from '../../../../shared/poe2/live/set-path'
import { buildHasSets, placedAs, placedIn } from '../../../../shared/poe2/live/weapon-sets'
import { pointsHeld } from '../../../../shared/poe2/live/way-ahead'
import { buildScene, drawnScene } from './build-scene'
import { mainPointsOf, type MainPoints } from './main-points'
import { markedIds, type TreePoint, type TreeScene } from './tree-scene'
import { summarise, type TreeSummary } from './tree-summary'
import { inGameWords, pointSubject } from './tree-words'
import { trialsOf } from './trials'
import { useTreeArt } from './use-tree-art'
import { useTreeData } from './use-tree-data'

/** The file ties each jewel's text only to the tree it was saved with; of the others, how many. */
export type TreeJewels = {
  count: number
  /** In the words the person reads. */
  known: readonly Poe2BuildItem[]
}

export type ShownTree = {
  spec: Poe2TreeSpec | null
  /** Undefined while the points are read, null when the app does not have them. */
  scene: TreeScene | null | undefined
  summary: TreeSummary | null
  main: MainPoints | null
  /** The stage its new points are counted from. */
  before: BuildPhase | null
  jewels: TreeJewels
  /** The stage whose points the drawing shows as missing. */
  goal: BuildPhase | null
  /** What the hint over a point is about, by the game's English texts. */
  tipOf: (point: TreePoint) => TipSubject | null
}

const NO_JEWELS: Readonly<Record<string, Poe2BuildItem>> = {}

type Neighbour = { phase: BuildPhase | null; tree: Poe2TreeSpec | null }

/** The nearest stage on that side of the one on the screen with another tree of the same version. */
function useNeighbour(spec: Poe2TreeSpec | null, side: 'before' | 'after'): Neighbour {
  const build = useBuild((state) => state.build)
  const { phases, shown } = usePhases()
  return useMemo(() => {
    const place = shown ? phases.indexOf(shown) : -1
    const beside =
      place < 0
        ? []
        : side === 'after'
          ? phases.slice(place + 1)
          : phases.slice(0, place).toReversed()
    for (const phase of build && spec ? beside : []) {
      const tree = build && treeIn(build, phase.selection.treeIndex)
      if (tree && tree.index !== spec?.index && tree.treeVersion === spec?.treeVersion) {
        return { phase, tree }
      }
    }
    return { phase: null, tree: null }
  }, [build, spec, phases, shown, side])
}

/** The points the person marked by hand, and the next of theirs. */
export type HandMarked = {
  readonly taken: readonly number[]
  /** The tree of the stage they are in. */
  readonly now: number | undefined
  readonly next: number | undefined
  /** Those to give back. */
  readonly giveBack: readonly number[] | undefined
}

/** The tree of the stage on the screen. With `mine`, what the person has of it is lit and the rest of
 *  the stage is what is missing. */
export function useShownTree(
  mine: HandMarked | null = null,
  /** What the person is known to have, which their order in the ascendancy goes on from. */
  held: readonly number[] | null = null
): ShownTree {
  const { build, selection } = useBuild()
  const spec = build && selection ? treeIn(build, selection.treeIndex) : null
  const words = useGameWords()
  const whole = useTreeData(spec?.treeVersion ?? null)
  const own = build?.character.ascendancy ?? null
  const english = useMemo(() => whole && treeFor(whole, own), [whole, own])
  const data = useMemo(() => english && inGameWords(english, words), [english, words])
  const art = useTreeArt(spec?.treeVersion ?? null)
  const { phase: goal, tree: wanted } = useNeighbour(spec, 'after')
  const { phase: before, tree: had } = useNeighbour(spec, 'before')
  const character = build?.character
  const isSaved = selection?.treeIndex === build?.sets.activeTreeIndex
  const itemSet = build?.sets.items.find((set) => set.id === selection?.itemSetId)
  const bySocket = (isSaved ? itemSet?.jewelSockets : undefined) ?? NO_JEWELS
  const notes = useAuthorNotes()
  const { taken, now, next, giveBack } = mine ?? {}
  const trials = useMemo(
    () =>
      build && english
        ? trialsOf(ascendancyOrder({ build, tree: english, taken: held }))
        : undefined,
    [build, english, held]
  )
  const sets = useMemo(() => {
    if (!build || !english || !spec || !buildHasSets(build)) {
      return undefined
    }
    const [own, later] = [placedIn(english, spec), wanted ? placedIn(english, wanted) : null]
    const near = treesNear(build, english, null)
    const theirs = taken && placedAs(english, taken, (id) => [own, ...(near?.(id) ?? [])])
    return new Map([...(later ?? []), ...own, ...(theirs ?? [])])
  }, [build, english, spec, wanted, taken])
  const scene = useMemo(
    () =>
      spec && data && character
        ? buildScene({
            tree: data,
            spec,
            character,
            art,
            jewels: bySocket,
            goal: wanted,
            trials,
            sets,
            isNoted: (id) => notes('point', String(id)).length > 0
          })
        : data && null,
    [spec, data, character, art, bySocket, wanted, trials, sets, notes]
  )
  const summary = useMemo(
    () => (spec && scene && english ? summarise(spec, scene, english) : null),
    [spec, scene, english]
  )
  const drawn = useMemo(() => {
    if (!taken || !spec || !data || !character || !scene) {
      return scene
    }
    const { className, ascendancy } = character
    const ofClass = classNameId(ascendancy) ?? classNameId(className)
    return drawnScene({
      tree: data,
      character,
      art,
      jewels: bySocket,
      marked: pointsHeld(data, { taken, className: ofClass }).has,
      wanted: markedIds(spec),
      chosen: attributesFor(build!.sets.trees, {
        shown: spec.index,
        now: now ?? spec.index,
        taken
      }),
      leaving: new Set(giveBack),
      trials,
      sets,
      isNext: ({ id }) => id === next,
      isNoted: (id) => notes('point', String(id)).length > 0
    })
  }, [
    build,
    taken,
    now,
    next,
    giveBack,
    spec,
    data,
    character,
    scene,
    art,
    bySocket,
    trials,
    sets,
    notes
  ])
  const main = useMemo(() => {
    const named = summary?.named.map((point) => drawn?.byId.get(point.node.id) ?? point)
    return named && english ? mainPointsOf(named, english, had && markedIds(had)) : null
  }, [summary, drawn, english, had])
  const known = Object.values(bySocket).map((jewel) => ({
    ...jewel,
    name: itemName(jewel, { words }),
    lines: words.lines(jewel.lines)
  }))
  const count = Math.max(known.length, Object.keys(spec?.sockets ?? {}).length)
  const tipOf = (point: TreePoint): TipSubject | null =>
    english ? pointSubject(english, bySocket, point, notes('point', String(point.node.id))) : null
  return { spec, scene: drawn, summary, main, before, jewels: { known, count }, goal, tipOf }
}
