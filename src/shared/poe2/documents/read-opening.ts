import { subjectNamed } from './document-names'
import { DOCUMENT_LIMITS as MOST, type PageDocument } from './document-types'
import { cutTo, readUnsure } from './document-words'
import { ITEM, readField, type Growing, type LineReader } from './line-reader'

export type Opening = Growing<Omit<PageDocument, 'pieces' | 'tabs' | 'sources'>, 'notes'>

export const noOpening = (): Opening => ({
  title: [],
  about: [],
  subject: 'other',
  className: '',
  gameVersion: null,
  numbers: [],
  picture: null,
  notes: [],
  unsure: false
})

/** "6 atos | +30 de Spirit": an amount and what it is of. */
function readNumbers(value: string): Opening['numbers'] {
  return value
    .split(value.includes('|') ? '|' : /[;,]\s/)
    .flatMap((one) => {
      const [, amount, label] =
        /^([+~<>-]?\d[\d.,]{0,7}\s?[%xk+]?)\s+(\S.*)$/i.exec(one.trim()) ?? []
      return amount && label ? [{ value: amount.trim(), label: cutTo(label, 28) }] : []
    })
    .slice(0, MOST.numbers)
}

/** `isOpen`: the opening was announced, so a line without a name is its promise. */
export function readOpeningLine(
  reader: LineReader,
  opening: Opening,
  text: string,
  isOpen: boolean
): void {
  const said = readField(text.replace(ITEM, '$1'))
  if (!said) {
    if (isOpen && opening.about.length === 0) {
      opening.about = reader.words(text, 400)
    } else {
      reader.tell('outside', text)
    }
    return
  }
  const { text: value, unsure } = readUnsure(said.value)
  if (value === '') {
    return
  }
  switch (said.field) {
    case 'title':
      opening.title = reader.words(value, MOST.title)
      opening.unsure ||= unsure
      break
    case 'about':
      opening.about = reader.words(value, 400)
      break
    case 'subject':
      opening.subject = subjectNamed(cutTo(value, 60))
      break
    case 'className':
      opening.className = cutTo(value.replace(/[^\p{L}\p{M} '-]/gu, '').trim(), 40)
      break
    case 'version':
      opening.gameVersion = /\d[\w.]{0,15}/.exec(value)?.[0].replace(/\.$/, '') ?? null
      break
    case 'picture':
      opening.picture = reader.picture(said, opening.picture, opening.notes)
      break
    case 'numbers':
      opening.numbers = readNumbers(value)
      break
    default:
      break
  }
}
