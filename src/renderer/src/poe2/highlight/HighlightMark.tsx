import { useText } from '../i18n/use-text'

/** The number that ties a piece to the words in the conversation. */
export function HighlightMark({ number }: { number: number | null }): React.JSX.Element | null {
  const { t } = useText()
  return number === null ? null : (
    <mark data-piece-number={number} role="img" aria-label={t('inConversation', { n: number })}>
      {number}
    </mark>
  )
}
