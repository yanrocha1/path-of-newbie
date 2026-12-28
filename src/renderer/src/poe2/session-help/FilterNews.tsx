import type { NeverSinkState, TodoAbout } from '../../../../shared/poe2/session-help'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import { openSettings } from '../settings/settings-place'
import { Icon } from '../shell/Icon'
import { CleanNews } from './CleanNews'
import { NAMED, troubleText } from './help-words'
import { NeverSinkNews } from './NeverSinkNews'
import { askHelp, useSessionHelp } from './session-help-store'

const RELOAD = {
  build: 'filterReload',
  cleaner: 'cleanDone',
  looser: 'cleanLooser',
  character: 'cleanCharacter'
} as const satisfies Record<Exclude<TodoAbout, 'under'>, TextKey>

const changedText = ({ t }: Poe2Texts, about: TodoAbout, { using }: NeverSinkState): string =>
  about !== 'under'
    ? t(RELOAD[about])
    : using
      ? t('sinkChanged', { version: using })
      : t('sinkChangedOther')

/** The game itself says that the app's filter is not the one that counts. */
function WrongInGame({ isOther }: { isOther: boolean }): React.JSX.Element {
  const { t } = useText()
  const title = t(isOther ? 'filterOther' : 'filterNotLoaded')
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={title}>
        <Icon name="alert" size={32} />
        <div>
          <h2>{title}</h2>
          {t(isOther ? 'filterOtherText' : 'filterReloadText', NAMED)}
        </div>
        <div className="campaign-answers">
          <button
            type="button"
            className="secondary"
            onClick={() => void askHelp((api) => api.seen('filter'))}
          >
            {t(isOther ? 'filterChosen' : 'filterReloaded')}
          </button>
          {isOther ? (
            <button
              type="button"
              className="quiet"
              onClick={() => void askHelp((api) => api.seen('other-filter'))}
            >
              {t('filterOtherWanted')}
            </button>
          ) : null}
        </div>
      </section>
    </div>
  )
}

/** What the person has to do in the game for the filter to count, or why it stopped. */
export function FilterNews(): React.JSX.Element | null {
  const text = useText()
  const { t } = text
  const { state, seenTrouble } = useSessionHelp()
  const filter = state?.filter
  if (!filter?.on) {
    return null
  }
  const { trouble, todo, todoAbout, inGame, cleaning, neverSink } = filter
  // Before the first file nothing stopped: the game was never opened here, and the filter goes in by
  // itself when it is.
  const isWaiting = trouble === 'no-folder' && filter.made === null
  if (trouble && trouble !== seenTrouble && !isWaiting) {
    return (
      <div className="panel-notice">
        <section className="status-notice" aria-label={t('filterStopped')}>
          <Icon name="alert" size={32} />
          <div>
            <h2>{t('filterStopped')}</h2>
            {troubleText(text, trouble)}
          </div>
          <div className="campaign-answers">
            <button
              type="button"
              className="primary"
              onClick={() => {
                useSessionHelp.setState({ seenTrouble: trouble })
                openSettings('filter')
              }}
            >
              {t('filterSee')}
            </button>
            <button
              type="button"
              className="quiet"
              onClick={() => useSessionHelp.setState({ seenTrouble: trouble })}
            >
              {t('filterLater')}
            </button>
          </div>
        </section>
      </div>
    )
  }
  if (!cleaning.asked && neverSink.asked) {
    return <NeverSinkNews now={neverSink} />
  }
  if (!cleaning.asked && inGame) {
    return <WrongInGame isOther={inGame === 'other'} />
  }
  if (cleaning.asked || !todo) {
    // One at a time: a new version waits for what is about how the person plays.
    return cleaning.asked || cleaning.isFresh || cleaning.suggested !== null ? (
      <CleanNews now={cleaning} />
    ) : (
      <NeverSinkNews now={neverSink} />
    )
  }
  const isFirst = todo === 'choose'
  const title = isFirst ? t('filterChoose') : changedText(text, todoAbout, neverSink)
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={title}>
        <Icon name={isFirst ? 'accept' : 'sync'} size={32} />
        <div>
          <h2>{title}</h2>
          {t(isFirst ? 'filterChooseText' : 'filterReloadText', NAMED)}
        </div>
        <div className="campaign-answers">
          <button
            type="button"
            className="secondary"
            onClick={() => void askHelp((api) => api.seen('filter'))}
          >
            {t(isFirst ? 'filterChosen' : 'filterReloaded')}
          </button>
          {todoAbout === 'cleaner' && cleaning.isFresh ? (
            <button
              type="button"
              className="quiet"
              onClick={() => void askHelp((api) => api.clean({ tooMuch: true }))}
            >
              {t('cleanTooMuch')}
            </button>
          ) : null}
          {!isFirst && todoAbout === 'under' && neverSink.before !== null ? (
            <button
              type="button"
              className="quiet"
              onClick={() => void askHelp((api) => api.neverSink('back'))}
            >
              {t('sinkBack')}
            </button>
          ) : null}
        </div>
      </section>
    </div>
  )
}
