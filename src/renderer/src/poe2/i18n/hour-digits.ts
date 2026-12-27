/** "09:05" in Portuguese, "9:05 AM" in English. */
export const hourDigits = (locale: string): '2-digit' | 'numeric' =>
  locale === 'en-US' ? 'numeric' : '2-digit'
