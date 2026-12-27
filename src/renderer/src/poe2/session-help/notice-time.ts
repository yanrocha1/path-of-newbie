import { hourDigits } from '../i18n/hour-digits'
import type { Poe2Texts } from '../i18n/texts'

/** The hour today, and the day too before that. */
export function noticeTime(at: number, { l }: Poe2Texts, now = Date.now()): string {
  const isToday = new Date(at).toDateString() === new Date(now).toDateString()
  const locale = l({ pt: 'pt-BR', en: 'en-US' })
  return new Intl.DateTimeFormat(locale, {
    hour: hourDigits(locale),
    minute: '2-digit',
    ...(!isToday && { day: '2-digit', month: '2-digit' })
  }).format(at)
}
