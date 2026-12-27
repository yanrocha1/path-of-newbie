import type { Poe2Texts } from '../i18n/use-text'
import type { AiEntry } from './ai-registry'

/** Its name where it stands alone, to be chosen. */
export const aiLabel = (ai: AiEntry, t: Poe2Texts['t']): string =>
  ai.account === 'key' ? t('keyAi') : ai.name
