import type { GameWords } from '../../../../shared/poe2/game-language'
import {
  ABOUT_KEY,
  type ToGameGain,
  type ToGameGem,
  type ToGameItem,
  type ToGameLook,
  type ToGamePoint,
  type ToGameWhy
} from '../../../../shared/poe2/to-game'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import type { GemRecord } from '../game-tip/game-texts'
import { recordOf } from '../game-tip/tip-view'
import type { Poe2Texts } from '../i18n/texts'

/** They are read over the tree, in the middle of a game. */
const SHORT = 160
const LONGEST = 300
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

/** Half a line of a piece would say another thing. */
function wholeLines(lines: readonly string[], limit: number): string {
  const kept: string[] = []
  for (const line of lines) {
    if (kept.length > 0 && [...kept, line].join('\n').length > limit) {
      return [...kept, '…'].join('\n')
    }
    kept.push(line)
  }
  return cut(kept.join('\n'), limit)
}

/** What a gem does is told first; the rest of its text is for who looks at the gem itself. */
const firstSentence = (text: string): string =>
  cut(/^.{20,}?(?:[.!?](?=\s)|。)/su.exec(text)?.[0] ?? text, SHORT)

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
    ? wholeLines(
        node.stats.map((line) => words.line(line)),
        LONGEST
      )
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
  return [reason(why, texts) ?? (about ? firstSentence(words.about(name, about)) : null), numbers]
    .filter(Boolean)
    .join('\n')
}

function itemWords(item: ToGameItem, { texts, words }: EntryWords): string {
  const why = reason(item.why, texts)
  return why || item.unique || !item.base
    ? (why ?? '')
    : wholeLines(
        [words.name('bases', item.base), ...item.lines.map((line) => words.line(line))],
        LONGEST
      )
}

/** The words of each entry of the file: why it is there when the app knows it, else what it does.
 *  A small point has none, and nothing is made up. */
export function entryWords(look: ToGameLook, given: EntryWords): Record<string, string> {
  const { t } = given.texts
  const about = [t('toGameAbout'), ...(look.isGuessed ? [t('toGameAboutLevels')] : [])].join(' ')
  const all = [
    [ABOUT_KEY, about] as const,
    ...look.points.map((point) => [point.key, pointWords(point, look, given)] as const),
    ...look.skills.flatMap((skill) => [
      [skill.key, gemWords(skill, false, given)] as const,
      ...skill.supports.map((support) => [support.key, gemWords(support, true, given)] as const)
    ]),
    ...look.items.map((item) => [item.key, itemWords(item, given)] as const)
  ]
  return Object.fromEntries(all.filter(([, words]) => words))
}
