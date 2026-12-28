import type { Poe2Build } from '../../../shared/poe2/build'
import { ABYSSAL_LICH, hasAbyssalLich, LICH, type Poe2CompactTree } from '../../../shared/poe2/tree'
import { same } from './swap-plan-parts'
import { one } from './swap-xml'
import { attributeOf, childrenOf, xmlPlaces } from './xml-places'

/** As Path of Building writes each of them in the file. */
const WRITTEN = [
  { name: LICH, internal: 'Witch3', id: '3' },
  { name: ABYSSAL_LICH, internal: 'Witch3b', id: '4' }
]

/** Whether the file says for sure which of the two that share their places it is: the engine goes by
 *  the tree, and the app by the build's name. */
export function knowsWhichLich(xml: string, build: Poe2Build, tree: Poe2CompactTree): boolean {
  const own = WRITTEN.find(({ name }) => same(name, build.character.ascendancy))
  if (!own || (own.name === ABYSSAL_LICH && !hasAbyssalLich(tree))) {
    return false
  }
  const spec = childrenOf(one(xmlPlaces(xml), 'Tree'), 'Spec')[build.sets.activeTreeIndex - 1]
  const internal = spec && attributeOf(xml, spec, 'ascendancyInternalId')
  const id = spec && attributeOf(xml, spec, 'ascendClassId')
  return internal ? internal === own.internal : !id || id === own.id
}
