import { useText } from '../i18n/use-text'

/** In place of Orca's own note of a stop, which is only in English. */
export function AnswerStopped(): React.JSX.Element {
  const { t } = useText()
  return <p className="text-xs text-chat-foreground-faint">{t('answerStopped')}</p>
}
