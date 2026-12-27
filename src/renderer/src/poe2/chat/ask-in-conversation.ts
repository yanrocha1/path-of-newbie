import { nativeChatPrimaryComposer } from '@/components/native-chat/composer/focus/native-chat-composer-destination'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useShellPlace } from '../shell/shell-place'
import { selectChat } from './chat-selection'
import { focusQuestion } from './focus-question'
import { addToNewQuestion } from './new-question'

/** Writes a question where the person writes, after what is already there. It is never sent: only
 *  the person does that. A conversation that is there to read gives place to a new one. */
export function askInConversation(question: string): void {
  useShellPlace.setState({ chatting: true })
  const composer = nativeChatPrimaryComposer(document.querySelector<HTMLElement>('.left-side'))
  if (composer) {
    composer.handle.appendText(question)
    return
  }
  selectChat(usePoe2Preferences.getState().ai, { kind: 'new' })
  addToNewQuestion(question)
  focusQuestion()
}
