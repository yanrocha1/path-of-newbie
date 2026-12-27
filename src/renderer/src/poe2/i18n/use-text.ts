import { useMemo } from 'react'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { textsIn, type Poe2Texts } from './texts'

export type { Localized, Poe2Texts, TextKey } from './texts'

export function useText(): Poe2Texts {
  const language = usePoe2Preferences((state) => state.language)
  return useMemo(() => textsIn(language), [language])
}
