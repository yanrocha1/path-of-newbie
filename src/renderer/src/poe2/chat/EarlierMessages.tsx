import { useEffect, useState } from 'react'
import { NativeChatMarkdown } from '@/components/native-chat/markdown/NativeChatMarkdown'
import { NativeChatCompactionRow } from '@/components/native-chat/messages/notices/NativeChatCompactionRow'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useInsideCompanion } from './companion-surface'
import { readMessages, type SaidMessage } from './read-messages'

/** Above the messages of a conversation that goes on from another: what was said in that one. The
 *  AI got a summary; the person still has every word. */
export function EarlierMessages(props: {
  sessionId: string
  /** Only above the very first message, never in the middle of the history. */
  shown?: boolean
}): React.JSX.Element | null {
  const { sessionId, shown = true } = props
  const isOurs = useInsideCompanion()
  const earlier = usePoe2Preferences((state) => state.chatFollows[sessionId])
  return !isOurs || !shown || earlier === undefined || earlier === sessionId ? null : (
    <Earlier key={earlier} sessionId={earlier} />
  )
}

function Earlier({ sessionId }: { sessionId: string }): React.JSX.Element | null {
  const { t } = useText()
  const [said, setSaid] = useState<readonly SaidMessage[] | null>(null)
  useEffect(() => {
    let isHere = true
    readMessages(sessionId).then(
      (messages) => isHere && setSaid(messages),
      // Deleted since; the summary the AI got is still in use.
      () => isHere && setSaid([])
    )
    return () => {
      isHere = false
    }
  }, [sessionId])
  if (!said) {
    return null
  }
  return (
    <>
      <EarlierMessages sessionId={sessionId} />
      <div className="earlier-messages text-sm leading-relaxed">
        {said.map((message) =>
          message.from === 'person' ? (
            <p key={message.id} className="earlier-asked">
              {message.text}
            </p>
          ) : (
            <NativeChatMarkdown key={message.id} content={message.text} renderImages={false} />
          )
        )}
        <NativeChatCompactionRow label={t('chatShortened')} />
      </div>
    </>
  )
}
