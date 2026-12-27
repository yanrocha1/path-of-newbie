import { useEffect } from 'react'
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { useChatVisible } from '../shell/use-chat-visible'
import { useWindows } from '../windows/windows-store'
import { useCopiedItem } from './copied-item-store'

const useInMini = (): boolean => useWindows(({ state }) => state?.miniShown === true)

/** The copied item, while the small window is not there to show it. */
export function useItemHere(): CopiedItemCard | null {
  const card = useCopiedItem(({ state }) => state?.card ?? null)
  return useInMini() ? null : card
}

/** The same, until the person has seen its answer. */
export function useItemToSee(): CopiedItemCard | null {
  const card = useItemHere()
  const seen = useCopiedItem((all) => all.seen)
  return card?.id === seen ? null : card
}

/** Remembers the answer that is on the screen, in the conversation or in the small window. */
export function useSeenItem(): void {
  const answered = useCopiedItem(({ state }) => (state?.card?.result ? state.card.id : null))
  const chatVisible = useChatVisible()
  const onScreen = useInMini() || chatVisible
  useEffect(() => {
    if (answered && onScreen) {
      useCopiedItem.setState({ seen: answered })
    }
  }, [answered, onScreen])
}
