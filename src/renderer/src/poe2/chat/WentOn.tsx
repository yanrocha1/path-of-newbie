import type { RestartWords } from '../../../../shared/poe2/restart-words'
import type { TextKey } from '../i18n/use-text'
import { useText } from '../i18n/use-text'

const TEXTS: Readonly<Record<RestartWords, TextKey | null>> = {
  asked: 'wentOn',
  told: null,
  refused: 'wentOnRefused',
  unconfirmed: 'wentOnUnsure'
}

/** In place of what Orca writes to the AI, and of its notes, when an answer goes on after the app
 *  closed: they are only in English, and the person wrote none of it. */
export function WentOn({ words }: { words: RestartWords }): React.JSX.Element | null {
  const { t } = useText()
  const text = TEXTS[words]
  return text && <p className="text-xs text-chat-foreground-faint">{t(text)}</p>
}
