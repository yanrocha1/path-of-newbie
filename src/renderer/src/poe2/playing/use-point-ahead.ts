import { useState } from 'react'
import type { PlayingPart } from './playing-part'
import type { PlayingTreeData } from './playing-scene'
import { pointName } from './point-name'

export type PointAhead = {
  /** Brings the tree to the next point, from wherever the person left it. */
  readonly look: () => void
  /** Goes up each time the person asks for it. */
  readonly asked: number
  /** Undefined with nothing left to take. */
  readonly id: number | undefined
  readonly shown: { readonly name: string; readonly stats: readonly string[] } | null
}

/** The next point, which the title and the tree both speak of. */
export function usePointAhead(
  { view, texts }: PlayingPart,
  data: PlayingTreeData | null | undefined
): PointAhead {
  const path = view.tree
  const [asked, setAsked] = useState(0)
  const id = path?.ahead[0]
  const node = id === undefined ? undefined : data?.shown.nodes[String(id)]
  return {
    look: () => setAsked((times) => times + 1),
    asked,
    id,
    shown:
      node && path
        ? { name: pointName(texts, node, path.attributes), stats: node.stats }
        : id === undefined
          ? null
          : view.next
  }
}
