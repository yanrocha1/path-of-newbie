import type { Trial } from '../tree/trials'
import type { Poe2BuildItem } from '../../../../shared/poe2/build'
import type { GameWords } from '../../../../shared/poe2/game-language'
import type { Prices } from '../../../../shared/poe2/prices'
import type { Poe2TreeNode } from '../../../../shared/poe2/tree'
import type { FactLook, TextLook, TipLine, TipView } from '../../../../shared/poe2/windows/tip-view'
import type { Poe2Texts } from '../i18n/texts'
import type { BaseRecord, GemRecord } from './game-texts'

export type { TipLine, TipView }

export const ATTRIBUTES = ['str', 'dex', 'int'] as const
export type Attribute = (typeof ATTRIBUTES)[number]

/** What a hint can be about, always by its English names: they are the app's keys. `author`: what
 *  whoever made the build wrote about it, as plain text. */
export type TipSubject =
  | {
      readonly kind: 'item'
      readonly item: Poe2BuildItem
      /** Names of the runes in it, which the file keeps apart from the item. */
      readonly runes?: readonly string[]
      readonly note?: string
      readonly worn?: boolean
      /** The person has it on now: the game already found that they meet what it asks. */
      readonly mine?: boolean
      readonly author?: readonly string[]
    }
  | {
      readonly kind: 'gem'
      readonly name: string
      /** Null when the build's file does not say it: nothing that depends on it is told. */
      readonly level?: number | null
      readonly quality?: number
      /** The build says that no gem of the person's gives it. */
      readonly givenBy?: 'item' | 'ascendancy'
      readonly supports?: readonly string[]
      readonly note?: string
      readonly worn?: boolean
      readonly author?: readonly string[]
    }
  | {
      readonly kind: 'point'
      readonly node: Poe2TreeNode
      readonly marked: boolean
      /** The attribute the build chose for a point that gives any of them: null when it does not say, and
       *  missing where no build speaks of the point. */
      readonly attribute?: Attribute | null
      readonly jewel?: Poe2BuildItem | null
      /** When to take it, of a point of the ascendancy, and the one it is chosen inside of. */
      readonly trial?: Trial
      readonly inside?: Poe2TreeNode
      /** What it is on this map: "Next", "In the build". Else only whether it is in the stage. */
      readonly state?: string
      /** What a click on it does. */
      readonly act?: string
      readonly author?: readonly string[]
    }
  | {
      /** Words that are ready to be read, with no record of the game behind them. */
      readonly kind: 'words'
      readonly title: string
      readonly type?: string
      readonly lines: readonly string[]
      /** The language of the title and the lines, when it is not the app's. */
      readonly lang?: string
      readonly state?: string
      readonly author?: readonly string[]
    }
  /** Worked out before: the second window has no records of the game to do it. */
  | { readonly kind: 'ready'; readonly view: TipView }

/** Whoever is looking: a number the app does not know blames nothing. */
export type TipPerson = { readonly level: number | null } & Readonly<
  Record<Attribute, number | null>
> & {
    /** What the worn pieces lack by the engine, which knows what the build takes off. */
    readonly short?: readonly Attribute[]
    /** The most each one can be, wherever the points nobody told of are. */
    readonly most?: Readonly<Record<Attribute, number | null>>
  }

export type TipContext = Poe2Texts & {
  readonly words: GameWords
  readonly bases: Readonly<Record<string, BaseRecord>>
  readonly gems: Readonly<Record<string, GemRecord>>
  readonly person: TipPerson
  readonly prices: Prices
}

export function recordOf<Of>(records: Readonly<Record<string, Of>>, name: string): Of | undefined {
  return Object.hasOwn(records, name) ? records[name] : undefined
}

export const factLine = (label: string, value: string, look?: FactLook): TipLine => ({
  kind: 'fact',
  label,
  value,
  ...(look && { look })
})

export const textLine = (
  text: string,
  look?: TextLook,
  altered: readonly string[] = []
): TipLine => ({
  kind: 'text',
  text,
  ...(look && { look }),
  ...(altered.length > 0 && { altered })
})

export const isFilled = (lines: readonly TipLine[]): boolean => lines.length > 0

const ATTRIBUTE_TEXT = { str: 'tipStr', dex: 'tipDex', int: 'tipInt' } as const

/** Level and attributes asked for, with what the person does not reach marked. */
export function needsLine(
  asked: { readonly level?: number | null } & Readonly<Partial<Record<Attribute, number>>>,
  { t, person }: TipContext,
  worn = false,
  mine = false
): readonly TipLine[] {
  const isShort = (need: number, has: number | null): boolean => !mine && has !== null && has < need
  const needs = [
    ...(asked.level && asked.level > 1
      ? [
          {
            text: t('tipNeedsLevel', { n: asked.level }),
            isShort: isShort(asked.level, person.level)
          }
        ]
      : []),
    ...ATTRIBUTES.flatMap((attribute) => {
      const need = asked[attribute] ?? 0
      const has = person.most?.[attribute] ?? person[attribute]
      const lacks =
        isShort(need, has) && !(worn && person.short && !person.short.includes(attribute))
      return need > 0
        ? [
            {
              text: t(ATTRIBUTE_TEXT[attribute], { n: need }),
              isShort: lacks,
              ...(lacks && { by: Math.ceil(need - (has ?? 0)) })
            }
          ]
        : []
    })
  ]
  return needs.length > 0 ? [{ kind: 'needs', needs }] : []
}
