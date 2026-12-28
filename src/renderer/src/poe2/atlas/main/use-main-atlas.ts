import { useMemo } from 'react'
import {
  isAtlasPoint,
  planPartsWithin,
  planSteps,
  stepsLeft,
  type AtlasNode,
  type AtlasPlan,
  type AtlasShownPart,
  type AtlasShownStep,
  type AtlasTree
} from '../../../../../shared/poe2/atlas'
import { useLive } from '../../live/live-store'
import { usePoe2Preferences } from '../../preferences/preferences-store'
import { toldByGame } from '../atlas-from-game'
import { withLater } from '../AtlasNextStep'
import { useTreeProgress } from '../atlas-progress'
import { useHeldByOther } from '../game-in-atlas'
import { useAtlasWords } from '../use-atlas-words'
import { mainNumbers } from './main-numbers'
import { mainScene, SOON, type MainScene } from './main-scene'

export type MainAtlas = {
  readonly tree: AtlasTree
  readonly placed: readonly number[]
  /** Taken by another character who may have this same Atlas, until the person says so or not. */
  readonly held: readonly number[]
  readonly options: Readonly<Record<string, string>>
  readonly passed: readonly number[]
  readonly plan: AtlasPlan | null
  /** The route with the next point after others, for one the game does not give yet. */
  readonly later: AtlasPlan | null
  readonly canUndo: boolean
  readonly parts: readonly AtlasShownPart[]
  readonly steps: readonly AtlasShownStep[]
  /** What the route still has to place, in its order. */
  readonly left: readonly number[]
  readonly next: AtlasNode | undefined
  /** Placed, with an option in the route, and nobody said which was taken: the last one first. */
  readonly unsaid: readonly number[]
  readonly numbers: ReadonlyMap<number, number>
  /** Points placed and to place, and how many are placed. */
  readonly total: number
  readonly done: number
  /** The app is reading the game, and marks the points by itself. */
  readonly isFollowing: boolean
  readonly scene: MainScene
}

/** Everything the screen shows of the main tree. `drawing`: the route being made on the map. */
export function useMainAtlas(tree: AtlasTree, drawing?: readonly number[]): MainAtlas {
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const { pointTitle } = useAtlasWords()
  const state = useTreeProgress(tree.id)
  const heldNow = useHeldByOther(tree.id)
  const isFollowing = useLive(
    ({ state: live }) => live !== null && live.on && live.trouble === null && !live.isReading
  )
  const now = useMemo(() => {
    const { placed: marked, plan, options, passed, past } = state
    const placed = marked.filter((id) => isAtlasPoint(tree, id))
    const has = new Set(placed)
    const held = heldNow.filter((id) => !has.has(id))
    const parts = planPartsWithin(plan, spoilers)
    const steps = parts
      .flatMap((part) => part.steps)
      .filter(({ point }) => isAtlasPoint(tree, point))
    const waiting = stepsLeft(tree, planSteps(plan), {
      placed,
      options,
      told: toldByGame(state),
      held
    })
    // One that only lacks its option is asked aside and holds nothing.
    const left = waiting.filter((id) => !has.has(id))
    const next = tree.nodes[String(left[0])]
    const ids = steps.flatMap(({ point }) => (held.includes(point) ? [] : [point]))
    const { numbers, done } = mainNumbers(tree, ids, placed)
    const asks = new Set(steps.flatMap(({ point, option }) => (option === null ? [] : [point])))
    return {
      tree,
      placed,
      held,
      options,
      passed,
      plan,
      later: next ? withLater(tree, { plan, placed: [...placed, ...held] }, next.id) : null,
      canUndo: past.length > 0,
      parts,
      steps,
      left,
      next,
      unsaid: placed
        .filter(
          (id) =>
            asks.has(id) &&
            !Object.hasOwn(options, id) &&
            tree.nodes[String(id)]!.options.length > 0
        )
        .toReversed(),
      numbers,
      total: numbers.size,
      done
    }
  }, [tree, state, spoilers, heldNow])
  const numbers = useMemo(
    () => (drawing ? mainNumbers(tree, drawing, now.placed).numbers : now.numbers),
    [tree, now, drawing]
  )
  const scene = useMemo(() => {
    const { placed, held, options, left } = now
    return mainScene({
      tree,
      placed,
      held,
      options,
      left: drawing?.filter((id) => !placed.includes(id)) ?? left,
      // Whoever makes a route needs to see where each point goes in it.
      soon: drawing ? Infinity : SOON,
      next: drawing ? undefined : left[0],
      numbers,
      titleOf: (id) => pointTitle(tree.nodes[String(id)]!, numbers.get(id))
    })
  }, [tree, now, drawing, numbers, pointTitle])
  return { ...now, numbers, scene, isFollowing }
}
