import { attributeOfPoint } from '../../../../shared/poe2/build'
import type { Poe2TreeNode } from '../../../../shared/poe2/tree'
import type { PlayingTree } from '../../../../shared/poe2/windows/playing'
import type { Poe2Texts } from '../i18n/texts'

const ATTRIBUTES = { str: 'strength', dex: 'dexterity', int: 'intelligence' } as const

/** The game's own name; where the point lets one choose, what the build chose. */
export function pointName(
  { t }: Poe2Texts,
  node: Pick<Poe2TreeNode, 'id' | 'name'>,
  attributes: PlayingTree['attributes']
): string {
  const chosen = attributeOfPoint(attributes, node.id)
  return chosen ? t(ATTRIBUTES[chosen]) : node.name
}
