import type { NeverSinkAsked, NeverSinkState } from '../../../../shared/poe2/session-help'
import { useText } from '../i18n/use-text'
import type { Poe2Texts } from '../i18n/texts'
import { useShellPlace } from '../shell/shell-place'
import { CleanCard } from './CleanNews'
import { baseName } from './help-words'
import { askHelp } from './session-help-store'
import { useAfterAnswer } from './use-after-answer'

function askedWords(
  text: Poe2Texts,
  asked: NeverSinkAsked
): { title: string; lines: readonly string[] } {
  const { t } = text
  switch (asked.to) {
    case 'newest':
      return {
        title: t('sinkAskedNewest', { version: asked.version }),
        lines: [t('sinkAskedNewestText')]
      }
    case 'back':
      return {
        title: t('sinkAskedBack'),
        lines: [t('sinkBackTo', { name: baseName(text, asked.before) })]
      }
    case 'carry':
      return {
        title: t('sinkAskedCarry', { version: asked.version }),
        lines: [t('sinkAskedCarryText', { n: asked.blocks, name: asked.from })]
      }
  }
}

/** A later version of the filter under the app's, or what the AI asked of it for the person. */
export function NeverSinkNews({ now }: { now: NeverSinkState }): React.JSX.Element | null {
  const text = useText()
  const { t } = text
  const { asked, offer, isNews, isGetting, notGotten, hasOwnBlocks } = now
  const isPlaying = useShellPlace(({ tab }) => tab === 'playing')
  const about = asked ? `asked ${asked.to}` : isNews && isPlaying ? offer : null
  const isShown = useAfterAnswer(about)
  if (about === null || !isShown) {
    return null
  }
  const press = (what: 'use' | 'later' | 'yes' | 'no') => () =>
    void askHelp((api) => api.neverSink(what))
  if (asked) {
    return (
      <CleanCard
        icon="filter"
        {...askedWords(text, asked)}
        main={{ words: t('sinkAskedYes'), press: press('yes') }}
        other={{ words: t('filterLater'), press: press('no') }}
        isQuestion
      />
    )
  }
  return (
    <CleanCard
      icon="filter"
      title={t('sinkOut', { version: offer ?? '' })}
      lines={[
        ...(notGotten ? [t('sinkNotGotten')] : []),
        ...(hasOwnBlocks ? [t('sinkOwnBlocks')] : [])
      ]}
      main={{ words: t(isGetting ? 'sinkGetting' : 'sinkUse'), press: press('use') }}
      other={{ words: t('filterLater'), press: press('later') }}
      isQuestion
      isBusy={isGetting}
    />
  )
}
