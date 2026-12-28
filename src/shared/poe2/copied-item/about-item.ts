import type { CopiedReason } from './copied-item'
import { officialGem } from '../build/game-names'
import { withoutCampaignNames } from '../leveling/spoiler-names'
import { isUnidentified, itemAlone, type CopiedHead } from './item-text'
import { isBound, typeOfItem, type ItemType } from './item-types'
import { isPortugueseItem } from './portuguese-item'
import { MARKS_BACK } from './portuguese-words'

/** Where a gem is in the build of the person. `own`: it is one of its skills. `in`: it goes with those in
 *  `skills`. `later`: only in another stage of it. */
export type CopiedGemPlace = {
  readonly is: 'own' | 'in' | 'later' | 'none'
  readonly skills: readonly string[]
}

/** What the card says of an item that nobody wears, and so is never compared. */
export type CopiedAbout = {
  readonly type: ItemType
  /** What it does, as the person's game writes it. Null when the text does not say it. */
  readonly line: string | null
  /** The game keeps back what it has. */
  readonly unidentified?: true
  /** Its text names someone or somewhere of the campaign, and the person wants no spoilers. */
  readonly hidden?: true
  /** Of the character or of the account: nobody can buy it. */
  readonly bound?: true
  /** Of a gem, once the build of the person is known. */
  readonly gem?: CopiedGemPlace
}

const RULE = /^-{8}$/
const ENDING =
  /(?: \((?:implicit|rune|enchant|crafted|fractured|desecrated|mutated)\))+$| — (?:Unscalable Value|Valor não escalável)$/
/** "Stack Size: 7/20", "Nível do Item: 79": a label and only a number. */
const NUMBER_ONLY =
  /^[^:]{1,40}: *(?:[+-]?[\d.,]+(?:\/[\d.,]+)?%?(?: ?(?:sec|s|seg))?(?: \(\w+\))?)?$/
const LABELLED =
  /^(?:Requires|Requer|Note|Nota|Sockets|Encaixes|Category|Categoria|Limited to|Limite)[^:]{0,20}:/
const MARKS: ReadonlySet<string> = new Set(Object.entries(MARKS_BACK).flat())
const UNIDENTIFIED = /^(?:Unidentified|Sem Identificação) \(/
const USES = /^(?:\d+ uses? remaining|Resta(?:m)? \d+ utiliza(?:ção|ções))$/i
/** What the item does goes without a full stop; how to use it is a whole sentence. */
const SENTENCE = /[.!]$/
/** No line of these items is as long; what is longer is not theirs. */
const LONGEST_LINE = 400
const LONGEST_SAID = 160
const MOST_SECTIONS = 20
const MOST_MODS = 3

const cut = (line: string): string =>
  line.length > LONGEST_SAID ? `${line.slice(0, LONGEST_SAID - 1).trimEnd()}…` : line

const isAround = (line: string): boolean =>
  /^[{(]/.test(line) ||
  NUMBER_ONLY.test(line) ||
  LABELLED.test(line) ||
  MARKS.has(line) ||
  UNIDENTIFIED.test(line)

/** Each part after its name, without what the game writes around the mods. */
function partsOf(text: string): readonly (readonly string[])[] {
  const parts: string[][] = []
  for (const raw of itemAlone(text).split(/\r?\n/)) {
    const line = raw.trim()
    if (RULE.test(line)) {
      parts.push([])
    } else if (line && line.length <= LONGEST_LINE && !isAround(line)) {
      parts.at(-1)?.push(line.replace(ENDING, '').replace(ENDING, ''))
    }
  }
  return parts.filter((part) => part.length > 0).slice(0, MOST_SECTIONS)
}

/** What the game's own pieces and gems are called gives nothing away. */
const hasStory = (text: string): boolean => withoutCampaignNames(text) !== text.replaceAll('’', "'")

const firstSentence = (line: string): string => /^.*?[.!](?=\s|$)/.exec(line)?.[0] ?? line

type Told = { readonly line: string | null; readonly mods: readonly string[] }

function told(type: ItemType, parts: readonly (readonly string[])[]): Told {
  const isMod = (line: string): boolean => !SENTENCE.test(line)
  const use = parts.flat().find((line) => SENTENCE.test(line))
  const sentence = use ? firstSentence(use) : null
  switch (type) {
    case 'tablet': {
      const at = parts.findIndex((part) => part.some((line) => USES.test(line)))
      const does = at === -1 ? [] : parts[at]!
      const mods = parts.toSpliced(at, at === -1 ? 0 : 1).find((part) => part.every(isMod))
      return { line: does.join(' · ') || sentence, mods: mods ?? [] }
    }
    case 'waystone':
    case 'relic':
      return { line: sentence, mods: parts.find((part) => part.every(isMod)) ?? [] }
    case 'gem':
    case 'support':
      return { line: sentence, mods: [] }
    // Each line is of one kind of piece: they are read as a list.
    case 'rune':
    case 'socketed':
      return { line: null, mods: parts[0]?.every(isMod) ? parts[0] : [] }
    default: {
      const [first, ...rest] = parts[0] ?? []
      return { line: first ?? null, mods: rest.filter(isMod) }
    }
  }
}

/** What is said of an item that nobody wears: nothing here needs the engine or a build. `said`: the text
 *  as the person's game wrote it. `showsStory`: the person wants the names of the campaign. Null for any
 *  other item. */
export function aboutItem(
  said: string,
  english: string,
  showsStory = false
): { readonly about: CopiedAbout; readonly mods: readonly CopiedReason[] } | null {
  const type = typeOfItem(english)
  if (!type) {
    return null
  }
  const all = told(type, partsOf(said))
  // The places and people of a quest are only known by their names in English.
  const isUnsure = type === 'quest' && isPortugueseItem(said) && all.line !== null
  const isHidden = !showsStory && (isUnsure || hasStory(said) || hasStory(english))
  const isShown = (line: string): boolean => !isHidden || !hasStory(line)
  const line = all.line && !(isHidden && isUnsure) && isShown(all.line) ? all.line : null
  return {
    about: {
      type,
      line: line && cut(line),
      ...(isUnidentified(english) && { unidentified: true as const }),
      ...(isHidden && { hidden: true as const }),
      ...(isBound(type, english) && { bound: true as const })
    },
    mods: all.mods
      .filter(isShown)
      .slice(0, MOST_MODS)
      .map((mod) => ({ is: 'mod', line: cut(mod), tier: null, plain: true }))
  }
}

/** A gem of a game in Portuguese whose name in English is not known: by the one it has, nobody would find
 *  it. */
export const isUnreadGem = ({ name, said }: CopiedHead): boolean =>
  said !== undefined && said.name === name && officialGem(name ?? '') === null

/** The same item, without a name the person did not want to read. */
export function headShown(head: CopiedHead, about: CopiedAbout | undefined): CopiedHead {
  if (!about?.hidden) {
    return head
  }
  const shown = (name: string | null): string | null => (name && hasStory(name) ? null : name)
  const { name, base, said } = head
  return {
    ...head,
    name: shown(name),
    base: shown(base),
    ...(said && {
      said: { name: shown(name) && shown(said.name), base: shown(base) && shown(said.base) }
    })
  }
}
