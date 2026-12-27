import { parseSafeXml } from '../build/safe-xml'

/** An element with where it is in the text, so an edit leaves everything else as it was written. */
export type XmlPlace = {
  readonly tag: string
  readonly start: number
  /** Right after its first `>`. */
  readonly openEnd: number
  readonly selfClosed: boolean
  /** Where `</tag>` starts; the same as `openEnd` when it closes itself. */
  closeStart: number
  readonly children: XmlPlace[]
}

export type XmlEdit = { readonly from: number; readonly to: number; readonly text: string }

const PIECE =
  /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<(\/?)([\w:.-]+)((?:"[^"]*"|'[^']*'|[^"'>])*?)(\/?)>/g

/** The checked document's root. Throws on whatever the safe reader refuses. */
export function xmlPlaces(xml: string): XmlPlace {
  parseSafeXml(xml)
  const top: XmlPlace = {
    tag: '',
    start: 0,
    openEnd: 0,
    selfClosed: false,
    closeStart: 0,
    children: []
  }
  const open = [top]
  for (const match of xml.matchAll(PIECE)) {
    const [whole, closing, tag, , selfClosing] = match
    if (tag === undefined) {
      continue
    }
    if (closing) {
      const closed = open.pop()
      if (closed) {
        closed.closeStart = match.index
      }
      continue
    }
    const openEnd = match.index + whole.length
    const place: XmlPlace = {
      tag,
      start: match.index,
      openEnd,
      selfClosed: selfClosing === '/',
      closeStart: openEnd,
      children: []
    }
    open.at(-1)?.children.push(place)
    if (!place.selfClosed) {
      open.push(place)
    }
  }
  const [root] = top.children
  if (!root) {
    throw new Error('the build has no root')
  }
  return root
}

export function childrenOf(place: XmlPlace | undefined, tag: string): readonly XmlPlace[] {
  return place?.children.filter((child) => child.tag === tag) ?? []
}

const ENTITIES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;'
}

export function escapeXml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ENTITIES[char] ?? '')
}

const ATTRIBUTE = /\s([\w:.-]+)\s*=\s*("[^"]*"|'[^']*')/g

/** Where the value sits, quotes included. Whole attributes are read, so a value never passes for one. */
function valuePlace(xml: string, place: XmlPlace, name: string): XmlEdit | null {
  for (const match of xml.slice(place.start, place.openEnd).matchAll(ATTRIBUTE)) {
    const [whole, found, value = ''] = match
    if (found === name) {
      const to = place.start + match.index + whole.length
      return { from: to - value.length, to, text: value.slice(1, -1) }
    }
  }
  return null
}

/** As written; only for ids and lists of numbers, which have nothing to decode. */
export function attributeOf(xml: string, place: XmlPlace, name: string): string | null {
  return valuePlace(xml, place, name)?.text ?? null
}

export function setAttribute(xml: string, place: XmlPlace, name: string, value: string): XmlEdit {
  const found = valuePlace(xml, place, name)
  if (found) {
    return { ...found, text: `"${escapeXml(value)}"` }
  }
  const from = place.start + 1 + place.tag.length
  return { from, to: from, text: ` ${name}="${escapeXml(value)}"` }
}

/** Puts a new element last inside `parent`. */
export function appendChild(xml: string, parent: XmlPlace, element: string): XmlEdit {
  if (!parent.selfClosed) {
    return { from: parent.closeStart, to: parent.closeStart, text: element }
  }
  const slash = xml.lastIndexOf('/', parent.openEnd)
  return { from: slash, to: parent.openEnd, text: `>${element}</${parent.tag}>` }
}

export function endOf(place: XmlPlace): number {
  return place.selfClosed ? place.openEnd : place.closeStart + place.tag.length + '</>'.length
}

/** Edits never overlap; each one's places are those of the text before any of them. */
export function applyEdits(xml: string, edits: readonly XmlEdit[]): string {
  return edits
    .toSorted((a, b) => b.from - a.from || b.to - a.to)
    .reduce((text, { from, to, text: put }) => text.slice(0, from) + put + text.slice(to), xml)
}
