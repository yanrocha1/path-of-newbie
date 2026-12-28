import { withNotes, type CampaignSigns } from './campaign-signs'
import type { LiveMemory } from './live-memory'
import { beginningOf, readLogNotes, type LogNote } from './log-notes'
import { readNextLines, type LogPlace } from './log-tail'

const NO_SIGNS: CampaignSigns = { isWhole: true, upTo: null, area: null, list: [] }

/** What was read of the log just now. */
export type NotesRead = {
  readonly notes: readonly LogNote[]
  /** The first line there was, when it was read from its beginning. */
  readonly from: string | null
  readonly place: LogPlace | null
}

/** From the beginning up to where the rest was read: what an older version of the app passed over. */
async function readAgain(log: string, upTo: number, isWanted: () => boolean): Promise<NotesRead> {
  const notes: LogNote[] = []
  let from: string | null = null
  let place: LogPlace | null = null
  while (isWanted() && (place?.offset ?? 0) < upTo) {
    const piece = await readNextLines(log, place)
    // Another file from here on: the next look reads that one.
    if (!piece || piece.isNewFile) {
      break
    }
    from ??= beginningOf(piece.text)
    place = piece.place
    notes.push(...readLogNotes(piece.text))
  }
  return { notes, from, place }
}

/** The signs of the campaign known now; the very same as kept when nothing came. */
export async function signsAfter(
  kept: LiveMemory,
  log: string,
  read: NotesRead,
  isWanted: () => boolean
): Promise<CampaignSigns | undefined> {
  const upTo = read.place?.offset ?? null
  const isBehind = kept.place !== null && kept.signs?.upTo !== kept.place.offset && upTo !== null
  const { notes, from } = isBehind ? await readAgain(log, upTo, isWanted) : read
  if (!isWanted()) {
    return kept.signs
  }
  const isFromStart = isBehind || from !== null
  const before = kept.signs ?? NO_SIGNS
  // What is known from before the log begins may have had signs that are gone.
  const [first, last] = [kept.events[0]?.at, kept.events.at(-1)?.at]
  const isGone =
    kept.signs === undefined
      ? first !== undefined && (from === null || from > first)
      : // Another log, and nobody knows what came between the two.
        last !== undefined && from !== null && from > last
  const next = withNotes(
    {
      ...before,
      isWhole: before.isWhole && !isGone,
      area: isFromStart ? null : before.area
    },
    notes
  )
  const isSame =
    kept.signs !== undefined && next.list === kept.signs.list && next.area === kept.signs.area
  return isSame && upTo === kept.signs.upTo ? kept.signs : { ...next, upTo }
}
