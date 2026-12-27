import type { Poe2BuildItem } from '../../../../shared/poe2/build'
import type { GameWords } from '../../../../shared/poe2/game-language'
import type { Poe2CompactTree, Poe2TreeNode } from '../../../../shared/poe2/tree'
import type { TipSubject } from '../game-tip/tip-view'
import type { TreePoint } from './tree-scene'
import { trialAbout } from './trials'

/** The data names each start by an old class of its own; these are the ones the game has there. */
const STARTS: Readonly<Record<string, string>> = {
  SIX: 'Monk',
  MARAUDER: 'Warrior',
  RANGER: 'Ranger · Huntress',
  DUELIST: 'Mercenary',
  WITCH: 'Witch · Sorceress',
  TEMPLAR: 'Druid'
}

export const startName = ({ kind, name }: Poe2TreeNode): string | undefined =>
  kind === 'class-start' ? STARTS[name] : undefined

/** What the person reads as the name of a point. */
export function pointName(node: Poe2TreeNode, words: GameWords): string {
  return (
    startName(node) ??
    (node.kind === 'ascendancy-start'
      ? words.name('words', node.name)
      : words.point(node.id, node.name))
  )
}

/** The same tree with the names and lines the person reads. Only for the screen: the engine and the
 *  AI go by the English ones. */
export function inGameWords(tree: Poe2CompactTree, words: GameWords): Poe2CompactTree {
  if (words.language === 'en') {
    return tree
  }
  const nodes = Object.fromEntries(
    Object.entries(tree.nodes).map(([id, node]) => [
      id,
      { ...node, name: pointName(node, words), stats: node.stats.map(words.line) }
    ])
  )
  return { ...tree, nodes }
}

export function pointSubject(
  tree: Poe2CompactTree,
  jewels: Readonly<Record<string, Poe2BuildItem>>,
  { node: { id }, marked, attribute, trial }: TreePoint,
  author: readonly string[] = []
): TipSubject | null {
  const node = tree.nodes[String(id)]
  return node
    ? {
        kind: 'point',
        node,
        marked,
        attribute: attribute ?? null,
        jewel: jewels[String(id)] ?? null,
        author,
        ...trialAbout({ trial }, tree)
      }
    : null
}
