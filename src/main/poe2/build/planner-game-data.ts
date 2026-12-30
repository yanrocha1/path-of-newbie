import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import type { Poe2TreeVersion } from '../../../shared/poe2/build'

/** The tree the planner file's ids are looked up in: the game's present one. */
export const PLANNER_TREE_VERSION: Poe2TreeVersion = '1_0'
const TREE_FOLDER = PLANNER_TREE_VERSION

export type PlannerNode = {
  readonly id: number
  readonly links: readonly number[]
  readonly isAttribute: boolean
  /** The name of the ascendancy it is of, or null for the tree everybody shares. */
  readonly ascendancy: string | null
}

export type PlannerClass = {
  readonly className: string
  readonly classInternalId: number
  /** Null for the class itself. */
  readonly ascendancy: string | null
  /** The ascendancy whose place in the tree it uses: its own, or the one it takes the place of. */
  readonly beginsAs?: string
}

export type PlannerGem = {
  readonly name: string
  readonly gameId: string
  readonly variantId: string
  readonly skillId: string
  readonly maxLevel: number
  /** The gem the game cuts it from; zero when it is cut from none. */
  readonly tier?: number
  /** Of each attribute, in percent of the most a gem asks. */
  readonly asks?: Readonly<Record<'str' | 'dex' | 'int', number>>
  /** Holds other skills. The game's build file does not take it. */
  readonly isMeta?: boolean
}

export type PlannerUnique = {
  readonly name: string
  readonly base: string
  /** The level its own entry asks. Null when it says none: the one of its base is what counts then. */
  readonly level?: number | null
  /** Its properties as Path of Building lists them today, with the ranges still open. */
  readonly implicits: readonly string[]
  readonly explicits: readonly string[]
}

/** What the ids of the game's build file mean, all from the lists that come with the engine. */
export type PlannerGameData = {
  readonly nodes: ReadonlyMap<string, PlannerNode>
  /** Where the points begin: the names of the classes, or of the ascendancy, that begin there. */
  readonly starts: ReadonlyMap<number, readonly string[]>
  /** By the game's id, such as "Witch3". */
  readonly ascendancies: ReadonlyMap<string, PlannerClass>
  readonly classes: ReadonlyMap<string, PlannerClass>
  /** By `gemKey` of the game's id, and of the older ones it had. */
  readonly gems: ReadonlyMap<string, PlannerGem>
  /** By lower-case name. */
  readonly uniques: ReadonlyMap<string, PlannerUnique>
}

const unix = (text: string): string => text.replaceAll('\r\n', '\n')

type TreeParts = Pick<PlannerGameData, 'nodes' | 'starts' | 'ascendancies' | 'classes'>

export function treePartsIn(lua: string): TreeParts {
  const text = unix(lua)
  const ascendancies = new Map<string, PlannerClass>()
  const classes = new Map<string, PlannerClass>()
  const classesAt = text.indexOf('\n\tclasses={\n')
  const classesText =
    classesAt === -1 ? '' : text.slice(classesAt, text.indexOf('\n\t},', classesAt))
  for (const [, body = ''] of classesText.matchAll(/^\t\t\[\d+\]=\{\n([\s\S]*?)^\t\t\}/gm)) {
    const className = /^\t\t\tname="([^"]+)"/m.exec(body)?.[1]
    const classInternalId = Number(/^\t\t\tintegerId=(\d+)/m.exec(body)?.[1])
    if (!className || !Number.isInteger(classInternalId)) {
      continue
    }
    const inside = [...body.matchAll(/^\t\t\t\t\[\d+\]=\{\n([\s\S]*?)^\t\t\t\t\}/gm)]
    for (const [, one = ''] of inside) {
      const internalId = /^\t\t\t\t\tinternalId="([^"]+)"/m.exec(one)?.[1]
      const ascendancy = /^\t\t\t\t\tname="([^"]+)"/m.exec(one)?.[1]
      if (internalId && ascendancy) {
        const beginsAs = /^\t\t\t\t\treplace="([^"]+)"/m.exec(one)?.[1] ?? ascendancy
        ascendancies.set(internalId, { className, classInternalId, ascendancy, beginsAs })
      }
    }
    // A class nobody can play yet has no ascendancy.
    if (inside.length > 0) {
      classes.set(className, { className, classInternalId, ascendancy: null })
    }
  }

  const found: (Omit<PlannerNode, 'links'> & { stringId: string | undefined })[] = []
  const links = new Map<number, Set<number>>()
  const starts = new Map<number, readonly string[]>()
  const link = (from: number, to: number): void => {
    links.set(from, (links.get(from) ?? new Set()).add(to))
  }
  const nodesAt = text.indexOf('\n\tnodes={\n')
  const nodesText = nodesAt === -1 ? '' : text.slice(nodesAt)
  for (const [, key = '', body = ''] of nodesText.matchAll(
    /^\t\t\[(\d+)\]=\{\n([\s\S]*?)^\t\t\}/gm
  )) {
    const id = Number(key)
    const ascendancy = /^\t\t\tascendancyName="([^"]+)"/m.exec(body)?.[1] ?? null
    found.push({
      id,
      ascendancy,
      stringId: /^\t\t\tstringId="([^"]+)"/m.exec(body)?.[1],
      isAttribute: /^\t\t\tisAttribute=true/m.test(body)
    })
    for (const [, other] of body.matchAll(/^\t\t\t\t\tid=(\d+)/gm)) {
      link(id, Number(other))
      link(Number(other), id)
    }
    if (/^\t\t\tisAscendancyStart=true/m.test(body)) {
      starts.set(id, ascendancy ? [ascendancy] : [])
    }
    const begins = /^\t\t\tclassesStart=\{\n([\s\S]*?)^\t\t\t\}/m.exec(body)?.[1]
    if (begins) {
      starts.set(
        id,
        [...begins.matchAll(/"([^"]+)"/g)].map(([, name = '']) => name)
      )
    }
  }
  const nodes = new Map<string, PlannerNode>()
  for (const { id, stringId, isAttribute, ascendancy } of found) {
    if (stringId) {
      nodes.set(stringId, { id, links: [...(links.get(id) ?? [])], isAttribute, ascendancy })
    }
  }
  return { nodes, starts, ascendancies, classes }
}

/** The game's own file writes the folder in three ways, and the letters' size is no difference. */
export const gemKey = (id: string): string =>
  id.toLowerCase().replace('/items/gem/', '/items/gems/')

export function gemsIn(lua: string): Map<string, PlannerGem> {
  const gems = new Map<string, PlannerGem>()
  const older = new Map<string, PlannerGem>()
  for (const [, listed = '', body = ''] of unix(lua).matchAll(
    /^\t\["([^"\n]+)"\] = \{\n([\s\S]*?)^\t\},?$/gm
  )) {
    const field = (name: string): string =>
      new RegExp(String.raw`^\t\t${name} = "([^"\n]*)"`, 'm').exec(body)?.[1] ?? ''
    const gem = {
      name: field('name'),
      gameId: field('gameId'),
      variantId: field('variantId'),
      skillId: field('grantedEffectId'),
      maxLevel: Number(/^\t\tnaturalMaxLevel = (\d+)/m.exec(body)?.[1] ?? 1),
      tier: Number(/^\t\tTier = (\d+)/m.exec(body)?.[1] ?? 0),
      asks: {
        str: Number(/^\t\treqStr = (\d+)/m.exec(body)?.[1] ?? 0),
        dex: Number(/^\t\treqDex = (\d+)/m.exec(body)?.[1] ?? 0),
        int: Number(/^\t\treqInt = (\d+)/m.exec(body)?.[1] ?? 0)
      },
      isMeta: /^\t\t\tmeta = true/m.test(body)
    }
    if (gem.name && gem.gameId) {
      const key = gemKey(gem.gameId)
      gems.set(key, gems.get(key) ?? gem)
      older.set(gemKey(listed), gem)
    }
  }
  // An older id may be another gem's present one, which wins.
  return new Map([...older, ...gems])
}

/** Lines about the item that are no property of it. */
const ABOUT =
  /^(?:Variant|Version|League|Source|Requires|LevelReq|Upgrade|Limited to|Radius|Sockets|Rune Sockets|Has Alt|Selected|Quality|Item Level|Unique ID|Crafted|Charm Slots|Spirit|Variant Group|Selected Variant Group)\b[^:]*:/i

const LEVEL_ASKED = /^(?:Requires Level|LevelReq:) (\d+)$/

/** One of Path of Building's uniques as it is today. A property that is only in one of its forms
 *  stays out, unless that form is today's: the file does not say which form the person has. */
function uniqueIn(entry: string): PlannerUnique | null {
  const [name = '', base = '', ...rest] = entry
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  if (!name || !base || ABOUT.test(base)) {
    return null
  }
  const forms = (kind: string): string[] =>
    rest.flatMap((line) =>
      line.startsWith(`${kind}:`) ? [line.slice(kind.length + 1).trim()] : []
    )
  const isNow = (line: string): boolean =>
    (['variant', 'version'] as const).every((kind) => {
      const said = new RegExp(`\\{${kind}:([\\d,]+)\\}`).exec(line)?.[1]?.split(',')
      const names = forms(kind === 'variant' ? 'Variant' : 'Version')
      return !said || (names.at(-1) === 'Current' && said.includes(String(names.length)))
    })
  const plain = (line: string): string => line.replace(/\{(?:variant|version):[\d,]+\}/g, '')
  const implicitsAt = rest.findIndex((line) => line.startsWith('Implicits:'))
  const count = implicitsAt === -1 ? 0 : Number.parseInt(rest[implicitsAt]!.slice(10), 10) || 0
  const lines = implicitsAt === -1 ? rest : rest.slice(implicitsAt + 1)
  const kept = (some: readonly string[]): string[] =>
    some.filter((line) => !ABOUT.test(line) && isNow(line)).map(plain)
  const level = rest
    .filter(isNow)
    .map((line) => LEVEL_ASKED.exec(plain(line))?.[1])
    .find(Boolean)
  return {
    name,
    base,
    level: level === undefined ? null : Number(level),
    implicits: kept(lines.slice(0, count)),
    explicits: kept(lines.slice(count)).filter((line) => !LEVEL_ASKED.test(line))
  }
}

export function uniquesIn(lua: string): PlannerUnique[] {
  return [...unix(lua).matchAll(/\[\[\n([\s\S]*?)\]\]/g)].flatMap(
    ([, entry = '']) => uniqueIn(entry) ?? []
  )
}

const readers = new Map<string, () => Promise<PlannerGameData>>()

/** Reads the lists once for the whole app, when somebody first needs them. */
export function plannerGameDataReader(pobRoot: string): () => Promise<PlannerGameData> {
  const reader = readers.get(pobRoot) ?? readerOf(pobRoot)
  readers.set(pobRoot, reader)
  return reader
}

function readerOf(pobRoot: string): () => Promise<PlannerGameData> {
  const src = path.join(pobRoot, 'src')
  const readAll = async (): Promise<PlannerGameData> => {
    const uniquesFolder = path.join(src, 'Data', 'Uniques')
    const names = (await readdir(uniquesFolder)).filter((name) => name.endsWith('.lua'))
    const [tree, gems, ...uniques] = await Promise.all(
      [
        path.join(src, 'TreeData', TREE_FOLDER, 'tree.lua'),
        path.join(src, 'Data', 'Gems.lua'),
        ...names.map((name) => path.join(uniquesFolder, name)),
        path.join(uniquesFolder, 'Special', 'New.lua')
      ].map((file) => readFile(file, 'utf8'))
    )
    const byName = new Map<string, PlannerUnique>()
    for (const unique of uniques.flatMap(uniquesIn)) {
      byName.set(unique.name.toLowerCase(), unique)
    }
    // Copied, because a name cut from a file keeps all of the file in memory: seven megabytes for the tree.
    return structuredClone({
      ...treePartsIn(tree ?? ''),
      gems: gemsIn(gems ?? ''),
      uniques: byName
    })
  }
  let reading: Promise<PlannerGameData> | null = null
  return () => {
    reading ??= readAll().catch((error: unknown) => {
      reading = null
      throw error
    })
    return reading
  }
}
