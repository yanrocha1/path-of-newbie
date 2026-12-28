import { useState } from 'react'
import type { WeaponSet } from '../../../../shared/poe2/live/said-rooms'
import type { PlayingPart } from './playing-part'
import type { PlayingTreeData } from './playing-scene'
import { pointName } from './point-name'

export type PointAhead = {
  /** Brings the tree to the next point, from wherever the person left it. */
  readonly look: () => void
  /** Goes up each time the person asks for it. */
  readonly asked: number
  /** What to give back for a set of weapons to go on, in order, while the person looks at it. */
  readonly back: { readonly set: WeaponSet; readonly ids: readonly number[] } | null
  readonly lookBack: (set: WeaponSet) => void
  /** The set whose number of the game is being asked. */
  readonly asking: WeaponSet | null
  readonly ask: (set: WeaponSet | null) => void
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
  const [backOf, setBackOf] = useState<WeaponSet | null>(null)
  const [asking, ask] = useState<WeaponSet | null>(null)
  const back = backOf && path?.setsNow?.[backOf - 1]?.back
  const id = path?.ahead[0]
  const node = id === undefined ? undefined : data?.shown.nodes[String(id)]
  return {
    look: () => {
      setBackOf(null)
      setAsked((times) => times + 1)
    },
    back: back ? { set: backOf, ids: back } : null,
    lookBack: (set) => {
      setBackOf(set)
      setAsked((times) => times + 1)
    },
    asked,
    asking,
    ask,
    id,
    shown:
      node && path
        ? { name: pointName(texts, node, path.attributes), stats: node.stats }
        : id === undefined
          ? null
          : view.next
  }
}
