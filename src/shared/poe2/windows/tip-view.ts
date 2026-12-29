import { fields, listOf, oneOf, words, wordsOrNull } from './fields'

/** `altered`: the build changed it. `unknown`: the app does not have the number. */
const FACT_LOOKS = ['altered', 'unknown'] as const
/** `str`, `dex` and `int`: what an attribute gives, with its colour. */
const TEXT_LOOKS = [
  'muted',
  'about',
  'extra',
  'warning',
  'bad',
  'author',
  'str',
  'dex',
  'int'
] as const
const TONES = ['normal', 'magic', 'rare', 'unique', 'gem', 'point'] as const
export type FactLook = (typeof FACT_LOOKS)[number]
export type TextLook = (typeof TEXT_LOOKS)[number]

export type TipLine =
  | {
      readonly kind: 'fact'
      readonly label: string
      readonly value: string
      readonly look?: FactLook
    }
  | {
      readonly kind: 'text'
      readonly text: string
      readonly look?: TextLook
      /** The numbers of the line the build changed. */
      readonly altered?: readonly string[]
    }
  | { readonly kind: 'head'; readonly text: string }
  | {
      readonly kind: 'needs'
      /** `by`: how much is missing, where it can be told. */
      readonly needs: readonly {
        readonly text: string
        readonly isShort: boolean
        readonly by?: number
      }[]
    }

/** A hint ready to be read, in the words of whoever reads it. */
export type TipView = {
  readonly tone: (typeof TONES)[number]
  readonly lang?: string
  readonly title: string
  /** The base of an item with a name of its own. */
  readonly base?: string
  /** What it is, in one line. */
  readonly type?: string
  readonly sections: readonly (readonly TipLine[])[]
}

const NAME = 120
const LINE = 640
const MOST_SECTIONS = 12
const MOST_LINES = 60

const optional = <Key extends string, Value>(
  key: Key,
  value: Value | null
): Partial<Record<Key, Value>> =>
  value === null ? {} : ({ [key]: value } as Partial<Record<Key, Value>>)

function readLine(raw: unknown): TipLine | null {
  const from = fields(raw, 'line of a hint')
  switch (from.kind) {
    case 'fact':
      return {
        kind: 'fact',
        label: words(from.label, NAME),
        value: words(from.value, NAME),
        ...optional('look', oneOf(FACT_LOOKS, from.look))
      }
    case 'text': {
      const altered = listOf(from.altered, MOST_LINES, (one) => wordsOrNull(one, NAME))
      return {
        kind: 'text',
        text: words(from.text, LINE),
        ...optional('look', oneOf(TEXT_LOOKS, from.look)),
        ...(altered.length > 0 && { altered })
      }
    }
    case 'head':
      return { kind: 'head', text: words(from.text, NAME) }
    case 'needs':
      return {
        kind: 'needs',
        needs: listOf(from.needs, 6, (one) => {
          const need = fields(one, 'need')
          const { by } = need
          return {
            text: words(need.text, NAME),
            isShort: need.isShort === true,
            ...(typeof by === 'number' && Number.isInteger(by) && by > 0 && by < 10_000 && { by })
          }
        })
      }
    default:
      return null
  }
}

/** Field by field, as everything that goes to another window. */
export function readTipView(raw: unknown): TipView | null {
  if (raw === null || raw === undefined) {
    return null
  }
  const from = fields(raw, 'hint')
  const tone = oneOf(TONES, from.tone)
  return (
    tone && {
      tone,
      ...optional('lang', wordsOrNull(from.lang, 12)),
      title: words(from.title, NAME),
      ...optional('base', wordsOrNull(from.base, NAME)),
      ...optional('type', wordsOrNull(from.type, NAME)),
      sections: listOf(from.sections, MOST_SECTIONS, (lines) => listOf(lines, MOST_LINES, readLine))
    }
  )
}
