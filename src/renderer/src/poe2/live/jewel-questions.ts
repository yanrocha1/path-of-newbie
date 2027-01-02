import { sameOne, sameRare } from '../../../../shared/poe2/copied-item/same-one'
import { socketOf, type JewelSlot, type OwnPieces } from '../../../../shared/poe2/live'
import type { JewelPlace } from '../../../../shared/poe2/live/jewel-place'
import type { PlayingJewels } from '../../../../shared/poe2/windows/playing-jewels'

export type Jewel = { readonly id: string; readonly text: string; readonly name: string }
export type Asking = Extract<JewelPlace, { is: 'ask' }>

export type Question = Jewel & {
  readonly asks: NonNullable<PlayingJewels['asks']>
  /** Where it goes as the sockets are now. Those filled since it was asked are never among them, unless
   *  it only comes up now and nothing else is left. */
  readonly again: (isFirst?: boolean) => Asking | null
}
/** One at a time: `later` are the jewels that wait for theirs. */
export type Questions = {
  readonly choosing: Question | null
  readonly later: readonly Question[]
}
export const NO_QUESTION: Questions = { choosing: null, later: [] }

export const asksOf = ({ why, among }: Asking): Question['asks'] => ({
  why,
  among: among.map((slot) => socketOf(slot)!)
})

/** `placeNow`: where the jewel goes by now. `jewels`: those in the sockets by now. */
export function questionOf(
  jewel: Jewel,
  place: Asking,
  placeNow: () => JewelPlace,
  jewels: () => OwnPieces['jewels']
): Question {
  let had = jewels()
  const isNew = (slot: JewelSlot): boolean =>
    jewels().some((one) => one.slot === slot && !had.some((was) => was.text === one.text))
  const again: Question['again'] = (isFirst = false) => {
    const now = placeNow()
    // A socket left empty asks too: only their click puts it in, for they were about to choose.
    const next =
      now.is === 'put' ? ({ is: 'ask', why: 'which-socket', among: [now.slot] } as const) : now
    if (next.is !== 'ask') {
      return null
    }
    const among = next.among.filter((slot) => !isNew(slot))
    if (among.length === 0 && isFirst) {
      had = jewels()
      return next
    }
    return among.length > 0 ? { ...next, among } : null
  }
  return { ...jewel, asks: asksOf(place), again }
}

/** Of a jewel that is already asked about, only the last copy counts. */
export function withQuestion({ choosing, later }: Questions, question: Question): Questions {
  const isIt = ({ text }: Question): boolean =>
    sameOne(text, question.text) || sameRare(text, question.text)
  if (!choosing || isIt(choosing)) {
    return { choosing: question, later }
  }
  return {
    choosing,
    later: later.some(isIt)
      ? later.map((one) => (isIt(one) ? question : one))
      : [...later, question]
  }
}

/** The first of those that still has something to ask. */
export function nextOf([question, ...later]: readonly Question[]): Questions {
  if (!question) {
    return NO_QUESTION
  }
  const now = question.again(true)
  return now ? { choosing: { ...question, asks: asksOf(now) }, later } : nextOf(later)
}
