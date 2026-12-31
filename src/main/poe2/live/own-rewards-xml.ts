import { UNCHANGED_PLAN } from '../../../shared/poe2/engine'
import { REWARD_NODES } from '../../../shared/poe2/leveling/campaign-table'
import type { TakenReward } from '../../../shared/poe2/leveling/person-rewards'
import { steppedXml } from '../swap/step-xml'
import { numbersIn, one } from '../swap/swap-xml'
import {
  appendChild,
  applyEdits,
  attributeOf,
  childrenOf,
  endOf,
  xmlPlaces
} from '../swap/xml-places'
import { specsOf } from './own-build-xml'

/** The text with the bonuses of the campaign this person took in its active tree, and no other: one the
 *  file marks and nobody knows of is not theirs, and none is there twice. */
export function rewardedXml(saved: string, has: readonly TakenReward[]): string {
  const activeIn = (xml: string) => {
    const { tree, specs } = specsOf(xml)
    const spec = specs[Number(attributeOf(xml, tree, 'activeSpec') ?? 1) - 1]
    if (!spec) {
      throw new Error('no such tree')
    }
    return spec
  }
  const now = new Set(numbersIn(attributeOf(saved, activeIn(saved), 'nodes')))
  const mine = new Set(has.map(({ node }) => node))
  const xml = steppedXml(
    saved,
    {
      ...UNCHANGED_PLAN,
      add: [...mine].filter((node) => !now.has(node)),
      remove: [...REWARD_NODES].filter((node) => now.has(node) && !mine.has(node))
    },
    { items: [], weaponSet: 1 },
    [],
    null
  )
  const root = xmlPlaces(xml)
  const at = Number(attributeOf(xml, one(root, 'Tree')!, 'activeSpec') ?? 1) - 1
  const spec = childrenOf(one(root, 'Tree'), 'Spec')[at]!
  const overrides = one(spec, 'Overrides')
  const old = childrenOf(overrides, 'VariantOverride').filter((place) =>
    REWARD_NODES.has(Number(attributeOf(xml, place, 'nodeId')))
  )
  const chosen = has
    .filter(({ effectId }) => effectId !== null)
    .map(({ node, effectId }) => `<VariantOverride nodeId="${node}" effectId="${effectId}"/>`)
    .join('')
  return applyEdits(xml, [
    ...old.map((place) => ({ from: place.start, to: endOf(place), text: '' })),
    ...(chosen === ''
      ? []
      : [
          overrides
            ? appendChild(xml, overrides, chosen)
            : appendChild(xml, spec, `<Overrides>${chosen}</Overrides>`)
        ])
  ])
}
