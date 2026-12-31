import { fields, orNull, words, wordsOrNull } from './fields'

/** The next step of the campaign, in the title when there is no point to spend. Written by the app, so
 *  a name that spoilers hide never reaches another window. */
export type PlayingRoad = {
  readonly id: string
  readonly eyebrow: string
  readonly name: string
  readonly note: string | null
  /** A point to take only if one is left, said under it, with the no to it. */
  readonly spare: { readonly id: string; readonly line: string; readonly did: string } | null
  /** Its place is known and not shown. */
  readonly hides: boolean
  /** The word of its button. */
  readonly did: string
}

const NAME = 80
const LINE = 320
const LONGEST_ID = 200

export const isRoadId = (id: unknown): id is string =>
  typeof id === 'string' && id.length > 0 && id.length <= LONGEST_ID

function readSpare(raw: unknown): PlayingRoad['spare'] {
  const from = fields(raw, 'point')
  return isRoadId(from.id)
    ? { id: from.id, line: words(from.line, LINE), did: words(from.did, NAME) }
    : null
}

export function readRoad(raw: unknown): PlayingRoad | null {
  const from = fields(raw, 'step')
  return isRoadId(from.id)
    ? {
        id: from.id,
        eyebrow: words(from.eyebrow, NAME),
        name: words(from.name, NAME),
        note: wordsOrNull(from.note, LINE),
        spare: orNull(from.spare, readSpare),
        hides: from.hides === true,
        did: words(from.did, NAME)
      }
    : null
}
