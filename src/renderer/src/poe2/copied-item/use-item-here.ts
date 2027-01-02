import { useEffect } from 'react'
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { useChatVisible } from '../shell/use-chat-visible'
import { useCopiedItem } from './copied-item-store'

/** The copied item that waits for an answer, or has it. */
export const useItemHere = (): CopiedItemCard | null =>
  useCopiedItem(({ state }) => state?.card ?? null)

/** The same, until the person has seen its answer. */
export function useItemToSee(): CopiedItemCard | null {
  const card = useItemHere()
  const seen = useCopiedItem((all) => all.seen)
  return card?.id === seen ? null : card
}

/** Remembers the answer that is on the screen. */
export function useSeenItem(): void {
  const answered = useCopiedItem(({ state }) => (state?.card?.result ? state.card.id : null))
  const onScreen = useChatVisible()
  useEffect(() => {
    if (answered && onScreen) {
      useCopiedItem.setState({ seen: answered })
    }
  }, [answered, onScreen])
}
