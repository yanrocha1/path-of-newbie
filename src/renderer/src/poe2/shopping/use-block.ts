import {
  blockFor,
  blockStarts,
  isDone,
  piecesOfBlock,
  USUAL_INTERVAL,
  type ShoppingList
} from '../../../../shared/poe2/shopping'
import { useBuild } from '../build/current-build'
import { useShownCharacter } from '../build/shown-character'

/** The level block to buy for, by the stages of the build and the level of the person. */
export function useBlock(list: ShoppingList | null) {
  const build = useBuild((state) => state.build)
  const level = useShownCharacter()?.level ?? null
  if (!build || level === null) {
    return null
  }
  const starts = blockStarts(build, list?.every ?? USUAL_INTERVAL)
  const block = blockFor(starts, level, list && isDone(list) ? list.block : null)
  const before = block ? (starts.findLast((at) => at < block.at) ?? 1) : 1
  return (
    block && { ...block, places: piecesOfBlock(build, block, before).map(({ place }) => place) }
  )
}
