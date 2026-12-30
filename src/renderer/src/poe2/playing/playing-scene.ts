import { useMemo } from 'react'
import type { GameWords } from '../../../../shared/poe2/game-language'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import type { Placed, SetId } from '../../../../shared/poe2/live/weapon-sets'
import type { PlayingTree } from '../../../../shared/poe2/windows/playing'
import type { PlayingJewels } from '../../../../shared/poe2/windows/playing-jewels'
import type { TreeArt } from '../art/game-art/tree-art'
import { chosenIn, drawnScene } from '../tree/build-scene'
import type { TreeScene } from '../tree/tree-scene'
import { trialsOfPath } from '../tree/trials'
import { useSame } from './use-same'

export const NUMBERED = 5

/** The points of the game for one version, and what it takes to show them. */
export type PlayingTreeData = {
  /** With the names and lines the person reads. */
  readonly shown: Poe2CompactTree
  /** The game's own English texts, which the hint starts from. */
  readonly english: Poe2CompactTree
  readonly art: TreeArt | null
  readonly words: GameWords
}

function placedOf(sets: PlayingTree['sets']): Placed | undefined {
  const two = new Set(sets?.two)
  return (
    sets &&
    new Map<number, SetId | 'both'>([
      ...sets.two.map((id) => [id, 2] as const),
      ...sets.one.map((id) => [id, two.has(id) ? 'both' : 1] as const)
    ])
  )
}

/** The person's points and those ahead, drawn on the tree of the game. */
export function useSceneOf(
  { shown: tree, art }: PlayingTreeData,
  view: PlayingTree,
  who: string,
  jewels?: PlayingJewels
): TreeScene {
  // Every item copied brings both anew, and drawing the whole tree again takes long.
  const path = useSame({
    taken: view.taken,
    ahead: view.ahead,
    inner: view.inner ?? [],
    noted: view.tips?.map(({ point }) => point) ?? [],
    attributes: view.attributes,
    leaving: view.leaving ?? [],
    trials: view.trials,
    won: view.won,
    sets: view.sets
  })
  const own = useSame(jewels?.mine.map(({ socket, drawn }) => [socket, drawn] as const) ?? [])
  return useMemo(() => {
    const nodes = Object.values(tree.nodes)
    const taken = new Set(path.taken)
    const wanted = new Set([...path.ahead, ...path.inner])
    const used = new Set([...path.taken, ...wanted])
    const beside = (ids: ReadonlySet<number>, { edges }: { edges: readonly number[] }): number =>
      edges.filter((id) => ids.has(id)).length
    // A start costs nothing, and without it the first line would hang from nowhere.
    const [start] = nodes
      .filter(({ kind }) => kind === 'class-start')
      .toSorted((a, b) => beside(used, b) - beside(used, a))
    const inner = nodes.filter(
      (node) => node.kind === 'ascendancy-start' && beside(taken, node) > 0
    )
    const noted = new Set(path.noted)
    const soon = new Set(path.ahead.slice(0, NUMBERED))
    return drawnScene({
      tree,
      art,
      character: { className: who, ascendancy: who },
      marked: new Set([
        ...path.taken,
        ...[...(start ? [start] : []), ...inner].map(({ id }) => id)
      ]),
      wanted,
      chosen: chosenIn([{ attributeOverrides: path.attributes }]),
      leaving: new Set(path.leaving),
      trials: trialsOfPath(path),
      sets: placedOf(path.sets),
      numbered: soon,
      own: new Map(own),
      isNext: ({ id }) => soon.has(id),
      isNoted: (id) => noted.has(id)
    })
  }, [tree, art, path, who, own])
}
