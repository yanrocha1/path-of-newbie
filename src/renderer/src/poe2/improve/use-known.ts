import { placeOf } from '../../../../shared/poe2/live/worn-place'
import { TREE_NOW } from '../../../../shared/poe2/live/way-ahead'
import { useGearView } from '../build/gear-view'
import { useGoalItems } from '../build/goal-items'
import { useOwnItems } from '../build/own-items'
import type { ShownItem } from '../build/shown-item'
import { useGameWords } from '../game-tip/use-game-words'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { pointName } from '../tree/tree-words'
import { shownNumbers } from '../build/calculated'
import { useOwnMeasuring } from '../live/own-numbers-store'
import { useTreeData } from '../tree/use-tree-data'
import { useText } from '../i18n/use-text'
import type { Known } from './found-words'

/** What the steps are said with, and the piece worn in each place. */
export function useKnown(
  of: 'person' | 'build',
  withoutPieces: boolean
): Known & {
  pieceIn: (slot: string) => ShownItem | null
  own: ReturnType<typeof shownNumbers>
  of: 'person' | 'build'
  withoutPieces: boolean
  /** Over the numbers of before. */
  now: string
} {
  const texts = useText()
  const words = useGameWords()
  const language = usePoe2Preferences((state) => state.language)
  const { weaponSet } = useGearView()
  const ownIn = useOwnItems(weaponSet)
  const goalIn = useGoalItems({ weaponSet })
  const tree = useTreeData(TREE_NOW)
  const { numbers } = useOwnMeasuring(of === 'person')
  const pieceIn = (slot: string): ShownItem | null => {
    const place = placeOf(slot)
    return place ? (of === 'person' ? ownIn : goalIn)(place) : null
  }
  return {
    texts,
    words,
    pieceIn,
    of,
    withoutPieces,
    now: texts.t(of === 'person' && !withoutPieces ? 'improveLookNow' : 'foundInBuild'),
    own: of === 'person' && numbers?.status === 'calculated' ? shownNumbers(numbers.stats) : {},
    kindIn: (slot) => pieceIn(slot)?.kind ?? null,
    pointName: (id) => {
      const node = tree?.nodes[String(id)]
      // A small attribute point has no name of its own.
      return node && node.name !== 'Attribute' ? pointName(node, words) : null
    },
    list: (names) => new Intl.ListFormat(language).format(names)
  }
}
