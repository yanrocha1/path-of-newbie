import { useLayoutEffect } from 'react'
import { useNativeChatElapsedSeconds } from '@/components/native-chat/conversation/turns/use-native-chat-elapsed-seconds'
import { stoppedThinking } from '../agent/just-thought'
import { useText } from '../i18n/use-text'
import { AnswerLine } from './AnswerLine'
import type { ThinkingProps } from './companion-surface'

const SHOW_SECONDS_FROM = 5

/** One line under the question from the first moment to the end; it then says how long it took. */
export function Thinking({ startedAt }: ThinkingProps): React.JSX.Element {
  const { t } = useText()
  const seconds = useNativeChatElapsedSeconds(startedAt, startedAt !== null)
  useLayoutEffect(() => () => stoppedThinking(startedAt), [startedAt])
  return (
    <span role="status">
      <AnswerLine isThinking>
        {t('thinking')}
        {startedAt !== null && seconds >= SHOW_SECONDS_FROM ? (
          <span aria-hidden="true"> {seconds}s</span>
        ) : null}
      </AnswerLine>
    </span>
  )
}
