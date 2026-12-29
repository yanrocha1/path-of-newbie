import type { GameWords } from '../../../../shared/poe2/game-language'
import { inEnglish, pointName } from './tree-words'
import type { TreePoint, TreeScene } from './tree-scene'

const plain = (words: string): string => words.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** The points whose name or effect has all the words written, in one of the languages, the big ones
 *  and those by name first. */
export function findPoints(
  { points }: Pick<TreeScene, 'points'>,
  asked: string,
  languages: readonly GameWords[] = []
): readonly TreePoint[] {
  const words = plain(asked).split(/\s+/).filter(Boolean)
  if (words.length === 0) {
    return []
  }
  const has = (text: string): boolean => words.every((word) => text.includes(word))
  return points
    .flatMap((point) => {
      const { name, kind } = point.node
      if (!name || kind === 'class-start' || kind === 'ascendancy-start') {
        return []
      }
      const english = inEnglish(point.node)
      const said = [
        point.node,
        ...languages.map((words) => ({
          name: pointName(english, words),
          stats: english.stats.map(words.line)
        }))
      ]
      const isByName = said.some((one) => has(plain(one.name)))
      return isByName || said.some((one) => has(plain([one.name, ...one.stats].join(' '))))
        ? [{ point, rank: (isByName ? 0 : 2) + (kind === 'small' ? 1 : 0) }]
        : []
    })
    .sort((a, b) => a.rank - b.rank || a.point.node.name.localeCompare(b.point.node.name))
    .map(({ point }) => point)
}
