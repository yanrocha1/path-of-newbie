import type { GameWords } from '../../../../shared/poe2/game-language'
import type { Poe2TreeNode } from '../../../../shared/poe2/tree'
import type { PlayingNext, PlayingNextSet } from '../../../../shared/poe2/windows/playing-sets'
import type { Poe2Texts } from '../i18n/texts'
import type { Path } from './path-of-build'
import { pointName } from './point-name'

const NONE = { str: [], dex: [], int: [] }

/** In which set of weapons the next point goes, and what goes in the other with the same point. */
function nextSet(
  { sets, data, spec }: Pick<Path, 'sets' | 'data' | 'spec'>,
  texts: Poe2Texts,
  /** Its name in the game's language. */
  nameOf: (id: number, name: string) => string
): { sets?: PlayingNextSet } {
  const step = sets?.steps[0]
  const [now, also] = step?.put ?? []
  if (!sets) {
    return {}
  }
  const node = also && data?.nodes[String(also.id)]
  const name = node ? nameOf(node.id, pointName(texts, node, spec?.attributeOverrides ?? NONE)) : ''
  return {
    sets: {
      set: now?.set ?? 0,
      ...(also && also.set !== 0 && { also: { name, set: also.set } }),
      ...(step?.points === 0 && { isPaid: true })
    }
  }
}

/** The next point as the panel shows it, in the game's language. */
export const nextShown = (
  path: Path | null,
  node: Poe2TreeNode,
  texts: Poe2Texts,
  words: GameWords
): PlayingNext => ({
  name: words.point(node.id, pointName(texts, node, path?.spec?.attributeOverrides ?? NONE)),
  stats: node.stats.map(words.line),
  ...(path && nextSet(path, texts, words.point))
})

/** The one line that says it, wherever the next point is shown. */
export function setWords({ t }: Pick<Poe2Texts, 't'>, next: PlayingNextSet): string {
  const { set, also, isPaid } = next
  return set === 0
    ? t('setEvery')
    : also
      ? t('setPair', { n: set, other: also.set, name: also.name })
      : [t(set === 1 ? 'setOne' : 'setTwo'), isPaid ? t('setPaid') : null].filter(Boolean).join(' ')
}
