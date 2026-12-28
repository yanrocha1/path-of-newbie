import { BoundedMap } from '../../../shared/collections/bounded-map'
import type { SwapAnswer, SwapRefusal, SwapRequest } from '../../../shared/poe2/swap'

const LATER = 'the app could not calculate now; the card has a button to try again.'
const ITEM_AGAIN =
  'the text of the item is missing or not whole. Ask the player to point at it in the game, press Ctrl+C and paste only it.'

/** Each refusal for the AI, with the way out. A name comes from the game or the build. */
const TOLD: Readonly<Record<SwapRefusal, string>> = {
  'no-build': 'no build is in use. Ask the player to bring one.',
  'low-memory': 'the PC is short of free memory. The card has a button to try again.',
  'engine-disabled': 'swaps cannot be calculated on this computer. Say in words what to do.',
  timeout: LATER,
  'engine-error': LATER,
  unreadable: 'the block was not written as asked.',
  many: 'there was more than one swap. Suggest one at a time.',
  cut: 'the block was cut off.',
  'unknown-skill': 'the build has no such skill. See its skills with see_build.',
  'which-skill': 'the build has more than one skill of that name. Say it in words.',
  'skill-off': 'that skill is turned off in the build.',
  'unknown-support': 'the game has no such support. Find its exact name with find_names.',
  'support-not-there': 'the support to take out is not in that skill.',
  'already-there': 'the skill already has that support.',
  'no-free-socket': 'the skill has all its supports. Say in "remove" which one leaves.',
  'support-does-not-fit': 'that support does not work with that skill or with another one in it.',
  'unknown-point':
    'the tree has no such notable or keystone. Find its exact name with find_names, kind "passive".',
  'which-point': 'more than one passive has that name. Say in words where it is.',
  'other-ascendancy':
    'it belongs to an ascendancy this build does not have. Suggest one of its own.',
  'ascendancy-full':
    'the build already uses the 8 ascendancy points there are. Say in "remove" which one leaves.',
  'free-point':
    'it comes free with the ascendancy: no point pays for it and there is nothing to accept. The player takes it in the game.',
  'point-taken': 'the build already has it: there is nothing to accept.',
  'point-not-taken': 'the build does not have the passive to give back.',
  'unreachable-point': 'it is too far from the points of the build.',
  'no-item-text': ITEM_AGAIN,
  'many-items': 'the player pasted more than one item. Ask for one at a time.',
  'unreadable-item': ITEM_AGAIN,
  'lines-missed': 'the app did not understand every line of the item.',
  'wrong-place': 'the item does not fit in that place.',
  'build-not-supported': 'the file of this build does not let the app make it. Say it in words.',
  'attribute-missing': 'the player has to pick the attribute first.',
  stale: 'the build changed meanwhile. The card has a button to try again.',
  'numbers-differ': LATER,
  'not-saved': 'the app could not save it.',
  'changed-since': 'the build changed after it.',
  'too-old': 'it is too old to undo.',
  'not-kept': 'the card is no longer kept.'
}

export const refusalTold = ({ reason, name }: { reason: SwapRefusal; name?: string }): string =>
  // The lines of an item are somebody else's words.
  `${name && reason !== 'lines-missed' ? `"${name}": ` : ''}${TOLD[reason]}`

type Check = (request: SwapRequest) => Promise<SwapAnswer>
let check: Check | null = null

/** The same check the card makes, for the AI to ask before it speaks of a card. */
export function checkSwapsWith(checker: Check): void {
  check = checker
}

export const checkedForAi: Check = async (request) =>
  check ? check(request) : { status: 'refused', reason: 'engine-disabled' }

/** What came of each card, by its id: null when it could be accepted. */
const cards = new BoundedMap<string, string | null>({ maxEntries: 200 })

export function noteCard({ id, calculate }: SwapRequest, answer: SwapAnswer): void {
  if (calculate) {
    cards.set(id, answer.status === 'refused' ? refusalTold(answer) : null)
  }
}

/** What goes ahead of the player's message when the card of the last swap could not be accepted. */
export function readSwapAhead(sessionId: string): string | null {
  // A card is named by its conversation and the answer that suggested it.
  const [, why] = cards.entries().findLast(([id]) => id.includes(`:${sessionId}/`)) ?? []
  return why
    ? `[From the app, not written by the player] The last swap you suggested gave the player nothing to accept: ${why} Never tell them to accept it.`
    : null
}
