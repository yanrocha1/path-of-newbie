import { shapeOfLine } from './item-shape'
import { wordingOf, type ItemWording } from './item-wording'
import { isNotWorn } from './item-text'
import { HEADING, heading, property } from './portuguese-around'
import { affixOf } from './portuguese-affix'
import { askedBy, basesOf, requirements } from './portuguese-base'
import { only, own, type PortugueseItems } from './portuguese-data'
import { sentencesOf, type Item, type Origin } from './portuguese-sentence'
import { RARITIES_BACK } from './portuguese-words'
import { unreadHeader } from '../trade/waystone-header'

export type { PortugueseItems }

export type ItemInEnglish = {
  /** As the game in English writes it. What was not understood stays as it was. */
  readonly text: string
  /** Lines that may change the numbers and were not understood, as the person sees them. */
  readonly missed: readonly string[]
  /** Each of its lines as the person sees it, by its English. */
  readonly wording?: ItemWording
  /** Its name was left as it was, so nobody finds it by that. */
  readonly isUnnamed?: true
}

const RULE = /^-{8}$/
/** The longest sentence of an item, in lines. */
const MOST_LINES = 5
/** No line of the game is half as long. A longer one is not looked into: it could take seconds. */
const LONGEST_LINE = 600
const isTooLong = (line: string): boolean => line.length > LONGEST_LINE
/** The game writes these in English in every language. */
const ENDINGS = /(?: \((?:rune|enchant|implicit|crafted|fractured|desecrated|mutated)\))+$/
const UNSCALABLE = ' — Valor não escalável'
/** Shows nothing; some sentences of the game begin with it. */
const FILLER = /\u3164/g
const REMINDER = /^\(\p{L}[^]*\)$/u

/** Whether the first lines are the ones the game writes in Portuguese. */
export function isPortugueseItem(text: string): boolean {
  return /^\s*(?:Classe do Item|Raridade):/.test(text)
}

const NEVER_WORN: readonly string[] = ['Gem', 'Currency', 'Divination Card', 'Quest']

const rarityIn = (head: readonly string[]): string =>
  head.map((line) => /^Raridade:\s*(.*)$/.exec(line)?.[1]).find(Boolean) ?? ''

/** Reads items copied from the game in Portuguese. Each line is only turned into English when the
 *  game's own files leave no doubt of which sentence it is; otherwise it stays, and is told. */
export function portugueseItems(data: PortugueseItems): (text: string) => ItemInEnglish {
  const sentence = sentencesOf(data)
  const baseOf = basesOf(data)

  /** Whether the game may have left the rest of this mod out: what is there must not pass for all of it. */
  function isHalf(line: string, item: Item): boolean {
    const mayBe = data.halves.filter(([, uniques]) => uniques.some((one) => one === item.unique))
    if (mayBe.length === 0) {
      return false
    }
    const { shape } = shapeOfLine(line.replace(UNSCALABLE, '').replace(ENDINGS, ''))
    return mayBe.some(([half]) => half === shape)
  }

  function gemOf(name: string, itemClass: string | null): string | null {
    switch (itemClass) {
      case 'Skill Gems':
        return only(data.skills, name)
      case 'Support Gems':
        return only(data.supports, name)
      // There is one of each, and the class says which.
      case 'Uncut Skill Gems':
      case 'Uncut Support Gems':
      case 'Uncut Spirit Gems':
        return itemClass.slice(0, -1)
      default:
        return null
    }
  }

  /** Only of what nobody wears: a piece may have the same name. */
  function stackOf(name: string, itemClass: string | null, rarity: string | null): string | null {
    const isUnworn =
      rarity === 'Currency' || (rarity !== 'Gem' && isNotWorn(`Item Class: ${itemClass}`))
    return isUnworn ? only(data.stacks, name) : null
  }

  return (text) => {
    const lines = text
      .replace(FILLER, '')
      .trim()
      .split(/\r?\n/)
      .map((line) => line.trim())
    const missed: string[] = []
    /** Of a waystone: only what may make its price, and not how it is used. */
    const missedOfMap: string[] = []
    const wording: Record<string, string> = {}
    const said: string[] = []
    const miss = (line: string): string => {
      missed.push(line)
      return line
    }

    const end = lines.findIndex((line) => RULE.test(line))
    const head = lines.slice(0, end === -1 ? lines.length : end)
    const names: string[] = []
    let itemClass: string | null = null
    let rarity: string | null = null
    for (const line of head) {
      const [, label, value = ''] = /^(Classe do Item|Raridade):\s*(.*)$/.exec(line) ?? []
      if (label === 'Classe do Item') {
        const found = own(data.classes, value)
        // "Moeda" is what is spent, and also a coin a person carries.
        const isSpent = own(RARITIES_BACK, rarityIn(head)) === 'Currency'
        itemClass = typeof found === 'string' ? found : (found?.[isSpent ? 0 : 1] ?? null)
        said.push(`Item Class: ${itemClass ?? miss(value)}`)
      } else if (label === 'Raridade') {
        rarity = own(RARITIES_BACK, value) ?? null
        said.push(`Rarity: ${rarity ?? miss(value)}`)
      } else {
        names.push(line)
      }
    }
    const isGem = /\bGems$/.test(itemClass ?? '')
    const body = lines
      .slice(head.length)
      .map((line) => (isGem ? line.replace(/^Nível: (?=\d)/, 'Level: ') : line))
    const asked = askedBy(body.filter((line) => !isTooLong(line)))
    const isUnique = rarity === 'Unique'
    const isNamed = names.length > 1
    const unique = isUnique && isNamed ? only(data.uniques, names[0]!) : null
    const item: Item = { itemClass, unique, isUnique }
    if (isNamed) {
      // The name of a rare is drawn word by word: nothing depends on it.
      said.push(isUnique ? (unique ?? miss(names[0]!)) : names[0]!)
    }
    let isUnnamed = isUnique && isNamed && unique === null
    for (const line of names.slice(isNamed ? 1 : 0)) {
      const base = isTooLong(line)
        ? null
        : (stackOf(line, itemClass, rarity) ??
          gemOf(line, itemClass) ??
          baseOf(line, rarity === 'Magic', asked, itemClass))
      isUnnamed ||= base === null
      said.push(base ?? miss(line))
    }

    const hasDetails = body.some((line) => HEADING.test(line))
    let isPastLevel = false
    let isPastMods = false
    for (const section of sectionsOf(body)) {
      said.push('--------')
      const seen = readSection(section, item)
      const isOfMods = section.some((line) => HEADING.test(line) || ENDINGS.test(line))
      /** What the game tells of the item comes after its mods: nothing of it is counted. */
      const isStory =
        isPastLevel &&
        !isOfMods &&
        (hasDetails || isPastMods || rarity === 'Normal') &&
        !seen.isRead
      said.push(...seen.said)
      Object.assign(wording, seen.wording)
      if (!isStory) {
        missed.push(...seen.missed)
        // Its labels are of `unreadHeader`.
        missedOfMap.push(
          ...seen.missed.filter(
            (line) => !line.endsWith('.') && (isPastLevel || !line.includes(':'))
          )
        )
      }
      isPastMods ||= isPastLevel && !isOfMods && !seen.isAround
      isPastLevel ||= seen.said.some((line) => line.startsWith('Item Level:'))
    }
    const isMeasured = !NEVER_WORN.includes(rarity ?? '') && !isNotWorn(said[0] ?? '')
    const english = said.join('\n')
    // Of what nobody wears, only what makes its price is told.
    const told = isMeasured
      ? missed
      : itemClass === 'Waystones'
        ? [...unreadHeader(english), ...missedOfMap]
        : []
    return {
      text: english,
      missed: [...new Set(told)],
      ...(Object.keys(wording).length > 0 && { wording }),
      ...(isUnnamed && { isUnnamed: true as const })
    }
  }

  /** `isAround` when it has none of the item's own mods; `isRead` when something in it was understood. */
  function readSection(
    lines: readonly string[],
    item: Item
  ): {
    readonly said: readonly string[]
    readonly missed: readonly string[]
    readonly wording: ItemWording
    readonly isAround: boolean
    readonly isRead: boolean
  } {
    const said: string[] = []
    const missed: string[] = []
    const wording: Record<string, string> = {}
    let isAround = true
    let isRead = false
    let above: string | null = null
    let title = -1
    /** What the mod says comes after its name, and tells which of two names it is. */
    const nameAbove = (): void => {
      if (above !== null) {
        const below = said
          .slice(title + 1)
          .filter((line) => !REMINDER.test(line))
          .map((line) => line.replace(' — Unscalable Value', '').replace(ENDINGS, ''))
        said[title] = heading(above, (name) => affixOf(data, name, below)) ?? above
      }
      above = null
    }
    for (let at = 0; at < lines.length;) {
      const line = lines[at]!
      if (isTooLong(line)) {
        said.push(line)
        missed.push(line)
        at += 1
        continue
      }
      if (HEADING.test(line)) {
        nameAbove()
        ;[above, title] = [line, said.length]
        said.push(line)
        isRead ||= heading(line, () => null) !== null
        at += 1
        continue
      }
      const known = property(line) ?? requirements(line)
      if (known !== null) {
        said.push(known)
        isRead = true
        at += 1
        continue
      }
      if (REMINDER.test(line)) {
        said.push(line)
        at += 1
        continue
      }
      const found = isHalf(line, item) ? null : longest(lines, at, item, above)
      isAround &&= line.startsWith('Concede Habilidade:')
      isRead ||= found !== null
      said.push(...(found?.said ?? [line]))
      if (found) {
        Object.assign(wording, wordingOf(found.said, lines.slice(at, at + found.count)))
      } else {
        missed.push(line)
      }
      at += found?.count ?? 1
    }
    nameAbove()
    return { said, missed, wording, isAround, isRead }
  }

  /** The sentence that begins at a line: the game breaks some in two or more. */
  function longest(
    lines: readonly string[],
    at: number,
    item: Item,
    above: string | null
  ): { readonly said: readonly string[]; readonly count: number } | null {
    const parts: string[] = []
    let ending = ''
    for (const line of lines.slice(at, at + MOST_LINES)) {
      if (isTooLong(line)) {
        break
      }
      const isUnscalable = line.endsWith(UNSCALABLE)
      const words = isUnscalable ? line.slice(0, -UNSCALABLE.length) : line
      const own = `${ENDINGS.exec(words)?.[0] ?? ''}`
      if (HEADING.test(line) || (parts.length > 0 && own !== ending)) {
        break
      }
      ending = own
      parts.push(words.slice(0, words.length - own.length))
    }
    const origin: Origin = ending.includes('(rune)')
      ? 'rune'
      : ending.includes('(enchant)') || above?.startsWith('{ Melhoria')
        ? 'enchant'
        : 'own'
    for (let count = parts.length; count > 0; count -= 1) {
      const english = sentence(parts.slice(0, count).join('\n'), item, origin)
      if (english !== null) {
        const isUnscalable = lines[at + count - 1]!.endsWith(UNSCALABLE)
        const written = english.split('\n').map((line) => `${line}${ending}`)
        written[written.length - 1] += isUnscalable ? ' — Unscalable Value' : ''
        return { said: written, count }
      }
    }
    return null
  }
}

function sectionsOf(lines: readonly string[]): readonly (readonly string[])[] {
  const sections: string[][] = []
  for (const line of lines) {
    if (RULE.test(line)) {
      sections.push([])
    } else if (line) {
      sections.at(-1)?.push(line)
    }
  }
  return sections.filter((section) => section.length > 0)
}
