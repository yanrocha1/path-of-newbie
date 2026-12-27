import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { useAppStore } from '@/store'
import { AiLogo } from '../ai/AiLogo'
import { classOfLine } from '../art/class-art'
import { ClassSymbol } from '../art/ClassSymbol'
import { useText, type Poe2Texts, type TextKey } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import type { ChatSign } from './chat-signs'
import { openPastChat } from './chat-selection'
import { deleteChat } from './delete-chat'
import { hourDigits } from '../i18n/hour-digits'
import type { KeptChat } from './kept-chats'

const SIGNS: Record<ChatSign, TextKey> = {
  answering: 'chatAnswering',
  'needs-you': 'chatNeedsYou',
  ready: 'chatReady'
}

const DAY_MS = 24 * 60 * 60 * 1000

function dayOf(at: number, language: 'pt' | 'en', t: Poe2Texts['t']): string {
  const midnight = new Date().setHours(0, 0, 0, 0)
  const locale = language === 'pt' ? 'pt-BR' : 'en-US'
  if (at >= midnight - DAY_MS) {
    const time = new Date(at).toLocaleTimeString(locale, {
      hour: hourDigits(locale),
      minute: '2-digit'
    })
    return `${t(at >= midnight ? 'today' : 'yesterday')} ${time}`
  }
  return new Date(at).toLocaleDateString(locale, { day: '2-digit', month: 'short' })
}

/** One kept conversation: opens it, renames it and, once confirmed, deletes it. */
export function ChatRow(props: {
  chat: KeptChat
  sign: ChatSign | null
  current: boolean
  onOpened: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { chat, current, sign } = props
  const { ai, tab, title } = chat
  const language = usePoe2Preferences((state) => state.language)
  const character = usePoe2Preferences((state) => state.chatCharacters[tab.entityId])
  const playing = classOfLine(character)
  const [doing, setDoing] = useState<'rename' | 'ask' | 'delete' | 'failed' | null>(null)

  if (doing === 'rename') {
    const save = (name: string): void => {
      setDoing(null)
      if (name.trim() && name.trim() !== title) {
        useAppStore.getState().setTabCustomLabel(tab.id, name.trim())
      }
    }
    return (
      <li className="chat-row is-editing">
        <input
          // eslint-disable-next-line jsx-a11y/no-autofocus -- asked for by the button just pressed
          autoFocus
          aria-label={t('chatName')}
          defaultValue={title}
          maxLength={80}
          onFocus={(event) => event.target.select()}
          onBlur={(event) => save(event.target.value)}
          onKeyDown={(event) => {
            // While a word is being composed, as in Japanese, both keys belong to the keyboard.
            if (event.nativeEvent.isComposing) {
              return
            }
            if (event.key === 'Enter') {
              save(event.currentTarget.value)
            } else if (event.key === 'Escape') {
              setDoing(null)
            }
          }}
        />
      </li>
    )
  }
  if (doing) {
    return (
      <li className="chat-row is-asking" role="group" aria-label={title}>
        <b>{title}</b>
        <p role={doing === 'failed' ? 'alert' : undefined}>
          {t(doing === 'failed' ? 'deleteChatFailed' : 'deleteChatAsk')}
        </p>
        <div>
          <button
            type="button"
            className="danger"
            disabled={doing === 'delete'}
            onClick={() => {
              setDoing('delete')
              void deleteChat(chat).then((gone) => (gone ? undefined : setDoing('failed')))
            }}
          >
            {t('deleteChat')}
          </button>
          <button type="button" onClick={() => setDoing(null)}>
            {t('cancel')}
          </button>
        </div>
      </li>
    )
  }
  return (
    <li className="chat-row" data-current={current}>
      <button
        type="button"
        className="chat-open"
        aria-current={current ? 'true' : undefined}
        title={title}
        onClick={() => {
          openPastChat(ai.id, tab.entityId)
          props.onOpened()
        }}
      >
        <AiLogo ai={ai} named />
        <span>
          <b>{title}</b>
          <small>
            {sign ? <em data-sign={sign}>{t(SIGNS[sign])}</em> : null}
            {playing ? <ClassSymbol character={playing} size={16} /> : null}
            {[dayOf(tab.createdAt, language, t), character].filter(Boolean).join(' · ')}
          </small>
        </span>
      </button>
      <button
        type="button"
        aria-label={`${t('renameChat')}: ${title}`}
        title={t('renameChat')}
        onClick={() => setDoing('rename')}
      >
        <Pencil size={14} aria-hidden />
      </button>
      <button
        type="button"
        aria-label={`${t('deleteChat')}: ${title}`}
        title={t('deleteChat')}
        onClick={() => setDoing('ask')}
      >
        <Trash2 size={14} aria-hidden />
      </button>
    </li>
  )
}
