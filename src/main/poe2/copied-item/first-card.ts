import { randomUUID } from 'node:crypto'
import {
  aboutItem,
  headShown,
  isUnidentified,
  type CopiedHead,
  type CopiedItemCard,
  type ItemInEnglish
} from '../../../shared/poe2/copied-item'
import { placesFor } from '../../../shared/poe2/live'
import { isAdjustable, unreadHeader } from '../../../shared/poe2/trade'
import { priceAtHand } from './asking-worth'
import { NOTHING } from './copied-result'

/** Copied in English too, its header may have a label the app does not know. */
const missedOf = ({ text, missed }: ItemInEnglish): readonly string[] => [
  ...new Set([...unreadHeader(text), ...missed])
]

/** For who answers a copy with the whole search. */
export type ToWhole = {
  /** The person wants it for what they copy in the game. */
  readonly opensWhole?: () => boolean
  /** The site is not asked, by the choice of the person. */
  readonly isUnsought?: () => boolean
}

/** One search is made for a copy, never two: this one goes without the app's own. */
function answeredWhole(
  card: CopiedItemCard,
  isFromGame: boolean,
  { opensWhole, isUnsought }: ToWhole
): CopiedItemCard {
  const isWhole =
    isFromGame &&
    opensWhole?.() === true &&
    !card.worth &&
    (card.asksWorth === true || isUnsought?.() === true) &&
    isAdjustable(card.text)
  const { asksWorth: _simple, ...rest } = card
  return isWhole ? { ...rest, whole: true } : card
}

/** The card as the copy comes: of what nobody wears, it already has the whole answer. */
export function firstCard(
  outside: Parameters<typeof priceAtHand>[0] & ToWhole & { readonly teaches?: () => boolean },
  of: {
    /** As the game of the person wrote it. */
    readonly alone: string
    readonly english: ItemInEnglish
    readonly said: CopiedHead
    readonly isFromGame: boolean
    /** The person wants the names of the campaign. */
    readonly showsStory?: boolean
  }
): CopiedItemCard {
  const { alone, english, said, isFromGame } = of
  const { text } = english
  const head = isFromGame ? said : { ...said, unusable: false }
  const unworn = aboutItem(alone, text, of.showsStory)
  const canKeep = placesFor(head.kind).length > 0 && !isUnidentified(text)
  const teach = canKeep && outside.teaches?.() === true
  const card: CopiedItemCard = {
    id: randomUUID(),
    head: headShown(head, unworn?.about),
    text,
    missed: english.missed,
    ...(english.wording && { wording: english.wording }),
    ...(unworn && { about: unworn.about }),
    ...priceAtHand(outside, text, head, isFromGame, unworn?.about, english.isUnnamed),
    ...(teach && { teach }),
    result: unworn && {
      ...NOTHING,
      answer: 'cannot-tell',
      why: 'not-equipment',
      missed: unworn.about.type === 'waystone' ? missedOf(english) : [],
      reasons: unworn.mods
    }
  }
  return answeredWhole(card, isFromGame, outside)
}
