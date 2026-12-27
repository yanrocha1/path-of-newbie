import type { Poe2Texts } from '../i18n/use-text'

/** A level the file does not say is told as such, never as the one the engine used. */
export function levelText({ t }: Pick<Poe2Texts, 't'>, level: number | null): string {
  return level === null ? t('levelUnsaid') : t('level', { n: level })
}
