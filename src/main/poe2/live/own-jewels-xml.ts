import { socketOf, type JewelSlot, type WornPiece } from '../../../shared/poe2/live'
import { one } from '../swap/swap-xml'
import {
  appendChild,
  applyEdits,
  attributeOf,
  childrenOf,
  endOf,
  escapeXml,
  xmlPlaces
} from '../swap/xml-places'

/** The text with these jewels in the tree in use and no other. They go in with the points, and not later
 *  as the pieces: some of them hold points that nothing else does. */
export function jewelledXml(xml: string, jewels: readonly WornPiece<JewelSlot>[]): string {
  const root = xmlPlaces(xml)
  const tree = one(root, 'Tree')
  const spec =
    tree && childrenOf(tree, 'Spec')[Number(attributeOf(xml, tree, 'activeSpec') ?? 1) - 1]
  if (!spec) {
    throw new Error('no such tree')
  }
  const items = one(root, 'Items')
  const last = Math.max(
    0,
    ...childrenOf(items, 'Item').map((item) => Number(attributeOf(xml, item, 'id')) || 0)
  )
  const texts = jewels
    .map(({ text }, at) => `<Item id="${last + at + 1}">\n${escapeXml(text)}\n</Item>`)
    .join('\n')
  const sockets = jewels
    .map(({ slot }, at) => `<Socket nodeId="${socketOf(slot)}" itemId="${last + at + 1}"/>`)
    .join('')
  const start = items?.children[0]?.start ?? items?.closeStart
  return applyEdits(xml, [
    ...childrenOf(spec, 'Sockets').map((place) => ({
      from: place.start,
      to: endOf(place),
      text: ''
    })),
    appendChild(xml, spec, `<Sockets>${sockets}</Sockets>`),
    start === undefined
      ? appendChild(xml, root, `<Items activeItemSet="1">${texts}<ItemSet id="1"/></Items>`)
      : { from: start, to: start, text: texts }
  ])
}
