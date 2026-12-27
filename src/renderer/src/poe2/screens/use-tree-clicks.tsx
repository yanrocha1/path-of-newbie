import { canClick, clickPoint, undoClick, useLastClicked } from '../playing/click-point'
import type { Path } from '../playing/path-of-build'
import { ClickedNews, isPressedTwice, type PointClicks } from '../tree/PointClicks'
import type { TreePoint } from '../tree/tree-scene'
import { useText } from '../i18n/use-text'

export type TreeClicks = { readonly clicks: PointClicks; readonly news: React.ReactNode }

/** The clicks of the Playing tab on a tree of the Build. Undefined where they would mark nothing. */
export function useTreeClicks(
  path: Path | null,
  /** The points of the stage drawn, when it does not say which of them the person has: one is then
   *  taken with all that lead to it. */
  stage: readonly number[] | null = null
): TreeClicks | undefined {
  const texts = useText()
  const clicked = useLastClicked(path)
  if (!path || !canClick(path)) {
    return undefined
  }
  return {
    clicks: {
      on: ({ node, marked, planned }: TreePoint) =>
        node.kind.endsWith('start')
          ? null
          : marked && !stage
            ? 'drop'
            : marked || planned
              ? 'take'
              : null,
      press: ({ node }, click, hand) => {
        if (!isPressedTwice(hand)) {
          clickPoint(path, node.id, click === 'take', stage)
        }
      }
    },
    news: <ClickedNews clicked={clicked} onUndo={() => undoClick(path)} texts={texts} />
  }
}
