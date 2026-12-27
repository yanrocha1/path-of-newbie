import {
  blocksOf,
  GEAR,
  isHiding,
  parts,
  raritiesIn,
  type FilterBlock
} from '../session-help/filter-family'
import { SURE_CLASSES } from '../session-help/filter-rules'

// What a filter that came from outside may never hide, whatever its next version says: uniques, what is
// worth something today, and what nobody here can tell. It goes by what each block asks for and never
// by the author's own marks, so a rule that changes its form is judged all the same.

const SMALL_LOOK = ['SetFontSize 36']

type Condition = ReturnType<typeof parts>
/** What is worth something today, by its name in the game; for a gem, from which level on. */
export type WorthToday = ReadonlyMap<string, number | null>
/** Those of one level, or of any. */
type Worth = {
  readonly names: ReadonlySet<string>
  readonly small: readonly string[]
  readonly from: number | null
}
const isWorth = (value: string, operator: string, { names, small }: Worth): boolean => {
  if (operator === '==') {
    return names.has(value)
  }
  const part = value.toLowerCase()
  // "All but these", or something newer: it may be it.
  return !['', '='].includes(operator) || small.some((name) => name.includes(part))
}

const mayBeUnique = (said: readonly Condition[]): boolean =>
  said
    .filter(({ command }) => command === 'Rarity')
    .every((one) => raritiesIn(one).some((rarity) => !['Normal', 'Magic', 'Rare'].includes(rarity)))

const isExact = ({ operator }: Condition): boolean => ['', '=', '=='].includes(operator)
/** Kinds where whatever is new is still one more of the same. */
const isPlainKind = (kind: string): boolean =>
  kind !== 'Stackable Currency' &&
  (SURE_CLASSES.some((one) => one === kind) || /\bGems$/.test(kind))

/** It goes by no name, and what is new in the game would go too: it is not only gear, nor a few of the
 *  kinds the app knows. */
const isTooWide = (said: readonly Condition[]): boolean => {
  if (said.some(({ command }) => command === 'BaseType')) {
    return false
  }
  const isOnly = (fits: (kind: string) => boolean): boolean =>
    said.some((one) => one.command === 'Class' && isExact(one) && one.values.every(fits))
  const isWholeKind = said.every(({ command }) =>
    ['Class', 'Rarity', 'AreaLevel', 'Continue'].includes(command)
  )
  return !isOnly(isWholeKind ? (kind) => GEAR.has(kind) : isPlainKind)
}

/** The conditions that let only what is worth something through; null when nothing of it is. */
function worthIn(
  { says }: FilterBlock,
  worth: Worth,
  /** The names the filter itself has, which the game is then sure to know. */
  known: ReadonlySet<string>
): readonly string[] | null {
  const at = says.findIndex((line) => parts(line).command === 'BaseType')
  if (at === -1) {
    const names = [...worth.names].filter((name) => known.has(name))
    return names.length > 0
      ? [...says, `BaseType == ${names.map((name) => `"${name}"`).join(' ')}`]
      : null
  }
  const { operator, values } = parts(says[at]!)
  const kept = values.filter((value) => isWorth(value, operator, worth))
  return kept.length > 0
    ? says.with(
        at,
        ['BaseType', operator, ...kept.map((name) => `"${name}"`)].filter(Boolean).join(' ')
      )
    : null
}

export function neverHiding(text: string, today: WorthToday): string {
  const worth: readonly Worth[] = [...new Set(today.values())].map((from) => {
    const names = [...today].flatMap(([name, level]) => (level === from ? [name] : []))
    return { from, names: new Set(names), small: names.map((name) => name.toLowerCase()) }
  })
  const blocks = blocksOf(text)
  const known = new Set(
    blocks.flatMap(({ says }) =>
      says.map(parts).flatMap(({ command, values }) => (command === 'BaseType' ? values : []))
    )
  )
  return blocks
    .flatMap((block) => {
      if (!isHiding(block)) {
        return block.lines
      }
      const [header = '', ...rest] = block.lines
      const end = header.endsWith('\r') ? '\r' : ''
      const said = block.says.map(parts)
      const goesOn = block.says.includes('Continue')
      if (isTooWide(said)) {
        return [header.replace(/^(\s*)(?:Hide|Minimal)\b/, '$1Show'), ...rest]
      }
      const showing = (conditions: readonly string[]): string[] => [
        `Show # path-of-newbie${end}`,
        ...conditions.filter((line) => line !== 'Continue').map((line) => `\t${line}${end}`),
        ...SMALL_LOOK.map((line) => `\t${line}${end}`),
        ...(goesOn ? [`\tContinue${end}`] : [])
      ]
      const spared = [
        ...(mayBeUnique(said)
          ? showing([
              ...block.says.filter((line) => parts(line).command !== 'Rarity'),
              'Rarity Unique'
            ])
          : []),
        ...worth.flatMap((some) => {
          const worthy = worthIn(block, some, known)
          return worthy
            ? showing([...worthy, ...(some.from === null ? [] : [`ItemLevel >= ${some.from}`])])
            : []
        })
      ]
      // After one that lets the game read on, the last word counts, and not the first.
      return goesOn ? [...block.lines, ...spared] : [...spared, ...block.lines]
    })
    .join('\n')
}
