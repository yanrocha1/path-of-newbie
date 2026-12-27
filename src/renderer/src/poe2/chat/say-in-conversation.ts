import { nativeChatPrimaryComposer } from '@/components/native-chat/composer/focus/native-chat-composer-destination'
import { askForRoute, useAiCanAnswer } from '../atlas/ask-ai'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { askInConversation } from './ask-in-conversation'
import { selectChat } from './chat-selection'

/** Sends at once what the person pressed for, in the conversation on the screen; one that is there to
 *  read gives place to a new one. With no AI to answer, it waits where they write. */
export function useSayInConversation(): (text: string) => void {
  const canAnswer = useAiCanAnswer()
  return (text) => {
    if (!canAnswer) {
      askInConversation(text)
      return
    }
    if (!nativeChatPrimaryComposer(document.querySelector<HTMLElement>('.left-side'))) {
      selectChat(usePoe2Preferences.getState().ai, { kind: 'new' })
    }
    askForRoute(text)
  }
}
