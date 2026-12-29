import type { TreePoint, TreeScene } from './tree-scene'

const plain = (words: string): string => words.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** The points whose name or effect has all the words written, the big ones and those by name first. */
export function findPoints({ points }: TreeScene, asked: string): readonly TreePoint[] {
  const words = plain(asked).split(/\s+/).filter(Boolean)
  if (words.length === 0) {
    return []
  }
  const has = (text: string): boolean => words.every((word) => text.includes(word))
  return points
    .flatMap((point) => {
      const { name, kind, stats } = point.node
      if (!name || kind === 'class-start' || kind === 'ascendancy-start') {
        return []
      }
      const isByName = has(plain(name))
      return isByName || has(plain([name, ...stats].join(' ')))
        ? [{ point, rank: (isByName ? 0 : 2) + (kind === 'small' ? 1 : 0) }]
        : []
    })
    .sort((a, b) => a.rank - b.rank || a.point.node.name.localeCompare(b.point.node.name))
    .map(({ point }) => point)
}
