import type { Poe2BuildItem } from '../build'
import { officialBase } from '../build/game-names'
import type { OwnSlot } from '../live/own-pieces'
import type { CopiedReason } from './copied-item'
import { ENDING, givenBy, hasNumber, isWhole, ROLLED, type Given, type GivenId } from './item-gives'
import { headOfItem, itemAlone } from './item-text'

/** What can be said of an item when the app does not know what the person wears in its place. The piece
 *  of the build is only where they are going: it never says that the item is no better today. */
export type CopiedAlone = {
  /** Null for a jewel: the app keeps none. */
  readonly slot: OwnSlot | null
  readonly why:
    | 'unknown'
    /** A weapon for both hands takes that place. */
    | 'hands'
    | 'jewel'
  /** The piece the build ends with there. */
  readonly goal: string | null
  /** How much of what that piece gives this one gives too; null without one. `some` takes at least half
   *  of one of them, and `little` is all that is below that. */
  readonly meets: 'all' | 'some' | 'little' | 'none' | null
  readonly lacks: readonly GivenId[]
  /** Lines that have no room among the reasons. */
  readonly more?: number
  /** These, for the open card; a jewel is read again there. */
  readonly rest?: readonly CopiedReason[]
}

const MOST_GIVEN = 3
const RULE = /^\s*-{8}\s*$/

/** The lines after its name and its base. */
const linesIn = (text: string): readonly string[] => {
  const lines = itemAlone(text).split(/\r?\n/)
  return lines.slice(lines.findIndex((line) => RULE.test(line)) + 1)
}

/** Of the item and not of what it does. */
const STATE =
  /^(?:(?:Twice )?Corrupted$|Mirrored|Fractured Item|Sanctified|Historic|Unidentified|Unmodifiable$)\b/
/** What its owner asks for it in the stash. */
const NOTE = /^(?:Note|Nota): /

/** Every line of what it does, with the ending that says where it is from. */
export function writtenMods(text: string): readonly string[] {
  const lines = linesIn(text).map((line) => line.trim())
  const after = lines.findIndex((line) => /^(?:Item Level|Nível do Item):/.test(line))
  const sections: string[][] = [[]]
  for (const line of lines.slice(after + 1)) {
    if (RULE.test(line)) {
      sections.push([])
    } else if (line !== '' && !/^[{(]/.test(line) && !STATE.test(line) && !NOTE.test(line)) {
      sections.at(-1)!.push(line)
    }
  }
  const [, ...rest] = sections.filter((section) => section.length > 0)
  // Of a unique, the last words tell its story.
  const story = /^Rarity: Unique/m.test(text) ? rest.at(-1) : undefined
  return sections
    .filter((section) => section !== story || section.some((line) => /\d/.test(line)))
    .flat()
}

export const withoutEnding = (line: string): string =>
  line.replace(ROLLED, '$1').replace(ENDING, '').replace(' — Unscalable Value', '')

const modLines = (text: string): readonly string[] => writtenMods(text).map(withoutEnding)

/** A jewel is all in its few lines, and the one that matters is seldom one of the usual ones: what has
 *  no icon goes as it is written, damage before the rest, and what does not fit is counted. */
export function jewelByItself(
  text: string,
  most: number = MOST_GIVEN
): {
  readonly alone: CopiedAlone
  readonly reasons: readonly CopiedReason[]
} {
  const lines = modLines(text)
  const said = lines.map((line): CopiedReason => {
    const [one, another] = givenBy([line]).filter(hasNumber)
    return one && !another && isWhole(line, one)
      ? { is: 'gives', ...one, wanted: false, goal: null }
      : { is: 'mod', line, tier: null }
  })
  const isDamage = (line: string): boolean => /\bDamage\b/i.test(line)
  const order = lines
    .map((line, at) => ({ at, first: isDamage(line) ? 0 : 1 }))
    .toSorted((a, b) => a.first - b.first || a.at - b.at)
  const reasons = order.slice(0, Math.max(0, most)).map(({ at }) => said[at]!)
  const more = lines.length - reasons.length
  return {
    alone: {
      slot: null,
      why: 'jewel',
      goal: null,
      meets: null,
      lacks: [],
      ...(more > 0 && { more })
    },
    reasons
  }
}

/** The jewel as the hints of the app read a piece. */
export function jewelItem(id: string, text: string): Poe2BuildItem {
  const { name, base, rarity } = headOfItem(text)
  const all = linesIn(text)
  const lines = modLines(text)
  const known = officialBase(base ?? name ?? '') ?? base ?? name ?? ''
  return {
    id,
    name: name ?? known,
    base: known,
    rarity: RARITIES[rarity ?? 'normal'],
    itemLevel: Number(/^Item Level: (\d+)/m.exec(all.join('\n'))?.[1]) || null,
    levelReq: levelAsked(text),
    quality: null,
    corrupted: all.some((line) => line.trim() === 'Corrupted'),
    enchantLines: [],
    runeLines: [],
    // Above its mods, as in the game.
    implicitLines: all.filter((line) => /^(?:Radius|Limited to): /.test(line)),
    explicitLines: lines,
    lines
  }
}

const RARITIES = { normal: 'NORMAL', magic: 'MAGIC', rare: 'RARE', unique: 'UNIQUE' } as const

/** What the text asks of whoever wears it. */
export const levelAsked = (text: string): number | null =>
  Number(/^(?:Requires: .*?Level|Level:) (\d{1,3})/m.exec(text)?.[1]) || null

/** Whether it gives at least this part of what is asked. */
const reaches = (one: Given | undefined, asked: Given, part = 1): boolean =>
  one !== undefined && (one.amount ?? Infinity) >= (asked.amount ?? 0) * part

/** As the game writes them, when none is of the usual ones: many uniques are so. */
function ownWords(text: string): readonly CopiedReason[] {
  const lines = linesIn(text).map((line) => line.trim())
  const after = lines.findIndex((line) => line.startsWith('Item Level:'))
  return lines
    .slice(after + 1)
    .filter((line) => /\d/.test(line) && !/^[{(]|^[\w ]+:/.test(line))
    .map((line) => ({ is: 'mod', line, tier: null }))
}

/** Only what its own lines say, with nothing to compare it to. */
export const whatItGives = (text: string): ReturnType<typeof itemByItself> =>
  itemByItself(text, { slot: null, why: 'unknown' }, null)

export function itemByItself(
  text: string,
  { slot, why }: Pick<CopiedAlone, 'slot' | 'why'>,
  goal: Pick<Poe2BuildItem, 'name' | 'lines'> | null
): { readonly alone: CopiedAlone; readonly reasons: readonly CopiedReason[] } {
  const gives = givenBy(linesIn(text))
  const asks = goal ? givenBy(goal.lines) : []
  const given = new Map(gives.map((one) => [one.what, one]))
  const lacks = asks.filter(({ what }) => !given.has(what)).map(({ what }) => what)
  const meets =
    asks.length === 0
      ? null
      : asks.every((one) => reaches(given.get(one.what), one))
        ? 'all'
        : asks.some((one) => reaches(given.get(one.what), one, 0.5))
          ? 'some'
          : lacks.length < asks.length
            ? 'little'
            : 'none'
  const known: readonly CopiedReason[] = gives
    .filter(hasNumber)
    .map((one) => {
      const asked = asks.find(({ what }) => what === one.what)
      return {
        is: 'gives' as const,
        ...one,
        wanted: asked !== undefined,
        /** What the build ends with, only while the item is short of it. */
        goal: asked && !reaches(one, asked) ? asked.amount : null
      }
    })
    .toSorted((a, b) => Number(b.wanted) - Number(a.wanted))
  const all = known.length > 0 ? known : ownWords(text)
  const rest = all.slice(MOST_GIVEN)
  return {
    alone: {
      slot,
      why,
      goal: goal?.name ?? null,
      meets,
      lacks,
      ...(rest.length > 0 && { more: rest.length, rest })
    },
    reasons: all.slice(0, MOST_GIVEN)
  }
}
