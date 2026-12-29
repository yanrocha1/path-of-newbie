import { textsIn, type TextKey } from '../i18n/texts'
import { usePoe2Preferences } from '../preferences/preferences-store'

/** Why a rule of ours refused, for Orca's own notices. */
export const ruleWords = (key: TextKey): string =>
  textsIn(usePoe2Preferences.getState().language).t(key)
