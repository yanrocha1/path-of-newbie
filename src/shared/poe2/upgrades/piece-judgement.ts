import type {
  Poe2CannotTell,
  Poe2JudgedPlace,
  Poe2PieceAnswer,
  Poe2PieceFacts
} from '../engine/piece-judgement'
import type { Poe2ReadPiece } from '../engine/plan-pieces'
import { itemKind } from '../build/item-kinds'
import { isNotWorn, isUnidentified } from '../copied-item/item-text'

const LONGEST_TEXT = 5000
/** Less than this nobody feels. */
const FELT = 0.01
/** Giving less than this share of the damage or toughness it takes is no choice, just a worse piece.
 *  Nor is one that takes something and leaves more than this of what is missing today. */
const WORTH_THINKING = 0.5

/** The game puts a warning above the name of what the person cannot use yet. */
export const withoutWarning = (raw: string): string =>
  raw.replace(/^(\s*Rarity: .*\r?\n)You cannot use this item\..*\r?\n-{8}\r?\n/m, '$1')

/** Why the text alone already says that nothing can be measured. */
export function unreadableText(raw: string): Poe2CannotTell | null {
  const rarity = /^\s*Rarity: *(\w+)/m.exec(raw)?.[1]
  if (raw.length > LONGEST_TEXT) {
    return 'not-recognised'
  }
  if (!rarity) {
    return /^\s*-{8}\s*$/m.test(raw) ? 'other-language' : 'not-recognised'
  }
  if (['Gem', 'Currency', 'Quest'].includes(rarity) || isNotWorn(raw)) {
    return 'not-equipment'
  }
  return isUnidentified(raw) ? 'unidentified' : null
}

/** What to say of a piece in one place, by what it changes there. */
export function answerFor(
  { gain, worse, better, lacks, mends = {} }: Poe2JudgedPlace['change'],
  { minion, levelShort }: { readonly minion: boolean; readonly levelShort: boolean }
): Exclude<Poe2PieceAnswer, 'with-runes' | 'same' | 'cannot-tell'> {
  const main = [(minion ? gain.hits : gain.damage) ?? 0, gain.toughness ?? 0]
  const loses =
    worse.length > 0 ||
    main.some((by) => by < -FELT) ||
    (gain.spiritUsed ?? 0) > FELT ||
    (lacks?.spirit ?? 0) > 0
  const gives = main.some((by) => by >= FELT)
  const mended = Object.values(mends)
  // What does not work comes before any damage: the person decides what to give for it.
  if (loses && mended.some(({ was, left }) => was - left >= was * WORTH_THINKING)) {
    return 'trade-off'
  }
  if (loses) {
    const logs = main.map((by) => Math.log1p(Math.max(by, -0.99)))
    const given = logs.reduce((sum, by) => sum + Math.max(by, 0), 0)
    const taken = logs.reduce((sum, by) => sum + Math.max(-by, 0), 0)
    return gives && given >= taken * WORTH_THINKING ? 'trade-off' : 'not-better'
  }
  if (!gives && better.length === 0 && mended.length === 0) {
    return 'not-better'
  }
  return levelShort || lacks ? 'better-later' : 'better'
}

/** Why no place of the build can measure it. */
export function noPlaceReason(
  { name, places }: Poe2ReadPiece,
  facts: Poe2PieceFacts
): Poe2CannotTell {
  if (name === null) {
    return 'not-recognised'
  }
  const all = places.flatMap((one) => (one.refused ? [one.refused] : []))
  // A place that only cannot be measured says more than one where it does not serve.
  const refused = all.find((one) => one !== 'other-weapon' && one !== 'level') ?? all[0]
  if (refused && refused !== 'level') {
    return refused
  }
  if (places.some(({ opens }) => opens !== null)) {
    return 'changes-tree'
  }
  if (facts.kind === 'jewel') {
    return 'no-open-socket'
  }
  // Coins and limbs: the engine knows them, but not where the person wears them.
  return itemKind(facts.base) === null ? 'unknown-place' : 'wrong-slot'
}
