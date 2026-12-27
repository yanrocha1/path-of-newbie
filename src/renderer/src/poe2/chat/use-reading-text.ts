import { useText } from '../i18n/use-text'
import type { Reading } from './current-chat'

const TEXTS = {
  earlier: 'chatReadEarlier',
  'other-build': 'chatReadOther',
  spoilers: 'chatReadSpoilers',
  forgot: 'chatReadForgot'
} as const

/** Why the conversation on the screen is there to read, in one sentence. */
export function useReadingText(reading: Reading | null): string | null {
  const { t } = useText()
  return reading && t(TEXTS[reading.why], { build: reading.label ?? '' })
}
