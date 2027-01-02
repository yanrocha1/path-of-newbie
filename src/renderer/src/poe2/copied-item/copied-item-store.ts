import { create } from 'zustand'
import {
  searchOf,
  type CopiedItemCard,
  type CopiedItemState
} from '../../../../shared/poe2/copied-item'
import type { AdjustChoice } from '../../../../shared/poe2/trade'
import { openTrade } from '../browser/open-trade'
import { askInConversation } from '../chat/ask-in-conversation'
import type { Poe2Texts } from '../i18n/texts'
import { askAboutCopied } from './copied-question'

/** The item copied last and whether the person wants this, as main says. Null until it said it. */
export const useCopiedItem = create<{
  state: CopiedItemState | null
  /** The card whose answer the person already had in front of them. */
  seen: string | null
  /** All of its answer was asked for, and the conversation opens with it. */
  readonly asked?: string | null
  /** The trade site was turned off and that could not be kept: it would be back in the next start. */
  readonly isSiteOffLost?: boolean
}>(() => ({ state: null, seen: null }))

/** A copy in the game does nothing. */
export const useCopyOff = (): boolean =>
  useCopiedItem(({ state }) => state !== null && (!state.on || state.broken))

let asked = 0

/** The switch moves at once, so pressing it again right away asks for the opposite. Only the answer to
 *  the last press counts. False when that one failed. */
export async function turnCopiedItem(on: boolean): Promise<boolean> {
  asked += 1
  const mine = asked
  const { state: before } = useCopiedItem.getState()
  useCopiedItem.setState({ state: before && { ...before, on } })
  try {
    const state = await window.api.poe2CopiedItem.setOn(on)
    if (mine === asked) {
      useCopiedItem.setState({ state })
    }
    return true
  } catch (error) {
    console.error('[poe2] the copied item was not turned on or off', error)
    if (mine !== asked) {
      return true
    }
    const state = await window.api.poe2CopiedItem.get().catch(() => before)
    if (mine === asked) {
      useCopiedItem.setState({ state })
    }
    return false
  }
}

let siteAsked = 0

/** The same for looking for the item on the trade site. */
export async function turnAsksSite(on: boolean): Promise<boolean> {
  siteAsked += 1
  const mine = siteAsked
  const { state: before } = useCopiedItem.getState()
  useCopiedItem.setState({ state: before && { ...before, asksSite: on }, isSiteOffLost: false })
  try {
    const state = await window.api.poe2CopiedItem.setAsksSite(on)
    if (mine === siteAsked) {
      useCopiedItem.setState({ state })
    }
    return true
  } catch (error) {
    console.error('[poe2] the trade site was not turned on or off', error)
    if (mine !== siteAsked) {
      return true
    }
    // Off is off at once, also when it could not be kept for the next start.
    const state = await window.api.poe2CopiedItem.get().catch(() => before)
    if (mine === siteAsked) {
      useCopiedItem.setState({ state, isSiteOffLost: !on })
    }
    return false
  }
}

/** The notice about it is in sight, or was answered. */
export const tellSite = (told: 'shown' | 'closed'): void =>
  void window.api.poe2CopiedItem.siteTold(told).then(
    (state) => useCopiedItem.setState({ state }),
    (error: unknown) => console.error('[poe2] the notice of the trade site was not told', error)
  )

export function closeCopied(id: string): void {
  window.api.poe2CopiedItem
    .dismiss(id)
    .catch((error: unknown) => console.error('[poe2] the copied item was not closed', error))
}

/** Only the person's own press asks the trade site once more. */
export function checkCloser(id: string): void {
  window.api.poe2CopiedItem
    .checkCloser(id)
    .catch((error: unknown) => console.error('[poe2] the value was not looked at again', error))
}

export function adjustSearch(id: string, choice: readonly AdjustChoice[]): void {
  window.api.poe2CopiedItem
    .adjust(id, choice)
    .catch((error: unknown) => console.error('[poe2] the adjusted search was not made', error))
}

export const dropAdjusted = (id: string): Promise<void> =>
  window.api.poe2CopiedItem
    .dropAdjusted(id)
    .catch((error: unknown) => console.error('[poe2] the value of the app did not return', error))

/** Writes the question where the person writes; only they send it. */
export function askOfCopied(id: string, texts: Poe2Texts): void {
  const card = useCopiedItem.getState().state?.card
  if (card?.id === id) {
    askInConversation(askAboutCopied(card, texts))
    closeCopied(id)
  }
}

export function searchLike(card: CopiedItemCard): void {
  const search = searchOf(card)
  if (search) {
    void openTrade(search)
  }
}

export function searchLikeCopied(id: string): void {
  const card = useCopiedItem.getState().state?.card
  if (card?.id === id) {
    searchLike(card)
  }
}
