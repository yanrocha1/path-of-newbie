import { Poe2BuildError } from '../../../shared/poe2/build'
import { MAX_POB_XML_BYTES, MAX_POB_XML_DEPTH, MAX_POB_XML_NODES } from './build-limits'

export type XmlElement = {
  readonly tag: string
  readonly attrs: Readonly<Record<string, string>>
  readonly children: readonly XmlNode[]
}

export type XmlNode = XmlElement | { readonly text: string }

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'"
}

const FORBIDDEN_DECLARATION_RE = /<!(?:DOCTYPE|ENTITY|ELEMENT|ATTLIST|NOTATION)\b/i

function isValidXmlCharCode(code: number): boolean {
  if (code === 0x9 || code === 0xa || code === 0xd) {
    return true
  }
  if (code >= 0x20 && code <= 0xd7ff) {
    return true
  }
  if (code >= 0xe000 && code <= 0xfffd) {
    return true
  }
  return code >= 0x10000 && code <= 0x10ffff
}

function decodeXmlEntities(raw: string): string {
  if (!raw.includes('&')) {
    return raw
  }
  return raw.replace(
    /&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z][A-Za-z0-9._:-]*);/g,
    (_match, ref: string) => {
      if (ref.startsWith('#')) {
        const code = ref.startsWith('#x')
          ? Number.parseInt(ref.slice(2), 16)
          : Number.parseInt(ref.slice(1), 10)
        if (!Number.isInteger(code) || !isValidXmlCharCode(code)) {
          throw new Poe2BuildError('invalid-code', 'invalid numeric XML entity')
        }
        return String.fromCodePoint(code)
      }
      const known = Object.hasOwn(NAMED_ENTITIES, ref) ? NAMED_ENTITIES[ref] : undefined
      if (known === undefined) {
        throw new Poe2BuildError('invalid-code', `disallowed XML entity &${ref};`)
      }
      return known
    }
  )
}

function isNameStart(ch: string): boolean {
  return /[A-Za-z_:]/.test(ch)
}

function isNameChar(ch: string): boolean {
  return /[A-Za-z0-9_.:-]/.test(ch)
}

function isWhitespace(ch: string): boolean {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r'
}

/**
 * Minimal, strict XML parser for untrusted Path of Building documents.
 * Rejects DTDs, external/custom entities, excessive depth, and oversized payloads.
 */
export function parseSafeXml(rawXml: string): XmlElement {
  if (Buffer.byteLength(rawXml, 'utf8') > MAX_POB_XML_BYTES) {
    throw new Poe2BuildError('too-large', 'XML exceeds size limit')
  }
  const source = rawXml.startsWith('\uFEFF') ? rawXml.slice(1) : rawXml
  if (source.includes('\0')) {
    throw new Poe2BuildError('invalid-code', 'XML contains NUL byte')
  }
  if (FORBIDDEN_DECLARATION_RE.test(source)) {
    throw new Poe2BuildError('invalid-code', 'DTD and entity declarations are forbidden')
  }

  let pos = 0
  const len = source.length
  let nodeCount = 0

  const skipWs = (): void => {
    while (pos < len && isWhitespace(source[pos]!)) {
      pos += 1
    }
  }

  const readName = (): string => {
    const start = pos
    if (pos >= len || !isNameStart(source[pos]!)) {
      throw new Poe2BuildError('invalid-code', 'invalid XML name')
    }
    pos += 1
    while (pos < len && isNameChar(source[pos]!)) {
      pos += 1
    }
    return source.slice(start, pos)
  }

  const readAttributes = (): Record<string, string> => {
    const attrs: Record<string, string> = Object.create(null)
    while (pos < len) {
      skipWs()
      const ch = source[pos]
      if (!ch || ch === '>' || ch === '/') {
        break
      }
      const name = readName()
      skipWs()
      if (source[pos] !== '=') {
        throw new Poe2BuildError('invalid-code', 'expected = after XML attribute name')
      }
      pos += 1
      skipWs()
      const quote = source[pos]
      if (quote !== '"' && quote !== "'") {
        throw new Poe2BuildError('invalid-code', 'expected quoted XML attribute value')
      }
      pos += 1
      const valStart = pos
      const valEnd = source.indexOf(quote, valStart)
      if (valEnd === -1) {
        throw new Poe2BuildError('invalid-code', 'unterminated XML attribute value')
      }
      const rawValue = source.slice(valStart, valEnd)
      pos = valEnd + 1
      attrs[name] = decodeXmlEntities(rawValue)
    }
    return attrs
  }

  const skipComment = (): void => {
    const end = source.indexOf('-->', pos + 4)
    if (end === -1) {
      throw new Poe2BuildError('invalid-code', 'unterminated XML comment')
    }
    pos = end + 3
  }

  const skipProcessingInstruction = (): void => {
    const end = source.indexOf('?>', pos + 2)
    if (end === -1) {
      throw new Poe2BuildError('invalid-code', 'unterminated XML processing instruction')
    }
    pos = end + 2
  }

  const readCdata = (): string => {
    const end = source.indexOf(']]>', pos + 9)
    if (end === -1) {
      throw new Poe2BuildError('invalid-code', 'unterminated CDATA section')
    }
    const text = source.slice(pos + 9, end)
    pos = end + 3
    return text
  }

  const parseElement = (depth: number): XmlElement => {
    if (depth > MAX_POB_XML_DEPTH) {
      throw new Poe2BuildError('too-large', 'XML exceeds maximum nesting depth')
    }
    nodeCount += 1
    if (nodeCount > MAX_POB_XML_NODES) {
      throw new Poe2BuildError('too-large', 'XML exceeds maximum node count')
    }
    // Consume '<'
    pos += 1
    const tag = readName()
    const attrs = readAttributes()
    if (source[pos] === '/' && source[pos + 1] === '>') {
      pos += 2
      return { tag, attrs, children: [] }
    }
    if (source[pos] !== '>') {
      throw new Poe2BuildError('invalid-code', `unclosed XML start tag <${tag}>`)
    }
    pos += 1

    const children: XmlNode[] = []
    while (pos < len) {
      const nextLt = source.indexOf('<', pos)
      if (nextLt === -1) {
        throw new Poe2BuildError('invalid-code', `unclosed XML element <${tag}>`)
      }
      if (nextLt > pos) {
        const text = decodeXmlEntities(source.slice(pos, nextLt))
        children.push({ text })
        pos = nextLt
      }
      if (source.startsWith('</', pos)) {
        pos += 2
        const closeTag = readName()
        skipWs()
        if (closeTag !== tag || source[pos] !== '>') {
          throw new Poe2BuildError('invalid-code', `mismatched XML closing tag </${closeTag}>`)
        }
        pos += 1
        return { tag, attrs, children }
      }
      if (source.startsWith('<!--', pos)) {
        skipComment()
        continue
      }
      if (source.startsWith('<![CDATA[', pos)) {
        children.push({ text: readCdata() })
        continue
      }
      if (source.startsWith('<?', pos)) {
        skipProcessingInstruction()
        continue
      }
      if (source.startsWith('<!', pos)) {
        throw new Poe2BuildError('invalid-code', 'disallowed XML declaration')
      }
      children.push(parseElement(depth + 1))
    }
    throw new Poe2BuildError('invalid-code', `unexpected end of XML inside <${tag}>`)
  }

  // Skip leading whitespace, XML declaration, and comments.
  while (pos < len) {
    skipWs()
    if (source.startsWith('<?', pos)) {
      skipProcessingInstruction()
      continue
    }
    if (source.startsWith('<!--', pos)) {
      skipComment()
      continue
    }
    break
  }

  if (
    pos >= len ||
    source[pos] !== '<' ||
    source.startsWith('</', pos) ||
    source.startsWith('<!', pos)
  ) {
    throw new Poe2BuildError('invalid-code', 'missing XML root element')
  }

  const root = parseElement(1)

  while (pos < len) {
    skipWs()
    if (source.startsWith('<!--', pos)) {
      skipComment()
      continue
    }
    if (source.startsWith('<?', pos)) {
      skipProcessingInstruction()
      continue
    }
    break
  }
  if (pos < len) {
    throw new Poe2BuildError('invalid-code', 'unexpected trailing content after XML root')
  }

  return root
}

export function isXmlElement(node: XmlNode): node is XmlElement {
  return 'tag' in node
}

export function childElements(parent: XmlElement, tag?: string): XmlElement[] {
  const result: XmlElement[] = []
  for (const child of parent.children) {
    if (isXmlElement(child) && (tag === undefined || child.tag === tag)) {
      result.push(child)
    }
  }
  return result
}

export function firstChildElement(parent: XmlElement, tag: string): XmlElement | undefined {
  for (const child of parent.children) {
    if (isXmlElement(child) && child.tag === tag) {
      return child
    }
  }
  return undefined
}

/** Concatenates only direct text nodes of an element, ignoring child tags like <ModRange>. */
export function directText(parent: XmlElement): string {
  let out = ''
  for (const child of parent.children) {
    if (!isXmlElement(child)) {
      out += child.text
    }
  }
  return out
}
