import { ChevronDown } from 'lucide-react'
import { useText } from '../i18n/use-text'

/** A notice that would take the place of the messages: its title, and a press shows the rest. */
export function NoticeLine(props: { title: string; onOpen: () => void }): React.JSX.Element {
  const { t } = useText()
  return (
    <button type="button" className="notice-line" title={props.title} onClick={props.onOpen}>
      <span>{props.title}</span>
      <b>{t('noticeOpen')}</b>
      <ChevronDown size={16} aria-hidden />
    </button>
  )
}
