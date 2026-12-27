import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useBuild } from './current-build'
import { useFollowed } from './followed-build'
import { useKeptBuilds } from './kept-builds'

const LOCALES = { pt: 'pt-BR', en: 'en-US' } as const

/** Where the build came from and when, so an old one is easy to notice. */
export function useBuildSource(): string | null {
  const { t } = useText()
  const language = usePoe2Preferences((state) => state.language)
  const source = useBuild((state) => state.build?.source)
  const readAt = useFollowed(({ state }) => state?.readAt ?? null)
  const broughtAt = useKeptBuilds(({ kept }) => kept.find((one) => one.current)?.broughtAt)
  if (!source) {
    return null
  }
  const from =
    source.kind === 'link'
      ? source.site
      : source.kind === 'code' || !source.fileName
        ? t('pastedCode')
        : source.fileName
  // One that is followed is as new as the last reading that is in it.
  const date = new Date(readAt ?? broughtAt ?? source.importedAt).toLocaleDateString(
    LOCALES[language]
  )
  return t('buildFrom', { from, date })
}
