import { savedSelection, type Poe2Build } from '../../../shared/poe2/build'
import {
  isUncounted,
  rewardsMayCover,
  uncountedRewards,
  type RewardsLeft
} from '../../../shared/poe2/build/campaign-rewards'
import type { Poe2PhaseReading } from '../../../shared/poe2/engine'
import {
  reasonsFor,
  type CopiedFor,
  type CopiedHead,
  type CopiedItemCard,
  type CopiedResult,
  type CopiedWhose
} from '../../../shared/poe2/copied-item'
import { placesFor } from '../../../shared/poe2/live'
import { similarSearch } from '../../../shared/poe2/trade'
import { triagePiece, unreadableText } from '../../../shared/poe2/upgrades'
import type { CopiedPiece } from '../engine/build-copied-piece'
import type { Standing } from './copied-list-desk'
import { against, placeOf, unknownWorn, type KeptPiece } from './judged-place'

type Reading = Poe2PhaseReading<CopiedPiece>
export type JudgedCopy = {
  /** Null when there was no piece of the person to measure it against. */
  readonly reading: Reading | null
  /** What the person said they wear, the places measured or not. */
  readonly kept?: readonly KeptPiece[] | undefined
  /** Of the character, when it is known. */
  readonly level?: number | null
  /** The build stood in for something of them that is not known. */
  readonly lent?: boolean
  /** The stage of the build that goes with that level. */
  readonly itemSetId?: string | null
  /** The build it was measured with; without it, the one on the screens. */
  readonly build?: Poe2Build | null
  readonly of?: CopiedFor | null
  /** Why no build may answer. */
  readonly why?: CopiedWhose
  /** Where the person wears this very item. */
  readonly worn?: string
  /** What the bonuses of the campaign nobody knows they took could still give them. */
  readonly rewardsLeft?: RewardsLeft
  /** Who it was measured for, for the list of copied items. */
  readonly standing?: Standing
}

/** Later than this the campaign is most likely over. */
const LAST_CAMPAIGN_LEVEL = 60
const ELEMENTS: readonly string[] = ['fire', 'cold', 'lightning']

export const NOTHING = {
  of: null,
  place: null,
  alone: null,
  against: null,
  wornUnknown: null,
  needs: [],
  reasons: [],
  moreWorse: 0,
  also: null,
  rewardsMayCover: false,
  endPenalty: false,
  withRunes: [],
  unsure: false,
  again: [],
  unread: null,
  missed: [],
  sale: null,
  search: null
} as const

/** What is worn needs no other use, and what is better goes on the person. */
const WORN = ['same', 'better', 'better-later', 'with-runes'] as const

/** The file of the build may tell of another level than the character has now: the game knows. */
export function asTheGameSays(result: CopiedResult, { unusable }: CopiedHead): CopiedResult {
  return !unusable || result.needs.some(({ is }) => is === 'level')
    ? result
    : {
        ...result,
        answer: result.answer === 'better' ? 'better-later' : result.answer,
        needs: [{ is: 'game' }, ...result.needs]
      }
}

/** What was said of the whole item, when some of its lines were not in the calculation. Of what does
 *  not depend on them, nothing changes: a piece that does not fit still does not. */
const DEPENDS: readonly CopiedResult['answer'][] = [
  'better',
  'better-later',
  'with-runes',
  'trade-off',
  'not-better',
  'same'
]

function withoutLines(result: CopiedResult, missed: readonly string[]): CopiedResult {
  if (missed.length === 0) {
    return result
  }
  const { answer, why, needs, sale } = result
  if (!DEPENDS.includes(answer) && why !== 'not-counted') {
    // The line may be what others want: without it nothing says that it is worth little.
    return { ...result, missed, sale: sale?.answer === 'vendor' ? null : sale }
  }
  return {
    ...NOTHING,
    answer: 'cannot-tell',
    why: 'lines-missed',
    missed,
    place: result.place,
    needs: needs.filter((one) => one.is === 'level'),
    // More lines only make a good sign better; no sign says nothing.
    sale: sale?.answer === 'check-price' || sale?.answer === 'maybe' ? sale : null,
    search: result.search
  }
}

export function copiedResult(
  reading: Reading,
  build: Poe2Build | null,
  head: CopiedHead,
  missed: readonly string[] = [],
  kept: readonly KeptPiece[] = [],
  level: number | null = null,
  left: RewardsLeft | null = null
): CopiedResult {
  const measured = ofThePerson(measuredResult(reading, build, kept, left), level)
  return asTheGameSays(withoutLines(measured, missed), head)
}

/** Without a level of the person it was measured with the one of the build, which says nothing of what
 *  they can use: the card tells only what the item asks for. */
function ofThePerson(result: CopiedResult, level: number | null): CopiedResult {
  const asked = result.needs.find((one) => one.is === 'level')
  if (level !== null || !asked) {
    return result
  }
  const needs = result.needs.filter((one) => one !== asked)
  const { answer } = result
  return {
    ...result,
    answer: answer === 'better-later' && needs.length === 0 ? 'better' : answer,
    needs,
    reasons: [{ ...asked, has: null }, ...result.reasons]
  }
}

/** Better than something of theirs, or good for it: another place they said nothing of changes nothing. */
export const SERVES: readonly CopiedResult['answer'][] = [
  'better',
  'better-later',
  'with-runes',
  'trade-off',
  'same',
  'not-measured'
]

/** The level is asked of the item, and was said with its best place. */
function alsoServes({ judged, also }: CopiedPiece): CopiedResult['also'] {
  if (!also) {
    return null
  }
  const { place, numbers } = also
  const { answer } = place
  const alone = { ...judged, answer, places: [place], withRunes: null }
  return {
    answer,
    place: placeOf(place),
    against: against(place),
    ...reasonsFor(alone, null, numbers, null)
  }
}

function measuredResult(
  reading: Reading,
  build: Poe2Build | null,
  kept: readonly KeptPiece[],
  left: RewardsLeft | null
): CopiedResult {
  if (reading.status !== 'calculated') {
    return { ...NOTHING, answer: 'not-measured', why: reading.reason }
  }
  const { judged, numbers } = reading.values
  const wornUnknown = unknownWorn(reading.values, kept)
  if (wornUnknown !== null) {
    const place = { ...placeOf(judged.places[0]!), out: null }
    return { ...NOTHING, answer: 'cannot-tell', why: 'worn-unknown', place, wornUnknown }
  }
  const uncounted = build ? uncountedRewards(build, savedSelection(build)) : []
  const { answer, facts } = judged
  const [best] = judged.places
  const triage = facts && !WORN.some((one) => one === answer) ? triagePiece(judged) : null
  const { needs, reasons, moreWorse } = reasonsFor(judged, facts, numbers, triage)
  const also = alsoServes(reading.values)
  const shown = [...reasons, ...(also?.reasons ?? [])]
  return {
    of: null,
    answer,
    alone: null,
    why: judged.reason,
    place: best ? placeOf(best) : null,
    against: best ? against(best) : null,
    wornUnknown: null,
    needs,
    reasons,
    moreWorse,
    ...(numbers?.damageSkill !== undefined && { damageSkill: numbers.damageSkill }),
    also,
    rewardsMayCover: [...needs, ...(also?.needs ?? []), ...shown].some(
      (one) =>
        'missing' in one &&
        // The number of a person is short of whatever is left to know, even of a part of it.
        (left ? isUncounted({ left }, one.what) : rewardsMayCover(uncounted, one.what, one.missing))
    ),
    ...(left && { rewardsOf: 'person' as const }),
    endPenalty:
      numbers?.endPenalty === true &&
      (facts?.characterLevel ?? 0) < LAST_CAMPAIGN_LEVEL &&
      shown.some((one) => one.is === 'number' && ELEMENTS.includes(one.what)),
    withRunes: [...new Set((judged.withRunes?.runes ?? []).map((rune) => rune.in))],
    unsure: best?.unsure === true || reading.values.also?.place.unsure === true,
    again: best && !judged.withRunes ? [...best.runes, ...(best.anoint ? [best.anoint] : [])] : [],
    unread: judged.unread[0] ?? null,
    missed: [],
    sale: triage && { answer: triage.answer, why: triage.why },
    search: triage && facts ? similarSearch(facts) : null
  }
}

/** Nothing of the person to compare it with, and no place of its own to speak of. */
export function unreadResult(
  { text, head, missed }: Pick<CopiedItemCard, 'text' | 'head' | 'missed'>,
  kept: readonly KeptPiece[]
): CopiedResult {
  const places: readonly string[] = placesFor(head.kind)
  const wornUnknown = kept.find(({ slot }) => places.includes(slot))?.name ?? null
  const isFlask = FLASKS.some((kind) => kind === head.kind)
  const why = isFlask
    ? 'flask'
    : (unreadableText(text) ?? (wornUnknown ? 'worn-unknown' : 'not-recognised'))
  return { ...NOTHING, answer: 'cannot-tell', why, wornUnknown, missed }
}

const FLASKS = ['lifeFlask', 'manaFlask', 'charm'] as const
