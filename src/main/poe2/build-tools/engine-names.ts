import { readFile } from 'node:fs/promises'
import path from 'node:path'
import {
  ABYSSAL_LICH,
  differsByLich,
  treeFor,
  type Poe2CompactTree,
  type Poe2TreeNode
} from '../../../shared/poe2/tree'
import { gemAsksLevel, gemLevelAt, gemUsableFrom } from '../build/planner-build'
import type { PlannerGameData, PlannerGem } from '../build/planner-game-data'
import type { SupportGems } from '../swap/support-gems'
import type { Effects } from './engine-effects'
import type { ItemBase, ItemBases } from './item-bases'
import { fieldsOf, nameIn } from './read-changes'
import { ToolRefused } from './tool-refused'

export const NAME_KINDS = [
  'skill',
  'support',
  'passive',
  'base',
  'unique',
  'rune',
  'modifier'
] as const
type NameKind = (typeof NAME_KINDS)[number]

/** A name of the game and, where the engine has them, the words of what it does. */
type Known = { readonly name: string; readonly about: readonly string[] }

export type NameSources = {
  readonly game: PlannerGameData
  readonly supports: SupportGems
  readonly bases: ItemBases
  readonly tree: Poe2CompactTree | null
  readonly effects: Effects
  readonly modifiers: () => Promise<readonly Known[]>
}

const MOST_FOUND = 15
/** Whole effects, but never a page of them: the free AIs have little room. */
const MOST_LETTERS = 7000

const MODIFIER =
  /^\t\["[^"\n]+"\] = \{ type = "(Prefix|Suffix)", affix = "[^"\n]*", ((?:"(?:[^"\\\n]|\\.)*", )+)statOrder = \{[^}]*\}, level = (\d+)/gm

/** The game's modifiers of rare items, one of each text with its values at the lowest and the highest
 *  level. */
export function modifiersIn(lua: string): readonly Known[] {
  const found = new Map<string, { first: string; last: string; type: string; levels: number[] }>()
  for (const [, type = '', lines = '', level = ''] of lua
    .replaceAll('\r\n', '\n')
    .matchAll(MODIFIER)) {
    const text = [...lines.matchAll(/"((?:[^"\\]|\\.)*)"/g)]
      .map(([, line = '']) => line.replaceAll('\\n', ' / '))
      .join(' / ')
    const key = text.replace(/\d+(?:\.\d+)?/g, '#').replace(/\(#-#\)/g, '#')
    const one = found.get(key) ?? { first: text, last: text, type, levels: [] }
    one.last = text
    one.levels.push(Number(level))
    found.set(key, one)
  }
  return [...found.values()].map(({ first, last, type, levels }) => ({
    name: last,
    about: [
      `${type}, item level ${Math.min(...levels)}${levels.length > 1 ? ` to ${Math.max(...levels)}` : ''}`,
      ...(first === last ? [] : [`lowest: ${first}`])
    ]
  }))
}

export function modifierReader(pobRoot: string): () => Promise<readonly Known[]> {
  let reading: Promise<readonly Known[]> | null = null
  return () => {
    reading ??= readFile(path.join(pobRoot, 'src', 'Data', 'ModItem.lua'), 'utf8')
      .then(modifiersIn)
      .catch((error: unknown) => {
        reading = null
        throw error
      })
    return reading
  }
}

/** Skill gems a player can use: the supports are apart. */
export const skillGems = ({ game, supports }: Pick<NameSources, 'game' | 'supports'>) =>
  [...new Map([...game.gems.values()].map((gem) => [gem.name, gem])).values()].filter(
    ({ name }) => !supports.has(name.toLowerCase())
  )

const ATTRIBUTES = { str: 'Strength', dex: 'Dexterity', int: 'Intelligence' } as const
type Asked = Readonly<Record<keyof typeof ATTRIBUTES, number>>
const each = (say: (id: keyof typeof ATTRIBUTES) => string | null): readonly string[] =>
  (['str', 'dex', 'int'] as const).flatMap((id) => say(id) ?? [])

/** Of the piece itself; zero and none are said, or the AI would fill them in from memory. */
const asksFor = (level: number, needs: Asked): string =>
  `asks: ${[
    level > 1 ? `level ${level}` : 'no minimum level',
    ...each((id) => (needs[id] > 0 ? `${needs[id]} ${ATTRIBUTES[id]}` : null))
  ].join(', ')}`

/** Path of Building's own rule for what a skill gem asks of an attribute. */
const attributeOfGem = (level: number, percent: number): number => {
  const asked = Math.round((5 + (level - 3) * 1.7) * (percent / 100) ** 0.9) + 4
  return percent === 0 || asked < 8 ? 0 : asked
}

function gemAsks(gem: PlannerGem): string {
  const from = gemUsableFrom(gem)
  const first = gemLevelAt(gem, from)
  const last = gemAsksLevel(gem.maxLevel)
  const at = (level: number): string =>
    each((id) => {
      const asked = attributeOfGem(level, gem.asks?.[id] ?? 0)
      return asked > 0 ? `${asked} ${ATTRIBUTES[id]}` : null
    }).join(' and ') || 'no attribute'
  return `asks: ${from > 1 ? `level ${from}` : 'no minimum level'} and ${at(from)} at gem level ${first}; level ${last} and ${at(last)} at gem level ${gem.maxLevel}`
}

const withoutTags = (line: string): string => line.replace(/\{[^{}]*\}/g, '')

function uniqueAsks(level: number | null | undefined, base: ItemBase | undefined): string {
  const own = typeof level === 'number' ? level : null
  if (!base) {
    return own === null ? 'asks: not informed' : `asks: level ${own}`
  }
  const asked = asksFor(Math.max(own ?? 0, base.level), base.needs)
  return own === null ? `${asked} (no level of its own: these are of its base)` : asked
}

/** With those the Abyssal Lich has in place of the Lich's. */
function pointsOfAll(tree: Poe2CompactTree | null): readonly Poe2TreeNode[] {
  return tree
    ? [
        ...Object.values(tree.nodes),
        ...Object.values(treeFor(tree, ABYSSAL_LICH).nodes).filter(({ id }) => differsByLich(id))
      ]
    : []
}

async function namesOf(kind: NameKind, sources: NameSources): Promise<readonly Known[]> {
  switch (kind) {
    case 'skill': {
      const words = await sources.effects.skillWords()
      return skillGems(sources).map((gem) => ({
        name: gem.name,
        about: [gemAsks(gem), words.get(gem.skillId) ?? 'effect: not informed']
      }))
    }
    case 'support': {
      const words = await sources.effects.skillWords()
      const asks = new Map([...sources.game.gems.values()].map((gem) => [gem.name, gem.asks]))
      return [...sources.supports.values()].map(({ name, skillId }) => ({
        name,
        about: [
          `attribute: ${each((id) => (asks.get(name)?.[id] ? ATTRIBUTES[id] : null)).join(', ') || 'not informed'}`,
          words.get(skillId) ?? 'effect: not informed'
        ]
      }))
    }
    case 'rune': {
      const uses = Map.groupBy(await sources.effects.runes(), ({ name }) => name)
      return [...uses].map(([name, all]) => ({
        name,
        about: [
          ...new Set(all.map(({ type }) => type)),
          ...all.map(
            ({ place, level, lines }) =>
              `in ${place} (${level > 1 ? `level ${level}` : 'no minimum level'}): ${lines.join(', ')}`
          )
        ]
      }))
    }
    case 'passive':
      return pointsOfAll(sources.tree)
        .filter((node) => node.kind === 'notable' || node.kind === 'keystone')
        .map(({ name, stats, kind: size, ascendancy }) => ({
          name,
          about: [ascendancy ? `${size} of ${ascendancy}` : size, ...stats]
        }))
    case 'base':
      return [...sources.bases.values()].map(
        ({ name, type, level, needs, has, runes, implicit }) => ({
          name,
          about: [
            type,
            asksFor(level, needs),
            ...has,
            ...(implicit ? [`always has: ${implicit}`] : []),
            ...(runes > 0 ? [`up to ${runes} runes`] : [])
          ]
        })
      )
    case 'unique':
      return [...sources.game.uniques.values()].map((unique) => ({
        name: unique.name,
        about: [
          unique.base,
          uniqueAsks(unique.level, sources.bases.get(unique.base)),
          ...[...unique.implicits, ...unique.explicits].map(withoutTags)
        ]
      }))
    case 'modifier':
      return sources.modifiers()
  }
}

/** How many letters to change to go from one to the other, as far as `most`. */
function distance(one: string, other: string, most: number): number {
  if (Math.abs(one.length - other.length) > most) {
    return most + 1
  }
  let row = Array.from({ length: other.length + 1 }, (_, at) => at)
  for (let i = 1; i <= one.length; i += 1) {
    const next = [i]
    for (let j = 1; j <= other.length; j += 1) {
      next.push(
        Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (one[i - 1] === other[j - 1] ? 0 : 1))
      )
    }
    row = next
  }
  return row[other.length]!
}

const wordsOf = (text: string): readonly string[] => text.toLowerCase().match(/[a-z0-9]+/g) ?? []

/** The names closest to a wrong one, for the AI to correct itself. */
export function closest(written: string, names: Iterable<string>, most = 5): readonly string[] {
  const wanted = written.toLowerCase()
  const words = wordsOf(written)
  const far = Math.max(2, Math.floor(wanted.length / 3))
  return [...new Set(names)]
    .map((name) => {
      const known = name.toLowerCase()
      const shared = words.filter((word) => word.length > 2 && known.includes(word)).length
      const letters = distance(wanted, known, far)
      return { name, score: letters <= far ? letters : shared > 0 ? far + 10 - shared : Infinity }
    })
    .filter(({ score }) => Number.isFinite(score))
    .toSorted((a, b) => a.score - b.score || a.name.localeCompare(b.name))
    .slice(0, most)
    .map(({ name }) => name)
}

export const orClosest = (written: string, names: Iterable<string>): string => {
  const found = closest(written, names)
  return found.length > 0
    ? ` Did you mean: ${found.join(', ')}?`
    : ' Look for it with find_names first.'
}

/** The exact name first, then names that begin with the text, that hold it, and effects that do. */
function rank({ name, about }: Known, text: string, words: readonly string[]): number {
  const known = name.toLowerCase()
  const all = [known, ...about].join(' ').toLowerCase()
  return known === text
    ? 0
    : known.startsWith(text)
      ? 1
      : words.every((word) => known.includes(word))
        ? 2
        : all.includes(text)
          ? 3
          : words.every((word) => all.includes(word))
            ? 4
            : Infinity
}

export async function findNames(args: unknown, sources: NameSources): Promise<string> {
  const fields = fieldsOf(args)
  const kind = NAME_KINDS.find((one) => one === fields.kind)
  if (!kind) {
    throw new ToolRefused(`"kind" must be one of: ${NAME_KINDS.join(', ')}.`)
  }
  const text = nameIn(fields.text, 'text').toLowerCase()
  const words = wordsOf(text)
  if (words.length === 0) {
    throw new ToolRefused('"text" needs at least one word in English.')
  }
  const names = await namesOf(kind, sources)
  const found = names
    .map((known) => ({ known, rank: rank(known, text, words) }))
    .filter(({ rank }) => Number.isFinite(rank))
    .toSorted((a, b) => a.rank - b.rank || a.known.name.localeCompare(b.known.name))
  if (found.length === 0) {
    const near = closest(
      text,
      names.map(({ name }) => name)
    )
    return `No ${kind} with "${text}".${near.length > 0 ? ` The closest: ${near.join(', ')}.` : ' Try other words in English.'}`
  }
  const lines = found
    .slice(0, MOST_FOUND)
    .map(({ known }) =>
      known.about.length > 0 ? `${known.name}: ${known.about.join('; ')}` : known.name
    )
  let letters = 0
  const shown = lines.filter((line, at) => {
    letters += line.length
    return at === 0 || letters <= MOST_LETTERS
  })
  return [
    found.length > shown.length
      ? `${found.length} found; the first ${shown.length}. Use more words to narrow it down.`
      : `${found.length} found.`,
    ...shown
  ].join('\n')
}
