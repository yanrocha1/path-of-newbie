import { useAtlasData } from '../atlas/atlas-data'
import { useHasAtlasAnswers } from '../atlas/atlas-store'
import { useText, type TextKey } from '../i18n/use-text'
import {
  isForgetUnfinished,
  updatePreferences,
  usePoe2Preferences
} from '../preferences/preferences-store'
import { Icon } from '../shell/Icon'
import { forgetMe, useForgetAsked } from './forget-me'

/** A "forget me" the app closed in the middle of. Nothing goes on by itself: only the press erases,
 *  and what it erases is said before. */
export function UnfinishedForget(): React.JSX.Element | null {
  const { t } = useText()
  const choices = usePoe2Preferences()
  const { asked, finishing } = useForgetAsked()
  // Until the answers are read, nobody can say whether there are some.
  const isAtlasRead = useAtlasData((state) => state.pointsRead)
  const hasAtlasAnswers = useHasAtlasAnswers()
  if (!isForgetUnfinished(choices) || !isAtlasRead || (asked && !finishing)) {
    return null
  }
  const left: readonly TextKey[] = [
    ...(choices.nickname || choices.agentName || choices.aboutMe
      ? (['forgetHalfProfile'] as const)
      : []),
    ...(hasAtlasAnswers ? (['forgetHalfAtlas'] as const) : []),
    // Always said: some may be written while this is on the screen.
    'forgetHalfUnsent',
    'forgetHalfCopies'
  ]
  const list = new Intl.ListFormat(choices.language).format(left.map((key) => t(key)))
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={t('forgetHalf')}>
        <Icon name="alert" size={32} />
        <div role={finishing === 'failed' ? 'alert' : undefined}>
          <h2>{t('forgetHalf')}</h2>
          {finishing === 'failed' ? t('forgetMeFailed') : t('forgetHalfText', { list })}
        </div>
        <div className="campaign-answers">
          <button
            type="button"
            className="primary"
            disabled={finishing === 'busy'}
            onClick={() => {
              useForgetAsked.setState({ finishing: 'busy' })
              void forgetMe().then((all) =>
                useForgetAsked.setState({ finishing: all ? null : 'failed' })
              )
            }}
          >
            {t('forgetHalfFinish')}
          </button>
          <button
            type="button"
            className="quiet"
            disabled={finishing === 'busy'}
            onClick={() => updatePreferences({ storageRenewed: true })}
          >
            {t('forgetHalfKeep')}
          </button>
        </div>
      </section>
    </div>
  )
}
