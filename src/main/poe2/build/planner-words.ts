import type { PointAttribute } from '../../../shared/poe2/build'
import { sanitizePlainText } from './pob-item-parser'

const MAX_NOTE_SHOWN = 600

/** A note as plain words: the game's colour and weight marks go, and so does anything hidden. */
export function plainNote(note: string): string {
  const words = note.replace(/<[^<>{}\n]{0,60}>\{/g, '').replace(/[{}]/g, '')
  return sanitizePlainText(words, MAX_NOTE_SHOWN)
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim()
}

export type PlannerAttribute = PointAttribute

/** As the planners write them in English, Portuguese and Spanish; in any other language the colour tells. */
const ATTRIBUTE_WORDS: readonly (readonly [RegExp, PlannerAttribute])[] = [
  [/(?<!\p{L})(?:strength|força|fuerza)(?!\p{L})/iu, 'str'],
  [/(?<!\p{L})(?:dexterity|destreza)(?!\p{L})/iu, 'dex'],
  [/(?<!\p{L})(?:intelligence|inteligência|inteligencia)(?!\p{L})/iu, 'int']
]
/** Maxroll says it with the attribute's colour. */
const ATTRIBUTE_COLOURS: Readonly<Record<string, PlannerAttribute>> = {
  '200,103,110': 'str',
  '134,189,163': 'dex',
  '162,207,251': 'int'
}

/** Words that name the attribute in any language: the colour is what tells it apart. */
export function attributeNote(attribute: PlannerAttribute, words: string): string {
  const [colour = ''] = Object.entries(ATTRIBUTE_COLOURS).find(([, one]) => one === attribute) ?? []
  return `<rgb(${colour})>{${words}}`
}

type NoteLine = { text: string; plain: string; readonly colours: Set<PlannerAttribute> }

const attributeOfTag = (tag: string): PlannerAttribute | null => {
  const rgb = /^<rgb\(([\d, ]{5,20})\)>/.exec(tag)?.[1]?.replaceAll(' ', '') ?? ''
  return Object.hasOwn(ATTRIBUTE_COLOURS, rgb) ? (ATTRIBUTE_COLOURS[rgb] ?? null) : null
}

/** The lines of a note, each with its attributes' colours and with the words that have none. */
function linesOf(note: string): readonly NoteLine[] {
  const newLine = (): NoteLine => ({ text: '', plain: '', colours: new Set() })
  const lines = [newLine()]
  const open: (PlannerAttribute | null)[] = []
  for (const [piece] of note.replaceAll('\r', '').matchAll(/<[^<>{}\n]{0,60}>\{|[^]/gu)) {
    const line = lines.at(-1)!
    if (piece.length > 2 || piece === '{') {
      open.push(attributeOfTag(piece) ?? open.at(-1) ?? null)
    } else if (piece === '}') {
      open.pop()
    } else if (piece === '\n') {
      lines.push(newLine())
    } else {
      const colour = open.at(-1) ?? null
      line.text += piece
      line.plain += colour ? ' ' : piece
      if (colour && piece.trim()) {
        line.colours.add(colour)
      }
    }
  }
  return lines
}

const saidIn = ({ plain, colours }: NoteLine): readonly PlannerAttribute[] => [
  ...colours,
  ...ATTRIBUTE_WORDS.flatMap(([word, attribute]) => (word.test(plain) ? [attribute] : []))
]

/** The whole note in one colour, as this app writes it. */
const ALL_IN_ONE = /^(<rgb\([\d, ]{5,20}\)>)\{[^{}]*\}$/
const STEP = /#\s*\d+\s*(?:\(.*\))?\s*$/
const NEXT = /^[\W_]*next\s+(?:node|point|passive)\b/i
const BULLET = /^\s*[-–•]\s/
const OPTION = /^\W*option\s*:/i

/** A guide's note says the step first, and there what comes after this point; then, apart, what this
 *  point is. Without its own part, nothing in the note is about this point's attribute. */
function aboutThisPoint(lines: readonly NoteLine[]): readonly NoteLine[] {
  const option = lines.findIndex(({ text }) => OPTION.test(text))
  if (option !== -1) {
    return lines.slice(option).filter(({ text }) => !NEXT.test(text))
  }
  const from = lines.findIndex(({ text }) => text.trim())
  const first = lines[from]
  if (!first || !STEP.test(first.text) || saidIn(first).length > 0) {
    return lines.filter(({ text }) => !NEXT.test(text))
  }
  // In another language too, what comes next is in the list right under the step.
  const rest = lines.slice(from + 1)
  const over = rest.findIndex(
    ({ text }) => !text.trim() || (!BULLET.test(text) && /:\s*$/.test(text))
  )
  const end = over === -1 ? rest.length : over
  return rest.filter(({ text }, at) => !NEXT.test(text) && !(at < end && BULLET.test(text)))
}

/** The one attribute a note asks for at its own point, and the only place that reads it. The format has
 *  no field for it. Null when it says none, or more than one. */
export function attributeIn(note: string): PlannerAttribute | null {
  const whole = attributeOfTag(ALL_IN_ONE.exec(note.trim())?.[1] ?? '')
  if (whole) {
    return whole
  }
  const [said, ...others] = new Set(aboutThisPoint(linesOf(note)).flatMap(saidIn))
  return said && others.length === 0 ? said : null
}
