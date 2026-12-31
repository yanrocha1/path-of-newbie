import type { Poe2KeptBuild } from '../../../../shared/poe2/build'
import { cutAtWord } from '../../../../shared/poe2/cut-at-word'
import type { Poe2Texts } from '../i18n/use-text'

const DAY_MS = 24 * 60 * 60 * 1000
const NAME_LENGTH = 40

/** "hoje", "ontem" or the day. */
export function usedText({ t, day }: Pick<Poe2Texts, 't' | 'day'>, at: number): string {
  const midnight = new Date().setHours(0, 0, 0, 0)
  return at >= midnight
    ? t('today').toLowerCase()
    : at >= midnight - DAY_MS
      ? t('yesterday').toLowerCase()
      : day(new Date(at).toISOString())
}

/** The name the person gave, else the build's own. */
export const keptName = (
  { t }: Pick<Poe2Texts, 't'>,
  { name, label }: Pick<Poe2KeptBuild, 'name' | 'label'>
): string => label || cutAtWord(name, NAME_LENGTH, '…') || t('yourBuild')

/** Which guide it came from; null when nothing says it. */
export const originText = (
  { t }: Pick<Poe2Texts, 't'>,
  { origin }: Pick<Poe2KeptBuild, 'origin'>
): string =>
  origin.kind === 'code' || !origin.from
    ? t('pastedCode')
    : origin.kind === 'guide'
      ? origin.from
      : t('buildsFile', { name: origin.from })
