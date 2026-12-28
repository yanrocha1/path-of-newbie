import {
  UNCHANGED_PLAN,
  type Poe2BuildPlan,
  type Poe2JudgedPlace,
  type Poe2PieceAnswer,
  type Poe2PieceJudgement
} from '../../../shared/poe2/engine'
import { END_RESISTANCE_PENALTY } from '../../../shared/poe2/build/campaign-rewards'
import type { CopiedNumbers } from '../../../shared/poe2/copied-item'
import { judgePiece } from './build-piece-judgement'
import { numbersAndSkill, numbersWith, type SendToEngine } from './pob-engine-readings'
import { asRec } from './pob-engine-upgrade-values'

export type CopiedPiece = {
  readonly judged: Poe2PieceJudgement
  /** Of the best place. Null when no place could measure it. */
  readonly numbers: CopiedNumbers | null
  /** The best place in the other weapon set, when it serves in both. */
  readonly also: { readonly place: Poe2JudgedPlace; readonly numbers: CopiedNumbers } | null
}

const SERVES: readonly Poe2PieceAnswer[] = ['better', 'better-later', 'trade-off']

/** The verdict on a copied item, with the numbers behind it: the verdict alone gives only shares
 *  and names. Each weapon set is measured by its own skill. */
export async function readCopiedPiece(
  send: SendToEngine,
  raw: string,
  /** The only places to compare it in: those where the person said what they wear. */
  only?: readonly string[]
): Promise<CopiedPiece> {
  const judged = await judgePiece(send, raw, only)
  const [best] = judged.places
  if (!best || judged.reason === 'other-set') {
    // What it changes in the set that was measured says nothing of the one it is for.
    return { judged: { ...judged, places: [] }, numbers: null, also: null }
  }
  const { chaosImmune, resistancePenalty, unknownPlaces } = asRec(await send({ op: 'checkUp' }))
  const unknown = Array.isArray(unknownPlaces) ? unknownPlaces.map(String) : []
  const numbersIn = async (
    { slot, otherSetGroup }: Poe2JudgedPlace,
    runes: Poe2BuildPlan['runes'] = []
  ): Promise<CopiedNumbers> => {
    const set = otherSetGroup === null ? {} : { otherSet: otherSetGroup }
    const plan = { ...UNCHANGED_PLAN, items: [{ slot, raw }], runes }
    const { numbers: before, skill } = await numbersAndSkill(UNCHANGED_PLAN, set)(send)
    const after = await numbersWith(plan, { ...set, ahead: true })(send)
    return {
      before,
      after,
      damageSkill: skill,
      minion: Object.keys(before).some((name) => name.startsWith('=Minion.')),
      chaosImmune: chaosImmune === true,
      endPenalty: resistancePenalty === END_RESISTANCE_PENALTY,
      unknownPlaces: unknown
    }
  }
  const runes = judged.withRunes?.runes.map(({ slot, socket, in: rune }) => ({
    slot,
    socket,
    rune
  }))
  const numbers = await numbersIn(best, runes)
  const other =
    SERVES.includes(best.answer) || judged.withRunes
      ? judged.places.find(
          ({ answer, slot, otherSetGroup }) =>
            (otherSetGroup === null) !== (best.otherSetGroup === null) &&
            SERVES.includes(answer) &&
            // Against a piece the engine does not know, any item looks better.
            !unknown.includes(slot)
        )
      : undefined
  return {
    judged,
    numbers,
    also: other ? { place: other, numbers: await numbersIn(other) } : null
  }
}
