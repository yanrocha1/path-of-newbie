import { childElements, directText, firstChildElement, parseSafeXml } from './safe-xml'

/** The text of one item of a saved build, as Path of Building wrote it; null when it has none. */
export function itemTextIn(xml: string, id: string): string | null {
  const items = firstChildElement(parseSafeXml(xml), 'Items')
  const item = items && childElements(items, 'Item').find(({ attrs }) => attrs.id === id)
  return (item && directText(item).trim()) || null
}
