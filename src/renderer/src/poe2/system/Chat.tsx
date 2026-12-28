import { useId } from 'react'
import { useText } from '../i18n/use-text'
import { IconButton } from './Button'
import './common.css'
import './side.css'

/** The chat is a column that pushes the screen, never a window over it. */
export function ChatColumn(props: {
  /** The name the person gave to the bot. */
  name: string
  /** `IconButton`s of this chat. */
  tools?: React.ReactNode
  onClose: () => void
  /** The `Bubble`s, and under them the `WriteBox`. */
  children: React.ReactNode
  write: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  const id = useId()
  return (
    <section className="po-chat" aria-labelledby={id}>
      <header>
        <h2 id={id}>{props.name}</h2>
        {props.tools}
        <IconButton symbol="close" name={t('close')} onClick={props.onClose} />
      </header>
      <div className="po-chat-said" role="log">
        {props.children}
      </div>
      {props.write}
    </section>
  )
}

/** What the person said has a light ground, at the right; what the bot said is only text. */
export function Bubble(props: {
  /** The bot that said it; without it, the person did. */
  from?: string
  children: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  const { from, children } = props
  return (
    <div className="po-bubble" data-own={from ? undefined : true}>
      <span className="po-said">{from ? t('sysTheySaid', { name: from }) : t('sysYouSaid')}</span>
      {children}
    </div>
  )
}

/** Where the person writes to the bot. Enter sends, Shift+Enter goes to the next line. */
export function WriteBox(props: {
  label: string
  value: string
  onChange: (value: string) => void
  onSend: () => void
  /** Attach, model, voice: before the button that sends. */
  tools?: React.ReactNode
  disabled?: boolean
  waiting?: boolean
}): React.JSX.Element {
  const { t } = useText()
  const { label, value, onChange, onSend, tools, disabled, waiting } = props
  const ready = value.trim() !== '' && !disabled && !waiting
  return (
    <form
      className="po-write"
      onSubmit={(event) => {
        event.preventDefault()
        if (ready) {
          onSend()
        }
      }}
    >
      <textarea
        aria-label={label}
        placeholder={label}
        rows={1}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          // While a letter is being composed, Enter only accepts it.
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            event.currentTarget.form?.requestSubmit()
          }
        }}
      />
      <div>
        {tools}
        <IconButton
          type="submit"
          symbol="send"
          name={t('send')}
          tip="top"
          raised
          disabled={!ready && !waiting}
          waiting={waiting}
        />
      </div>
    </form>
  )
}
