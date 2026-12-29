import { own, type PortugueseItems } from './portuguese-data'
import { RELICS_BACK, REQUIREMENTS_BACK } from './portuguese-words'

export type Asked = {
  readonly level: number
  readonly str: number
  readonly dex: number
  readonly int: number
  /** One of its mods changed what it asks. */
  readonly isChanged: boolean
  /** What else tells two bases of one name apart: which kind of mod it has one less of. */
  readonly less: 'Twisted Amulet' | 'Distorted Amulet' | null
}

const REQUIRES = /^Requer:\s*(.*)$/

export function askedBy(lines: readonly string[]): Asked {
  const asks = lines.map((line) => REQUIRES.exec(line)?.[1]).find(Boolean) ?? ''
  const of = (pattern: RegExp): number => Number(pattern.exec(asks)?.[1] ?? 0)
  return {
    level: of(/Nível (\d+)/),
    str: of(/(\d+) (?:\(\w+\) )?For/),
    dex: of(/(\d+) (?:\(\w+\) )?Des/),
    int: of(/(\d+) (?:\(\w+\) )?Int/),
    isChanged: asks.includes('(augmented)'),
    less: lines.some((line) => line.startsWith('-1 modificador de prefixo permitido'))
      ? 'Twisted Amulet'
      : lines.some((line) => line.startsWith('-1 modificador de sufixo permitido'))
        ? 'Distorted Amulet'
        : null
  }
}

/** "Requer: Nível 80, 59 For, 59 Des" */
export function requirements(line: string): string | null {
  const asks = REQUIRES.exec(line)?.[1]
  if (asks === undefined) {
    return null
  }
  let isKnown = true
  const english = asks.replace(/\((?:augmented|unmet)\)|\p{L}+/gu, (word) => {
    const said = word.startsWith('(') ? word : own(REQUIREMENTS_BACK, word)
    isKnown &&= said !== undefined
    return said ?? word
  })
  return isKnown ? `Requires: ${english}` : null
}

/** The base in English by the name in Portuguese. */
export function basesOf(data: PortugueseItems) {
  /** The base of a rare or unique, or of the name of a magic item, where it comes first. */
  function baseOf(
    name: string,
    isAffixed: boolean,
    asked: Asked,
    itemClass: string | null
  ): string | null {
    if (itemClass === 'Relics') {
      // The names around it are of affixes that are in no file: the base alone is enough to search.
      const start = Object.keys(RELICS_BACK).find((one) => `${name} `.startsWith(`${one} `))
      return start ? RELICS_BACK[start]! : null
    }
    const found = own(data.bases, name)
    if (typeof found === 'string') {
      return found
    }
    if (found) {
      // Only what is not one of the two can be told by what it asks.
      const possible = found.filter(
        ([, kind, level, str, dex, int]) =>
          (itemClass === null || kind === itemClass) &&
          level <= asked.level &&
          (asked.isChanged || (str === asked.str && dex === asked.dex && int === asked.int))
      )
      const told = possible.filter(([base]) => base === asked.less)
      const [only, another] = told.length > 0 ? told : possible
      return only && !another ? only[0] : null
    }
    for (const [ending, before] of [
      [/ Superior$/, 'Superior'],
      [/ Excepciona(?:l|is)$/, 'Exceptional']
    ] as const) {
      if (ending.test(name)) {
        const base = baseOf(name.replace(ending, ''), isAffixed, asked, itemClass)
        return base && `${before} ${base}`
      }
    }
    if (!isAffixed) {
      return null
    }
    const words = name.split(' ')
    const starts = words.flatMap((_, count) => {
      const start = words.slice(0, count).join(' ')
      return own(data.bases, start) ? [[start, words.slice(count)] as const] : []
    })
    const whole = starts.filter(([, rest]) => isAffixes(rest))
    const [start, another] = whole.length > 0 ? whole : starts
    return start && !another ? baseOf(start[0], false, asked, itemClass) : null
  }

  /** A prefix, a suffix, or one after the other. */
  const isAffixes = (words: readonly string[]): boolean =>
    words.some((_, at) => {
      const parts = [words.slice(0, at), words.slice(at)].map((part) => part.join(' '))
      return parts.every((part) => !part || own(data.affixes, part) !== undefined)
    })

  return baseOf
}
