import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import portuguese from '../../item-language/data/portuguese.json'
import { STAT_LIST, STAT_TEXTS } from '../price-proof/trade-stat-texts.test-support'

const DATA = join(import.meta.dirname, '../../../../../resources/pob-engine/pob/src/Data')
const read = (name: string): string => readFileSync(join(DATA, name), 'utf8')
const strings = (lua: string): string[] =>
  [...lua.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(([, one]) => one.replaceAll('\\n', '\n'))

/** What is between the braces of `key = { … }`. */
function block(lua: string, key: string): string {
  const at = lua.indexOf(`${key} = {`)
  if (at === -1) {
    return ''
  }
  const from = lua.indexOf('{', at)
  let depth = 0
  for (let end = from; end < lua.length; end += 1) {
    depth += lua[end] === '{' ? 1 : lua[end] === '}' ? -1 : 0
    if (depth === 0) {
      return lua.slice(from + 1, end)
    }
  }
  return ''
}

export type ModFile = 'Item' | 'Jewel' | 'Flask' | 'Charm' | 'Corrupted' | 'Bloodmarked' | 'Veiled'
export type Mod = {
  readonly id: string
  readonly file: ModFile
  readonly type: string
  readonly affix: string
  /** As "(5-7)% increased Attack Speed", and the site's number of each. */
  readonly lines: readonly { readonly text: string; readonly stat: string }[]
  /** The same for all the tiers of one mod. */
  readonly family: string
  /** The game never puts two of one group on a piece. */
  readonly group: string
  readonly level: number
  readonly tags: readonly string[]
  readonly on: readonly (readonly [tag: string, weight: number])[]
}

const NUMBER = /-?\d+(?:\.\d+)?/g
export const RANGE = /\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g
export const shapeOf = (text: string): string =>
  text.replaceAll(RANGE, '#').replaceAll(NUMBER, '#').replaceAll('+#', '#').toLowerCase()

const HOLE = /\{(\d)(:\+)?\}/g
type Pair = readonly [said: string, english: string]
/** The game's own Portuguese of each line, by the English shape. Some come with a number that never
 *  changes, and only say that one line. */
const LINES_PT = new Map<string, Pair>()
const keyOf = (english: string): string => {
  const isWhole =
    (shapeOf(english.replaceAll(HOLE, '#')).match(/#/g)?.length ?? 0) ===
    (english.match(HOLE)?.length ?? 0)
  return isWhole ? shapeOf(english.replaceAll(HOLE, '#')) : english.replaceAll(HOLE, '#')
}
const pairOf = (text: string): Pair | undefined => LINES_PT.get(shapeOf(text)) ?? LINES_PT.get(text)
for (const [said, english] of portuguese.lines) {
  if (typeof said === 'string' && typeof english === 'string') {
    LINES_PT.set(keyOf(english), LINES_PT.get(keyOf(english)) ?? [said, english])
  }
}
/** From the lists the official site has in both languages: tablets, waystones and relics. */
export const addPortuguese = (pairs: readonly Pair[]): void =>
  pairs.forEach(([said, english]) => LINES_PT.set(keyOf(english), [said, english]))
export const hasPortuguese = (text: string): boolean => pairOf(text) !== undefined

/** The line in Portuguese, with each number as `shown` has it, in the order of the English one. */
export function inPortuguese(text: string, shown: readonly string[]): string {
  const [said, english] = pairOf(text) ?? [text, text]
  const order = [...english.matchAll(HOLE)].map(([, at]) => at)
  return said.replaceAll(HOLE, (_, at: string, plus?: string) => {
    const number = shown[order.indexOf(at)]
    return plus && !number.startsWith('-') ? `+${number}` : number
  })
}

const first = (one: unknown): string => (Array.isArray(one) ? first(one[0]) : String(one))
const all = (one: unknown): readonly string[] =>
  Array.isArray(one) ? one.flatMap(all) : [String(one)]
const back = (
  names: Readonly<Record<string, unknown>>,
  read: (one: unknown) => readonly string[] = (one) => [first(one)]
) => {
  const map = new Map<string, string>()
  Object.entries(names).forEach(([said, one]) =>
    read(one).forEach((english) => map.set(english, map.get(english) ?? said))
  )
  return map
}
export const NAMES_PT = {
  classes: back(portuguese.classes, all),
  bases: back(portuguese.bases),
  uniques: back(portuguese.uniques),
  affixes: back(portuguese.affixes, all),
  skills: back(portuguese.skills)
} as const

const FILES: readonly ModFile[] = [
  'Item',
  'Jewel',
  'Flask',
  'Charm',
  'Corrupted',
  'Bloodmarked',
  'Veiled'
]
function modsOf(file: ModFile): readonly Mod[] {
  return [...read(`Mod${file}.lua`).matchAll(/^\s*\["([^"]+)"\] = \{ (.*)\},?\s*$/gm)].flatMap(
    ([, id, body]): Mod[] => {
      const head = body
        .slice(0, body.indexOf('statOrder'))
        .replace(/^(?:type = "[^"]*", )?(?:affix = "[^"]*", )?/, '')
      const texts = strings(head)
      const hashes = [
        ...block(body, 'tradeHashes').matchAll(/\[(\d+)\] = \{ ((?:"(?:[^"\\]|\\.)*",? ?)+)\}/g)
      ]
      const lines = texts.map((text, at) => {
        const own = hashes.find(([, , said]) =>
          strings(said).some((one) => shapeOf(one) === shapeOf(text))
        )
        return { text, stat: `stat_${(own ?? hashes[Math.min(at, hashes.length - 1)])?.[1]}` }
      })
      // The site has to know it, the game's Portuguese too, and a number going both ways says no tier.
      const isUsable = lines.every(
        ({ text, stat }) =>
          STAT_TEXTS.has(`explicit.${stat}`) && hasPortuguese(text) && !/\(-|--/.test(text)
      )
      const weights = (block(body, 'weightVal').match(/\d+/g) ?? []).map(Number)
      return lines.length > 0 && isUsable
        ? [
            {
              id,
              file,
              type: /type = "(\w+)"/.exec(body)?.[1] ?? '',
              affix: /affix = "([^"]*)"/.exec(body)?.[1] ?? '',
              lines,
              family: texts.map(shapeOf).join(' / '),
              group: /group = "([^"]+)"/.exec(body)?.[1] ?? id,
              level: Number(/level = (\d+)/.exec(body)?.[1] ?? 0),
              tags: strings(block(body, 'modTags')),
              on: strings(block(body, 'weightKey')).map(
                (tag, at) => [tag, weights[at] ?? 0] as const
              )
            }
          ]
        : []
    }
  )
}
export const MODS: readonly Mod[] = FILES.flatMap(modsOf)
export const fits = ({ on }: Mod, tags: ReadonlySet<string>): boolean =>
  (on.find(([tag]) => tags.has(tag))?.[1] ?? 0) > 0

type Numbers = Readonly<Record<string, number>>
export type Base = {
  readonly name: string
  readonly file: string
  readonly type: string
  readonly sub: string
  readonly tags: ReadonlySet<string>
  readonly implicits: readonly string[]
  readonly weapon: Numbers
  readonly armour: Numbers
  readonly flask: Numbers
  readonly charm: Numbers
  readonly charmGives: readonly string[]
  readonly spirit: number
  readonly requires: Numbers
}
const numbersIn = (lua: string): Numbers =>
  Object.fromEntries(
    [...lua.matchAll(/(\w+) = ([\d.]+)/g)].map(([, name, value]) => [name, Number(value)])
  )
export const BASES: readonly Base[] = readdirSync(join(DATA, 'Bases'))
  .filter((name) => name.endsWith('.lua'))
  .toSorted()
  .flatMap((name) =>
    [...read(`Bases/${name}`).matchAll(/itemBases\["[^"]*"\] = \{\n([\s\S]*?)\n\}/g)].map(
      ([, lua]) => {
        const said = (key: string): string =>
          new RegExp(`\\b${key} = "([^"]*)"`).exec(lua)?.[1] ?? ''
        return {
          name: said('name'),
          file: name.slice(0, -4),
          type: said('type'),
          sub: said('subType'),
          tags: new Set([...block(lua, 'tags').matchAll(/(\w+) = true/g)].map(([, tag]) => tag)),
          implicits: said('implicit').split('\\n').filter(Boolean),
          weapon: numbersIn(block(lua, 'weapon')),
          armour: numbersIn(block(lua, 'armour')),
          flask: numbersIn(block(lua, 'flask')),
          charm: numbersIn(block(lua, 'charm')),
          charmGives: strings(block(lua, 'charm')),
          spirit: Number(/spirit = (\d+)/.exec(lua)?.[1] ?? 0),
          requires: numbersIn(block(lua, 'req')),
          // Which of its skills it came with is no longer in the text.
          isHidden: lua.includes('hidden = true') || lua.includes('{variant')
        }
      }
    )
  )
  // Those have a price of their own rules, or cannot be sold. And of some the app has no Portuguese name.
  .filter(
    ({ name, tags, isHidden }) =>
      !isHidden &&
      !tags.has('not_for_sale') &&
      !/^Runeforged|^Runemastered/.test(name) &&
      NAMES_PT.bases.has(name)
  )

export type Unique = {
  readonly name: string
  readonly base: string
  readonly level: number
  readonly lines: readonly {
    readonly text: string
    readonly tags: readonly string[]
    readonly stat: string
  }[]
}
const EXPLICIT = Map.groupBy(
  STAT_LIST.filter(([id]) => id.startsWith('explicit.')),
  ([, said]) => shapeOf(said.replace(/ \(Local\)$/, ''))
)
const statOfUnique = (text: string, isLocal: boolean): string | null => {
  const same = EXPLICIT.get(shapeOf(text)) ?? []
  const own = same.find(([, said]) => said.endsWith('(Local)') === isLocal) ?? same[0]
  return own ? own[0].slice('explicit.'.length) : null
}
/** Only the ones with one version, and of which every line is known in both languages. */
export const UNIQUES: readonly Unique[] = readdirSync(join(DATA, 'Uniques'))
  .filter((name) => name.endsWith('.lua'))
  .toSorted()
  .flatMap((file) =>
    [...read(`Uniques/${file}`).matchAll(/\[\[\n([\s\S]*?)\]\]/g)].flatMap(([, said]): Unique[] => {
      if (/^Variant:|\{variant/m.test(said)) {
        return []
      }
      const [name, base, ...rest] = said.trim().split('\n')
      const kind = BASES.find((one) => one.name === base)
      const many = Number(/^Implicits: (\d+)/m.exec(said)?.[1] ?? 0)
      const at = rest.findIndex((line) => line.startsWith('Implicits:'))
      const own = (at === -1 ? rest : rest.slice(at + 1 + many)).filter(
        (line) =>
          !/^(?:League|Requires|Source|Limited|LevelReq|Upgrade|Radius|Unreleased)/.test(line)
      )
      const isLocal =
        kind !== undefined && ('PhysicalMax' in kind.weapon || Object.keys(kind.armour).length > 0)
      const lines = own.flatMap((line) => {
        const text = line.replaceAll(/\{[^}]*\}/g, '')
        const stat = statOfUnique(text, isLocal)
        return stat && hasPortuguese(text) && !/\(-|--/.test(text)
          ? [{ text, stat, tags: /\{tags:([^}]*)\}/.exec(line)?.[1].split(',') ?? [] }]
          : []
      })
      return kind && lines.length === own.length && lines.some(({ text }) => /\(\d/.test(text))
        ? [{ name, base, lines, level: Number(/Requires Level (\d+)/.exec(said)?.[1] ?? 0) }]
        : []
    })
  )
