import { useText } from '../i18n/use-text'
import { Bot, type BotLook } from './Bot'
import { IconButton, type Look } from './Button'
import { NameTip } from './NameTip'
import './common.css'
import './side.css'

/** A bot in the bar: its drawing, and the name the person gave it under the mouse. */
export function BotButton(
  props: Look & {
    look: BotLook
    name: string
    open?: boolean
    answering?: boolean
    disabled?: boolean
    onPress: () => void
  }
): React.JSX.Element {
  const { t } = useText()
  const { look, name, open, answering, disabled, onPress } = props
  return (
    <NameTip name={name} side="right">
      <button
        type="button"
        className="po-bot-button"
        data-look={props['data-look']}
        aria-label={answering ? t('sysAnswering', { name }) : name}
        aria-expanded={open ?? false}
        aria-busy={answering || undefined}
        disabled={disabled}
        onClick={onPress}
      >
        <Bot look={look} silent moving={answering} />
      </button>
    </NameTip>
  )
}

/** Only symbols: the bots of the person, one more, a problem to report and the settings. Without
 *  an AI there are no bots, and it is the same bar. */
export function LeftBar(props: {
  bots: readonly { id: string; look: BotLook; name: string; answering?: boolean }[]
  open: string | null
  onOpen: (id: string) => void
  onAdd: () => void
  onReport: () => void
  onSettings: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { bots, open, onOpen, onAdd, onReport, onSettings } = props
  return (
    <nav className="po-bar" aria-label={t('sysBots')}>
      {bots.map(({ id, ...bot }) => (
        <BotButton key={id} {...bot} open={id === open} onPress={() => onOpen(id)} />
      ))}
      <IconButton symbol="new" name={t('sysAddBot')} tip="right" onClick={onAdd} />
      <span />
      <IconButton symbol="bug" name={t('sysReport')} tip="right" onClick={onReport} />
      <IconButton symbol="settings" name={t('settings')} tip="right" onClick={onSettings} />
    </nav>
  )
}
