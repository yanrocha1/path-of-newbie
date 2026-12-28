import type { AtlasPackage } from '../../../shared/poe2/atlas'
import type { AtlasHeard } from '../../../shared/poe2/live'
import { readLogLines, type LogEvent } from './log-lines'
import { keyOf } from './log-overlap'
import { readUpTo, type LogPlace } from './log-tail'
import type { Rebuilt } from './rebuilt'

// The points of the Atlas the game wrote as taken or given back. They are kept apart from the events:
// an Atlas is of an account and a league, so they say nothing of who is played.

export type AtlasLine = Extract<LogEvent, { kind: 'point' }>

/** Every point of the Atlas by the game's own id for it. */
export type AtlasIds = {
  /** Changes with the ids: what an older app did not know as a point is looked for again. */
  readonly version: string
  readonly byLogId: ReadonlyMap<string, { readonly tree: string; readonly point: number }>
}

export type KeptAtlasLines = { readonly version: string; readonly lines: readonly AtlasLine[] }

/** Null for an Atlas that does not say how the log calls its points, such as one of the person's own. */
export function atlasIdsOf({ version, trees }: AtlasPackage): AtlasIds | null {
  const byLogId = new Map(
    trees.flatMap(({ id: tree, nodes }) =>
      Object.values(nodes).flatMap(({ log, id: point }) =>
        log === undefined ? [] : [[log, { tree, point }] as const]
      )
    )
  )
  return byLogId.size > 0 ? { version: `${version}/${byLogId.size}`, byLogId } : null
}

/** Looks for them once: a person's own Atlas may not have them, and its file is read whole. Undefined is
 *  a file that did not open, which is tried again. */
export function idsOnce(
  load: () => Promise<AtlasIds | null | undefined>
): () => Promise<AtlasIds | null> {
  let ids: AtlasIds | null | undefined
  return async () => {
    if (ids === undefined) {
      ids = await load()
    }
    return ids ?? null
  }
}

/** Many times what a person moves in a league. */
const MOST_LINES = 5000

/** What the log said before the app followed these points, up to where it was read. Null when it was
 *  stopped in the middle. */
async function linesBefore(
  log: string,
  place: LogPlace,
  { byLogId }: AtlasIds,
  isWanted: () => boolean
): Promise<readonly AtlasLine[] | null> {
  const found: AtlasLine[] = []
  for await (const text of readUpTo(log, place)) {
    if (!isWanted()) {
      return null
    }
    // Nobody's name is of use here.
    for (const line of readLogLines(text, () => '')) {
      if (line.kind === 'point' && byLogId.has(line.id)) {
        found.push(line)
      }
    }
  }
  return found
}

/** The lines known before anything new is read. Null as above. */
export async function atlasLinesKept(
  kept: { readonly atlas?: KeptAtlasLines; readonly place: LogPlace | null },
  log: string | null,
  ids: AtlasIds | null,
  isWanted: () => boolean
): Promise<readonly AtlasLine[] | null> {
  const had = kept.atlas?.lines ?? []
  if (!ids || !log || !kept.place || kept.atlas?.version === ids.version) {
    return had
  }
  const found = await linesBefore(log, kept.place, ids, isWanted)
  if (!found) {
    return null
  }
  const known = new Set(had.map(keyOf))
  const news = found.filter((line) => !known.has(keyOf(line)))
  // Stable: lines of the same second stay as the log has them.
  return news.length > 0
    ? [...had, ...news].toSorted((a, b) => (a.at < b.at ? -1 : Number(a.at > b.at)))
    : had
}

/** Without ids the new lines were not looked for, so the version goes: they are, the next time. */
export function atlasToKeep(
  before: KeptAtlasLines | undefined,
  lines: readonly AtlasLine[],
  ids: AtlasIds | null
): KeptAtlasLines | undefined {
  const version = ids?.version ?? ''
  if (!before && !ids) {
    return undefined
  }
  return before?.version === version && before.lines === lines
    ? before
    : { version, lines: lines.slice(-MOST_LINES) }
}

const isLine = (raw: unknown): boolean =>
  typeof raw === 'object' &&
  raw !== null &&
  'kind' in raw &&
  raw.kind === 'point' &&
  'at' in raw &&
  typeof raw.at === 'string' &&
  'id' in raw &&
  typeof raw.id === 'string' &&
  'taken' in raw &&
  typeof raw.taken === 'boolean'

export const isKeptAtlasLines = (raw: unknown): raw is KeptAtlasLines =>
  typeof raw === 'object' &&
  raw !== null &&
  'version' in raw &&
  typeof raw.version === 'string' &&
  'lines' in raw &&
  Array.isArray(raw.lines) &&
  raw.lines.every(isLine)

/** The last time each one took each point, and the last they gave it back, in the order of the log:
 *  two who took the same one with nobody giving it back are of different leagues. */
export function atlasHeard(
  { atlas }: Pick<Rebuilt, 'atlas'>,
  ids: AtlasIds
): readonly AtlasHeard[] {
  const last = new Map<string, AtlasHeard>()
  for (const { line, who } of atlas) {
    const known = ids.byLogId.get(line.id)
    if (known) {
      const key = `${who} ${line.id} ${line.taken}`
      last.delete(key)
      last.set(key, { who, ...known, taken: line.taken, at: line.at })
    }
  }
  return [...last.values()]
}
