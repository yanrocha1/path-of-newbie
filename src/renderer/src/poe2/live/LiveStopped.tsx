import { useEffect } from 'react'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { chooseGameFolder, useLive } from './live-store'
import { folderMayHelp, troubleWords } from './live-words'

/** The person asked the app to follow the game and it no longer can: said once each time it stops. */
export function LiveStopped(): React.JSX.Element | null {
  const text = useText()
  const { t } = text
  const state = useLive((all) => all.state)
  const trouble = state?.trouble ?? null
  const seen = useLive((all) => all.seenTrouble)
  useEffect(() => {
    if (state && !trouble) {
      useLive.setState({ seenTrouble: null })
    }
  }, [state, trouble])
  // While the person was not told that the app follows the game, that notice says this too.
  if (!state || !trouble || trouble === seen || state.untold) {
    return null
  }
  // One never found was never followed.
  const title = t(trouble === 'no-game' && !state.character ? 'liveNotFound' : 'liveStopped')
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={title}>
        <Icon name="overview" size={32} />
        <div>
          <h2>{title}</h2>
          {troubleWords(text, state)}
        </div>
        <div className="campaign-answers">
          {folderMayHelp(state) ? (
            <button type="button" className="primary" onClick={() => void chooseGameFolder()}>
              {t('liveChooseFolder')}
            </button>
          ) : null}
          <button
            type="button"
            className={folderMayHelp(state) ? 'quiet' : 'secondary'}
            onClick={() => useLive.setState({ seenTrouble: trouble })}
          >
            {t('liveStoppedOk')}
          </button>
        </div>
      </section>
    </div>
  )
}
