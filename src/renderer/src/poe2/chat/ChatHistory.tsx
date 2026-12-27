import { useState } from 'react'
import { Search, SquarePen } from 'lucide-react'
import { useText } from '../i18n/use-text'
import { useChatActions } from './chat-actions'
import { ChatRow } from './ChatRow'
import { useChatSigns } from './chat-signs'
import { useKeptChats } from './kept-chats'
import { useChatSearch } from './use-chat-search'

/** Every conversation kept on this computer, newest first, whichever AI answered it: to find, read
 *  again, rename or delete. Beginning from zero lives here too. */
export function ChatHistory(props: {
  currentId: string | undefined
  /** Something was picked: a place that covers the conversation can close. */
  onDone: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { startNew } = useChatActions()
  const chats = useKeptChats()
  const signs = useChatSigns()
  const [written, setWritten] = useState('')
  const { found, searching } = useChatSearch(chats, written)
  return (
    <section className="chat-list" aria-label={t('chats')}>
      <h2>{t('chats')}</h2>
      <button
        type="button"
        className="from-zero"
        onClick={() => {
          startNew()
          props.onDone()
        }}
      >
        <SquarePen size={15} aria-hidden />
        {t('fromZero')}
      </button>
      {chats.length > 0 ? (
        <label className="chat-search">
          <Search size={14} aria-hidden />
          <input
            type="search"
            aria-label={t('searchChats')}
            placeholder={t('searchChats')}
            value={written}
            maxLength={120}
            onChange={(event) => setWritten(event.target.value)}
          />
        </label>
      ) : null}
      <p role="status">
        {chats.length === 0
          ? t('noChats')
          : searching
            ? t('searchingChats')
            : found.length === 0
              ? t('noChatFound')
              : null}
      </p>
      <ul>
        {found.map((chat) => (
          <ChatRow
            key={chat.tab.id}
            chat={chat}
            sign={signs.get(chat.tab.entityId) ?? null}
            current={chat.tab.entityId === props.currentId}
            onOpened={props.onDone}
          />
        ))}
      </ul>
    </section>
  )
}
