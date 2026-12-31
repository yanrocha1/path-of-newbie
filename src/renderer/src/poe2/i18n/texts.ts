import type { Poe2Language } from '../preferences/preferences-store'
import { en } from './en'
import { pt, type Poe2Text } from './pt'

export type Localized = Readonly<Record<Poe2Language, string>>
export type TextKey = keyof Poe2Text

const CATALOGS: Record<Poe2Language, Poe2Text> = { pt, en }
const LOCALES: Record<Poe2Language, string> = { pt: 'pt-BR', en: 'en-US' }

export type Poe2Texts = {
  t: (key: TextKey, values?: Readonly<Record<string, string | number>>) => string
  /** Picks the current language of a data text. */
  l: (text: Localized) => string
  n: (value: number, digits?: number) => string
  /** A day and its month. */
  day: (date: string) => string
  /** The day, its month and the time. */
  moment: (at: number) => string
}

export function textsIn(language: Poe2Language): Poe2Texts {
  return {
    t: (key, values = {}) =>
      CATALOGS[language][key].replace(/\{(\w+)\}/g, (match, name: string) =>
        name in values ? String(values[name]) : match
      ),
    l: (text) => text[language],
    n: (value, digits = 0) =>
      value.toLocaleString(LOCALES[language], { maximumFractionDigits: digits }),
    day: (date) =>
      new Date(date).toLocaleDateString(LOCALES[language], { day: '2-digit', month: '2-digit' }),
    moment: (at) =>
      new Date(at).toLocaleString(LOCALES[language], {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      })
  }
}
