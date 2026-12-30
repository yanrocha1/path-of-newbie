import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { POE2_TREE_VERSIONS } from '../../../shared/poe2/build'
import { classNameId, type ClassNameId } from '../../../shared/poe2/class-names'
import type { SetId } from '../../../shared/poe2/live/weapon-sets'

/** The tree of the game as it is now, the only one its log can speak of. */
export const LIVE_TREE_VERSION = POE2_TREE_VERSIONS.at(-1) ?? '1_0'

export type PassivePoint = {
  readonly id: number
  /** The points a step away, the class's start among them. */
  readonly near: ReadonlySet<number>
  /** Set in the points of an ascendancy. */
  readonly ascendancy: ClassNameId | null
  /** "+5 to any attribute": the game writes it as taken again when the person changes which. */
  readonly isAttribute: boolean
  /** Where an ascendancy begins: nobody spends a point on it. */
  readonly isAscendancyStart: boolean
  /** A bonus of the campaign: nobody spends a point on it either. */
  readonly isReward: boolean
  /** The game puts it in every set of weapons. */
  readonly isOfAll: boolean
  /** A jewel goes in it. */
  readonly isSocket: boolean
}

export type PassivePoints = {
  /** By the id the game's log uses. */
  readonly byLogId: ReadonlyMap<string, PassivePoint>
  readonly byId: ReadonlyMap<number, PassivePoint>
  /** Where each class begins; two classes share each place. */
  readonly startOf: ReadonlyMap<ClassNameId, number>
  /** Only with a build that has points of one set of weapons: in which it wants each one. */
  readonly setOf?: (id: number) => SetId | 'both'
}

const NODE = /\n\t\t\[(\d+)\]=\{\n([\s\S]*?)\n\t\t\}/g
const field = (node: string, name: string): string | null =>
  new RegExp(`(?:^|\\n)\\t\\t\\t${name}="([^"\\n]*)"`).exec(node)?.[1] ?? null
const listed = (node: string, name: string): string =>
  new RegExp(`(?:^|\\n)\\t\\t\\t${name}=\\{\\n([\\s\\S]*?)\\n\\t\\t\\t\\}`).exec(node)?.[1] ?? ''

/** Reads only what is needed out of the engine's own copy of the tree. */
export function readPassivePoints(source: string): PassivePoints {
  const lua = source.replaceAll('\r\n', '\n')
  const from = lua.indexOf('\n\tnodes={')
  const byLogId = new Map<string, PassivePoint>()
  const byId = new Map<number, PassivePoint>()
  const startOf = new Map<ClassNameId, number>()
  const links: [number, number][] = []
  const near = new Map<number, Set<number>>()
  for (const [, key, node = ''] of (from === -1 ? '' : lua.slice(from)).matchAll(NODE)) {
    const id = Number(key)
    const logId = field(node, 'stringId')
    const around = new Set<number>()
    near.set(id, around)
    const point: PassivePoint = {
      id,
      near: around,
      ascendancy: classNameId(field(node, 'ascendancyName')),
      isAttribute: node.includes('"+5 to any Attribute"'),
      isAscendancyStart: node.includes('\n\t\t\tisAscendancyStart=true'),
      isReward: logId?.startsWith('QuestFlagReward') === true,
      isOfAll: /\n\t\t\tis(?:Keystone|JewelSocket)=true/.test(node),
      isSocket: node.includes('\n\t\t\tisJewelSocket=true')
    }
    byId.set(id, point)
    if (logId) {
      byLogId.set(logId, point)
    }
    for (const [, to] of listed(node, 'connections').matchAll(/\bid=(\d+)/g)) {
      links.push([id, Number(to)])
    }
    for (const [, name = ''] of listed(node, 'classesStart').matchAll(/"([^"]+)"/g)) {
      const className = classNameId(name)
      if (className) {
        startOf.set(className, id)
      }
    }
  }
  for (const [a, b] of links) {
    near.get(a)?.add(b)
    near.get(b)?.add(a)
  }
  if (byLogId.size === 0 || startOf.size === 0) {
    throw new Error('the passive tree could not be read')
  }
  return { byLogId, byId, startOf }
}

const loaded = new Map<string, Promise<PassivePoints>>()

/** Read once for the whole app; after a failure, again for whoever asks next. */
export function loadPassivePoints(pobRoot: string): Promise<PassivePoints> {
  const known = loaded.get(pobRoot)
  if (known) {
    return known
  }
  const file = path.join(pobRoot, 'src', 'TreeData', LIVE_TREE_VERSION, 'tree.lua')
  const loading = readFile(file, 'utf8').then(
    // Copied, because a name cut from the file would keep all of its text in memory.
    (lua) => structuredClone(readPassivePoints(lua))
  )
  loaded.set(pobRoot, loading)
  loading.catch(() => loaded.delete(pobRoot))
  return loading
}
