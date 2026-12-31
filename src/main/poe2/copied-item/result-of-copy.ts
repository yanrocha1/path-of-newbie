import type { Poe2Build } from '../../../shared/poe2/build'
import type { CopiedItemCard, CopiedResult } from '../../../shared/poe2/copied-item'
import type { Poe2PieceJudgement } from '../../../shared/poe2/engine'
import { isOwnSlot } from '../../../shared/poe2/live'
import { itemSetInPhaseKey } from '../engine/pob-engine-summary-sync'
import {
  asTheGameSays,
  copiedResult,
  NOTHING,
  SERVES,
  unreadResult,
  type JudgedCopy
} from './copied-result'
import { aloneResult, unknownPlace, unsaidHand } from './judged-place'
import { knownUnidentified } from './unidentified-known'

export type FoundOfCopy = {
  readonly result: CopiedResult
  /** Null when nothing was measured. */
  readonly judgement: Poe2PieceJudgement | null
}

/** What was measured of an item, in what the card and the list of the copied ones say of it. */
export function resultOfCopy(
  judged: JudgedCopy,
  card: Pick<CopiedItemCard, 'text' | 'head' | 'missed'>,
  /** `shownPhase`: the stage on the screens, for when no character says another. */
  { build, shownPhase }: { readonly build: Poe2Build | null; readonly shownPhase: string | null }
): FoundOfCopy {
  const { reading, kept = [], level = null, of = null, why, worn } = judged
  if (why) {
    return { result: { ...NOTHING, of, answer: 'not-measured', why }, judgement: null }
  }
  if (worn) {
    const place = { slot: worn, out: null, skill: null }
    const result = { ...NOTHING, of, answer: 'same', why: null, place, against: 'mine' } as const
    return { result, judgement: null }
  }
  const { text, head, missed } = card
  const judgement = reading?.status === 'calculated' ? reading.values.judged : null
  const found =
    reading && copiedResult(reading, build, head, missed, kept, level, judged.rewardsLeft)
  const [best] = judgement?.places ?? []
  const unsaid = best ? unsaidHand(best, kept) : null
  const also = reading?.status === 'calculated' ? reading.values.also : null
  const measured = found && also && unsaidHand(also.place, kept) ? { ...found, also: null } : found
  const where =
    best && unsaid
      ? // Compared with a piece they never spoke of: no verdict comes from that.
        { slot: unsaid, why: 'unknown' as const, ...(isOwnSlot(best.slot) && { goes: best.slot }) }
      : measured && SERVES.includes(measured.answer)
        ? null
        : unknownPlace(card, kept)
  if (where) {
    const isOpen = of?.is !== 'character'
    const shown = isOpen && shownPhase !== null ? itemSetInPhaseKey(shownPhase) : null
    const itemSetId = shown ?? judged.itemSetId ?? null
    const alone = aloneResult(text, where, { build, itemSetId, level })
    const result = { ...asTheGameSays({ ...NOTHING, why: null, ...alone, missed }, head), of }
    return { result, judgement }
  }
  const isLent = judged.lent === true && measured?.against === 'mine'
  const result = {
    ...(measured ?? unreadResult(card, kept)),
    of,
    ...(isLent && { lent: true as const })
  }
  return {
    result:
      result.why === 'unidentified'
        ? { ...result, known: knownUnidentified(text, head, build, level) }
        : result,
    judgement
  }
}
