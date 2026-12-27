import type { FilterTrouble, NeverSinkAsked } from '../../../shared/poe2/session-help'
import type { BaseList } from '../session-help/base-list'
import type { FilterFolder } from '../session-help/filter-folder'
import { ownBlocksIn, type LeftBehind, type OwnBlocks } from './own-blocks'
import { isLevel, type NeverSinkSource } from './source'
import { neverSinkIn } from './whole-filter'

export type NeverSinkWish =
  | { readonly to: 'newest' }
  | { readonly to: 'back' }
  /** By the name the person gives it; null for the one under the app's now. */
  | { readonly to: 'carry'; readonly from: string | null }

export type Renewed =
  | {
      readonly is: 'done' | 'waiting'
      /** What it was, for the line in the conversation. */
      readonly what?: NeverSinkAsked
      /** Of the person's own: what went along, what did not, and the name of the new file. */
      readonly carried?: { readonly sure: number; readonly left: readonly LeftBehind[] }
      readonly file?: string
    }
  | { readonly is: 'nothing' | 'not-gotten' | 'no-such-filter' | 'not-never-sink' | FilterTrouble }
  | { readonly is: 'none-sure'; readonly left: readonly LeftBehind[] }

export type Carrying = {
  readonly id: string
  readonly name: string
  readonly version: string
  readonly place: number
  readonly own: OwnBlocks
}
/** What of a filter of the person's would go to the last version. */
export async function whatCarries(
  of: {
    readonly source: NeverSinkSource
    readonly files: FilterFolder
    readonly bases: () => Promise<BaseList>
    readonly base: () => string
    /** Brings a version here when it is not yet. */
    readonly get: (version: string) => Promise<boolean>
  },
  from: string | null
): Promise<Carrying | Renewed> {
  const { source, files } = of
  const { newest, version: kept } = source.memory()
  const version = newest ?? kept
  const all = (await files.look())?.bases.filter(({ id }) => !isLevel(id)) ?? []
  const said = from
    ?.trim()
    .toLowerCase()
    .replace(/\.filter$/, '')
  const one = all.find(({ id, name }) =>
    said === undefined ? id === of.base() : name.toLowerCase() === said
  )
  const text = one ? await files.read(one.id) : null
  if (!one || text === null) {
    return { is: 'no-such-filter' }
  }
  const theirs = neverSinkIn(text, one.name)
  if (!theirs) {
    return { is: 'not-never-sink' }
  }
  if (!version) {
    return { is: 'nothing' }
  }
  if (!(await of.get(version))) {
    return { is: 'not-gotten' }
  }
  const place = theirs.place ?? 0
  const own = ownBlocksIn(text, (await source.raw(version, place)) ?? '', await of.bases())
  if (!own) {
    return { is: 'not-never-sink' }
  }
  return own.sure.length === 0
    ? { is: 'none-sure', left: own.left }
    : { id: one.id, name: one.name, version, place, own }
}
