import { createHash } from 'node:crypto'
import { DOCUMENT_LIMITS, isKeptPicture, readPicture } from '../../../shared/poe2/documents'
import { readField } from '../../../shared/poe2/documents/line-reader'

/** The pictures the person handed over, as `data:` addresses by the name they have in the text. */
export type KeptPictures = Readonly<Record<string, string>>

/** `written`: "2", "attached-1a2b3c4d". Already drawn again, small; null when there is none. */
export type AttachedPicture = (chat: string, written: string) => Promise<string | null>

/** All of a page's together: it is one file, and goes into every copy of it. */
export const MOST_PICTURES_LETTERS = 6_000_000
const DATA = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/

/** What a file of the disk has of them; anything else in its place is left out. */
export function picturesIn(raw: unknown): KeptPictures | undefined {
  const found = Object.entries(Object(raw)).filter(
    (one): one is [string, string] =>
      isKeptPicture(one[0]) && typeof one[1] === 'string' && DATA.test(one[1])
  )
  return found.length > 0 ? Object.fromEntries(found) : undefined
}

/** A name no picture has: the caption stays on the page without it. */
const NO_PICTURE = 'img-000000000000'

function attachedIn(line: string): string | null {
  const said = readField(line.trim())
  const picture = said?.field === 'picture' ? readPicture(said.value) : null
  return picture?.from === 'attached' && picture.name !== NO_PICTURE ? picture.name : null
}

/** Brings each picture of the person the text asks for into the page, so that it does not depend on
 *  the conversation: in the text its number gives place to a name that is always of that picture. */
export async function keepPictures(
  text: string,
  before: KeptPictures,
  bring: (written: string) => Promise<string | null>
): Promise<{
  readonly text: string
  readonly pictures: KeptPictures
  readonly missing: readonly string[]
}> {
  const pictures: Record<string, string> = { ...before }
  const missing: string[] = []
  const names = new Map<string, string | null>()
  let size = Object.values(before).reduce((sum, { length }) => sum + length, 0)

  async function nameOf(written: string): Promise<string | null> {
    if (isKeptPicture(written)) {
      return Object.hasOwn(before, written) ? written : null
    }
    const data = names.size < DOCUMENT_LIMITS.pictures ? await bring(written) : null
    if (!data || !DATA.test(data)) {
      return null
    }
    const name = `img-${createHash('sha256').update(data).digest('hex').slice(0, 12)}`
    if (!Object.hasOwn(pictures, name)) {
      if (size + data.length > MOST_PICTURES_LETTERS) {
        return null
      }
      size += data.length
      pictures[name] = data
    }
    return name
  }

  const lines: string[] = []
  for (const line of text.split('\n')) {
    const written = attachedIn(line)
    if (written === null) {
      lines.push(line)
      continue
    }
    if (!names.has(written)) {
      names.set(written, await nameOf(written))
    }
    const name = names.get(written)
    if (!name) {
      missing.push(written)
    }
    const { label, value } = readField(line.trim())!
    const end = /(?<!\|)\|(?!\|)/.exec(value)?.index ?? value.length
    if (!name && end === value.length) {
      continue
    }
    const hides = value.slice(0, end).includes('||') ? '||' : ''
    const indent = /^\s*/.exec(line)![0]
    lines.push(
      `${indent}${label}: ${hides}anexo ${name ?? NO_PICTURE}${hides} ${value.slice(end)}`.trimEnd()
    )
  }
  return { text: lines.join('\n'), pictures, missing }
}

/** Only those some of the texts still has: one that left the page leaves the file. */
export function picturesOf(
  pictures: KeptPictures,
  texts: readonly (string | null)[]
): KeptPictures {
  return Object.fromEntries(
    Object.entries(pictures).filter(([name]) => texts.some((text) => text?.includes(name)))
  )
}
