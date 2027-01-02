import { useMemo } from 'react'
import { useGameWords } from '../game-tip/use-game-words'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { paintingInApp } from './page/painting-files'
import { knownName } from './page/known-names'
import type { PageContext } from './page/page-context'

/** What a page is drawn with here: the app's language, the game's names and the choice of spoilers. */
export function usePageWith(): PageContext {
  const { t } = useText()
  const words = useGameWords()
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const art = usePoe2Preferences((state) => state.art)
  return useMemo(
    () => ({
      t,
      spoilers,
      file: null,
      known: (written) => knownName(written, words),
      painting: (id) => (art === 'off' ? null : paintingInApp(id)),
      own: () => null
    }),
    [t, spoilers, art, words]
  )
}
