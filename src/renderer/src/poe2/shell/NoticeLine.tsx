import { ChevronDown } from 'lucide-react'
import { useText } from '../i18n/use-text'

/** A notice that would take the place of the messages: its title, and a press shows the rest. */
export function NoticeLine(props: {
  title: string
  onOpen: () => void
  /** The answer most people give, without opening it. */
  quick?: string | null
  onQuick?: () => void
}): React.JSX.Element {
  const { title, quick, onOpen, onQuick } = props
  const { t } = useText()
  const line = (
    <button type="button" className="notice-line" title={title} onClick={onOpen}>
      <span>{title}</span>
      {quick ? null : <b>{t('noticeOpen')}</b>}
      <ChevronDown size={16} aria-hidden />
    </button>
  )
  return quick ? (
    <div className="notice-quick">
      {line}
      <button type="button" className="secondary" onClick={onQuick}>
        {quick}
      </button>
    </div>
  ) : (
    line
  )
}
