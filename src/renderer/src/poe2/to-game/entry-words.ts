import type { GameWords } from '../../../../shared/poe2/game-language'
import type {
  ToGameGain,
  ToGameGem,
  ToGameItem,
  ToGameLook,
  ToGamePoint,
  ToGameWhy
} from '../../../../shared/poe2/to-game'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import type { GemRecord } from '../game-tip/game-texts'
import { recordOf } from '../game-tip/tip-view'
import type { Poe2Texts } from '../i18n/texts'

const SHORT = 220
const LONGEST = 580
const MAIN_POINTS: ReadonlySet<string> = new Set(['notable', 'keystone'])
const PERCENT: ReadonlySet<string> = new Set(['fire', 'cold', 'lightning', 'chaos'])
const ATTRIBUTES = { str: 'Strength', dex: 'Dexterity', int: 'Intelligence' } as const

/** All of it in the language of the person's game, which is where the file is read. */
export type EntryWords = {
  readonly texts: Pick<Poe2Texts, 't' | 'n'>
  readonly words: GameWords
  readonly gems: Readonly<Record<string, GemRecord>>
  readonly tree: Poe2CompactTree | null
}

function cut(text: string, limit: number): string {
  if (text.length <= limit) {
    return text
  }
  const start = text.slice(0, limit)
  return `${start.slice(0, Math.max(start.lastIndexOf(' '), limit / 2)).trimEnd()}…`
}

function gained(gains: readonly ToGameGain[], { t, n }: EntryWords['texts']): string {
  const list = gains.map(({ stat, before, after }) => {
    const said = (value: number): string => (PERCENT.has(stat) ? `${value}%` : n(value))
    return `${t(stat)}: ${said(before)} → ${said(after)}`
  })
  return t('toGameWhySwap', { gains: list.join(', ') })
}

const reason = (why: ToGameWhy, texts: EntryWords['texts']): string | null =>
  why === null ? null : why.from === 'author' ? cut(why.text, LONGEST) : gained(why.gains, texts)

function pointWords(
  { node: id, attribute, from, to, why }: ToGamePoint,
  { points, pointGains, swapsAt }: ToGameLook,
  { texts, words, tree }: EntryWords
): string {
  const said = why ? reason(why, texts) : null
  if (said) {
    return said
  }
  if (attribute) {
    return words.name('words', ATTRIBUTES[attribute])
  }
  const node = tree?.nodes[id]
  if (!node) {
    return ''
  }
  // The swap gives only the name, and dozens of small points share one.
  const isTheOne =
    swapsAt !== null &&
    from <= swapsAt &&
    swapsAt <= to &&
    points.every((other) => other.node === id || tree.nodes[other.node]?.name !== node.name)
  const known = isTheOne && Object.hasOwn(pointGains, node.name) ? pointGains[node.name] : undefined
  if (known) {
    return gained(known, texts)
  }
  return MAIN_POINTS.has(node.kind)
    ? cut(node.stats.map((line) => words.line(line)).join('\n'), SHORT)
    : ''
}

function gemWords(
  { name, level, quality, why }: ToGameGem,
  isSupport: boolean,
  { texts, words, gems }: EntryWords
): string {
  const about = recordOf(gems, name)?.about
  // A support has no level of its own to raise.
  const numbers =
    level === null || isSupport
      ? null
      : quality
        ? texts.t('toGameLevelQuality', { n: level, quality })
        : texts.t('toGameLevel', { n: level })
  return [reason(why, texts) ?? (about ? cut(words.about(name, about), SHORT) : null), numbers]
    .filter(Boolean)
    .join('\n')
}

function itemWords(item: ToGameItem, { texts, words }: EntryWords): string {
  const why = reason(item.why, texts)
  return why || item.unique || !item.base
    ? (why ?? '')
    : cut(
        [words.name('bases', item.base), ...item.lines.map((line) => words.line(line))].join('\n'),
        LONGEST
      )
}

/** The words of each entry of the file: why it is there when the app knows it, else what it does.
 *  A small point has none, and nothing is made up. */
export function entryWords(look: ToGameLook, given: EntryWords): Record<string, string> {
  const all = [
    ...look.points.map((point) => [point.key, pointWords(point, look, given)] as const),
    ...look.skills.flatMap((skill) => [
      [skill.key, gemWords(skill, false, given)] as const,
      ...skill.supports.map((support) => [support.key, gemWords(support, true, given)] as const)
    ]),
    ...look.items.map((item) => [item.key, itemWords(item, given)] as const)
  ]
  return Object.fromEntries(all.filter(([, words]) => words))
}
