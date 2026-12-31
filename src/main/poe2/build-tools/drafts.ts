import { BoundedMap } from '../../../shared/collections/bounded-map'
import type { NumbersOf } from '../../../shared/poe2/paths'
import type { Stage } from './at-level'
import type { BuildChange } from './read-changes'
import type { Poe2Build } from '../../../shared/poe2/build'

/** One change made, by the names of the game. `place`: of an item, or the skill of a support. */
export type MadeChange = {
  readonly kind: BuildChange['kind']
  readonly place?: string
  readonly out?: string
  readonly in?: string
  readonly value?: number
}

/** A build the AI works on. Nothing of it is on the disk: only the person's click keeps one. */
export type Draft = {
  readonly key: string
  readonly of: NumbersOf
  readonly name: string
  readonly xml: string
  readonly build: Poe2Build
  /** All that was changed since the build it began from. */
  readonly made: readonly MadeChange[]
  /** What the AI has to say with the numbers. */
  readonly notes: readonly string[]
  /** Of the person: nobody told the app how far they are in the campaign, and the resistances lean on
   *  it. */
  readonly isPenaltyUnknown?: boolean
  /** Every bonus of the campaign that gives Spirit is known, as taken or not. */
  readonly knowsSpirit?: boolean
  /** The build it began from, before any change. */
  readonly origin?: Origin
  /** The stage the file was saved with, while another one is in use to be measured. */
  readonly saved?: Stage
}

export type Origin = Pick<
  Draft,
  'of' | 'name' | 'xml' | 'build' | 'isPenaltyUnknown' | 'knowsSpirit'
>

const MOST_DRAFTS = 60
const MOST_BYTES = 32 * 1024 * 1024

/** The drafts of every conversation, the oldest leaving first. */
export class Drafts {
  private last = 0
  private readonly all = new BoundedMap<string, Draft>({
    maxEntries: MOST_DRAFTS,
    maxBytes: MOST_BYTES,
    // The read build is about as big as its text.
    sizeOf: ({ xml, origin }) => (xml.length + (origin?.xml.length ?? 0)) * 2
  })

  add(sessionId: string, draft: Omit<Draft, 'key'>): Draft {
    this.last += 1
    const kept = { ...draft, key: `draft-${this.last}` }
    this.all.set(`${sessionId} ${kept.key}`, kept)
    return kept
  }

  /** Only of the same conversation. */
  get(sessionId: string, key: string): Draft | null {
    return this.all.get(`${sessionId} ${key}`) ?? null
  }
}
