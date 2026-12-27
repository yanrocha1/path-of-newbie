import { useMemo } from 'react'
import {
  isAtlasPoint,
  planPartsWithin,
  planSteps,
  pointsUsed,
  stepsLeft,
  type AtlasNode,
  type AtlasPlan,
  type AtlasShownStep,
  type AtlasTree
} from '../../../../../shared/poe2/atlas'
import { usePoe2Preferences } from '../../preferences/preferences-store'
import { withLater } from '../AtlasNextStep'
import { useTreeProgress } from '../atlas-progress'
import { pointNumbers, pointsLeft } from '../route-points'
import { useAtlasWords } from '../use-atlas-words'
import { mainScene, type MainScene } from './main-scene'
import { partsOf, partWith, type TreePart } from './tree-parts'

export type PartNow = TreePart & {
  /** Points still to place in it, without those the game gives. */
  readonly left: number
  readonly total: number
  readonly isHere: boolean
}

export type MainAtlas = {
  readonly tree: AtlasTree
  readonly placed: readonly number[]
  readonly options: Readonly<Record<string, string>>
  readonly passed: readonly number[]
  readonly hasPlan: boolean
  /** The route with the next point after others, for one the game does not give yet. */
  readonly later: AtlasPlan | null
  readonly canUndo: boolean
  readonly steps: readonly AtlasShownStep[]
  /** What the route still asks for, in its order. */
  readonly left: readonly number[]
  readonly next: AtlasNode | undefined
  readonly numbers: ReadonlyMap<number, number>
  /** Points of the route, and how many of them are placed. */
  readonly total: number
  readonly done: number
  readonly parts: readonly PartNow[]
  readonly scene: MainScene
}

/** Everything both designs show of the main tree. */
export function useMainAtlas(tree: AtlasTree): MainAtlas {
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const { pointTitle } = useAtlasWords()
  const { placed: marked, plan, options, passed, past } = useTreeProgress(tree.id)
  return useMemo(() => {
    const placed = marked.filter((id) => isAtlasPoint(tree, id))
    const steps = planPartsWithin(plan, spoilers)
      .flatMap((part) => part.steps)
      .filter(({ point }) => isAtlasPoint(tree, point))
    const ids = steps.map(({ point }) => point)
    const numbers = pointNumbers(tree, ids)
    const left = stepsLeft(tree, planSteps(plan), { placed, options })
    const next = tree.nodes[String(left[0])]
    const has = new Set(placed)
    const parts = partsOf(tree)
    const here = partWith(parts, next?.id) ?? parts.at(-1)
    return {
      tree,
      placed,
      options,
      passed,
      hasPlan: plan !== null,
      later: next ? withLater(tree, { plan, placed }, next.id) : null,
      canUndo: past.length > 0,
      steps,
      left,
      next,
      numbers,
      total: numbers.size,
      done: numbers.size - pointsLeft(tree, ids, placed),
      parts: parts.map((part) => ({
        ...part,
        left: pointsUsed(
          tree,
          part.ids.filter((id) => !has.has(id))
        ),
        total: pointsUsed(tree, part.ids),
        isHere: part === here
      })),
      scene: mainScene({
        tree,
        placed,
        options,
        left,
        numbers,
        titleOf: (id) => pointTitle(tree.nodes[String(id)]!, numbers.get(id))
      })
    }
  }, [tree, marked, plan, options, passed, past, spoilers, pointTitle])
}
