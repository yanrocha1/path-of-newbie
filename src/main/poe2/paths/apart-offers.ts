import { randomUUID } from 'node:crypto'
import { deflateSync } from 'node:zlib'
import { BoundedMap } from '../../../shared/collections/bounded-map'
import { toPoe2BuildErrorCode, type Poe2Build } from '../../../shared/poe2/build'
import {
  pathChanges,
  type OfferedPath,
  type PathDone,
  type PathNumbers
} from '../../../shared/poe2/paths'
import type { ReadBuild } from '../build/build-files'
import type { Poe2BuildStore } from '../build/build-store'

export type ApartOffer = ReadBuild & {
  readonly name: string
  /** What it began from; null for one made from nothing. */
  readonly from: Poe2Build | null
  readonly before: PathNumbers | null
  readonly after: PathNumbers | null
}
type Offered = ApartOffer & {
  readonly at: string
  /** Its id in My builds, while it is there. */
  kept: string | null
}

type Keeping = Pick<Poe2BuildStore, 'openKept' | 'remove'> & {
  readonly made: Pick<Poe2BuildStore['made'], 'keepBeside'>
}

/** Path of Building's own way to write a build in a line. */
export const pobCode = (xml: string): string =>
  deflateSync(Buffer.from(xml, 'utf8'), { level: 9 })
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')

const refused = (reason: Extract<PathDone, { ok: false }>['reason']): PathDone => ({
  ok: false,
  reason
})

/** The offered builds that are no path of the one on the screens. The person's click keeps one beside
 *  the others, and a second click takes that very one back: no other build is ever touched. */
export class ApartOffers {
  private turn: Promise<unknown> = Promise.resolve()
  private readonly all = new BoundedMap<string, Offered>({
    maxEntries: 40,
    maxBytes: 32 * 1024 * 1024,
    sizeOf: ({ xml }) => xml.length * 2
  })

  constructor(private readonly store: Keeping) {}

  add(offer: ApartOffer): string {
    const id = randomUUID()
    this.all.set(id, { ...offer, at: new Date().toISOString(), kept: null })
    return id
  }

  has(id: string): boolean {
    return this.all.get(id) !== undefined
  }

  get(id: string): OfferedPath | null {
    const one = this.all.get(id)
    if (!one) {
      return null
    }
    const { build, from, name, at, before, after, kept } = one
    const { className, ascendancy, level } = build.character
    return {
      path: {
        id,
        kind: 'path',
        name,
        at,
        since: null,
        changes: from ? pathChanges(from, build) : { list: [], moreStages: 0 },
        current: false
      },
      apart: { className, ascendancy: ascendancy === 'None' ? null : ascendancy, level },
      kept: kept !== null,
      before,
      after,
      isHere: true,
      isOld: false
    }
  }

  /** The cards go; what the person kept is one of their builds now. */
  forget(): void {
    this.all.clear()
  }

  xmlOf(id: string): string | null {
    return this.all.get(id)?.xml ?? null
  }

  keep(id: string): Promise<PathDone> {
    return this.once(id, async (one) => {
      if (one.kept !== null) {
        return { ok: true }
      }
      const importedAt = new Date().toISOString()
      try {
        one.kept = await this.store.made.keepBeside(
          { build: { ...one.build, source: { kind: 'code', importedAt } }, xml: one.xml },
          one.name
        )
        return { ok: true }
      } catch (error) {
        return refused(toPoe2BuildErrorCode(error) === 'too-many' ? 'too-many' : 'not-saved')
      }
    })
  }

  undo(id: string): Promise<PathDone> {
    return this.once(id, async (one) => {
      if (one.kept === null) {
        return { ok: true }
      }
      const saved = await this.store.openKept(one.kept)
      if (saved && saved.xml !== one.xml) {
        return refused('changed-since')
      }
      try {
        // Already taken out of the list by hand: there is nothing left to undo.
        await (saved ? this.store.remove(one.kept) : undefined)
      } catch (error) {
        console.error('[poe2] the kept build was not taken back', error)
        return refused('not-saved')
      }
      one.kept = null
      return { ok: true }
    })
  }

  /** One click at a time: two in a row never keep it twice. */
  private once(id: string, click: (one: Offered) => Promise<PathDone>): Promise<PathDone> {
    const next = this.turn.then(() => {
      const one = this.all.get(id)
      return one ? click(one) : refused('gone')
    })
    this.turn = next.catch(() => undefined)
    return next
  }
}
