import { NEVER_SINK, NEVER_SINK_PAGE } from '../../../shared/poe2/session-help'
import type { FilterFolder } from '../session-help/filter-folder'
import { neverHiding, type WorthToday } from './never-hidden'
import { NEW_MEMORY, type Level, type NeverSinkMemory, type NeverSinkShelf } from './shelf'
import type { NeverSinkSite } from './site'
import { isFree, isWholeFilter } from './whole-filter'

const DAY_MS = 24 * 60 * 60_000

/** The same id in every version, so that a newer one takes the place of the last. */
export const idOfLevel = (place: number): string => `${NEVER_SINK}/${place}`
const placeOfId = (id: string): number | null => {
  const [, place] = new RegExp(`^${NEVER_SINK}/(\\d)$`).exec(id) ?? []
  return place === undefined ? null : Number(place)
}
export const isLevel = (id: string): boolean => placeOfId(id) !== null

/** Whose it is and by which licence, on top of every file made from it. */
export const creditsOf = (version: string, licence: string | null): string =>
  [
    `# ${NEVER_SINK}'s filter ${version}, by ${NEVER_SINK}: ${NEVER_SINK_PAGE}`,
    '# Under the MIT License. The Path of Newbie app only added blocks marked "path-of-newbie".',
    ...(licence ?? '').split(/\r?\n/).map((line) => `# ${line}`.trimEnd())
  ]
    .join('\r\n')
    .replace(/(?:\r\n#)+$/, '')

/** NeverSink's filter as the app has it: which is the last one, and the levels of the one in use. */
export function neverSinkSource(of: {
  readonly shelf: NeverSinkShelf
  /** Null in a copy that may ask nobody. */
  readonly site: NeverSinkSite | null
  readonly worth: () => Promise<WorthToday>
  readonly clock?: () => number
}) {
  const { shelf, site, worth, clock = Date.now } = of
  let memory: NeverSinkMemory = NEW_MEMORY
  let levels: readonly Level[] = []
  let getting: Promise<boolean> | null = null

  async function look(): Promise<void> {
    levels = memory.version ? ((await shelf.index(memory.version))?.levels ?? []) : []
  }
  let saving: Promise<void> = Promise.resolve()
  /** One at a time: the question of the day and a press may come together. */
  function remember(change: Partial<NeverSinkMemory>): Promise<void> {
    const saved = saving.then(async () => {
      const next = { ...memory, ...change }
      if (JSON.stringify(next) !== JSON.stringify(memory)) {
        await shelf.save(next)
        memory = next
        await look()
      }
    })
    saving = saved.catch(() => {})
    return saved
  }
  const isWhole = async (version: string): Promise<boolean> => (await shelf.index(version)) !== null

  /** What may go under the app's filter: with its credits, and hiding nothing of value. */
  async function text(version: string, place: number): Promise<string | null> {
    const raw = await shelf.read(version, place)
    return raw === null
      ? null
      : `${creditsOf(version, (await shelf.index(version))?.licence ?? null)}\r\n\r\n${neverHiding(raw, await worth())}`
  }

  async function bring(version: string): Promise<boolean> {
    if (await isWhole(version)) {
      return true
    }
    try {
      const gotten = await site?.get(version, new AbortController().signal)
      if (
        !gotten ||
        (gotten.licence !== null && !isFree(gotten.licence)) ||
        !gotten.filters.every((one) => isWholeFilter(one.text, one.place))
      ) {
        return false
      }
      await shelf.keep(gotten)
      return true
    } catch (error) {
      console.warn('[poe2] the new NeverSink filter did not come', (error as Error).name)
      return false
    }
  }

  return {
    async load(): Promise<void> {
      memory = await shelf.remember()
      await look()
    },
    memory: (): NeverSinkMemory => memory,
    remember,
    /** Whether the version the levels stand for is here, whole. */
    isHere: (): boolean => levels.length > 0,
    text,
    raw: shelf.read,
    has: isWhole,
    /** One at a time, however many ask for it. */
    get(version: string): Promise<boolean> {
      getting ??= bring(version).finally(() => {
        getting = null
      })
      return getting
    },
    /** At most once a day, also when it fails: then another day will do. */
    async askIfDue(): Promise<void> {
      const { askedAt } = memory
      if (!site || (askedAt !== null && askedAt <= clock() && clock() - askedAt < DAY_MS)) {
        return
      }
      try {
        // Kept before the question. If that cannot be, nobody is asked: it could go on every hour.
        await remember({ askedAt: clock() })
        await remember({ newest: await site.newest(new AbortController().signal) })
      } catch {
        // Quiet: nothing the person has to do.
      }
    },
    tidy: (): Promise<void> =>
      shelf.tidy([
        memory.version,
        memory.newest,
        memory.before?.version ?? null,
        memory.byAi?.was.version ?? null
      ]),
    keepBefore: shelf.keepBefore,
    readBefore: shelf.readBefore,
    dropBefore: shelf.dropBefore,
    /** The person's filters and, beside them, the levels kept here. */
    over: (files: FilterFolder): FilterFolder => ({
      ...files,
      async look() {
        const there = await files.look()
        return (
          there && {
            ...there,
            bases: [
              ...there.bases,
              ...levels.map(({ place, name }) => ({
                id: idOfLevel(place),
                name: `${NEVER_SINK} ${memory.version} · ${name}`
              }))
            ]
          }
        )
      },
      async read(id) {
        const place = placeOfId(id)
        return place === null
          ? files.read(id)
          : memory.version && (await text(memory.version, place))
      }
    })
  }
}
export type NeverSinkSource = ReturnType<typeof neverSinkSource>
