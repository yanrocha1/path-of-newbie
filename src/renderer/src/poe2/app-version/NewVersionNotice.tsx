import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Icon } from '../shell/Icon'
import { updateView } from './update-view'
import { checkDownloaded, closeVersionNotice, downloadVersion, useVersion } from './version-store'
import { FILE_TEXT, notesFor } from './version-words'
import '../styles/poe2-app-version.css'

/** A later version is out: said once, and what to do with the file once its page was opened. */
export function NewVersionNotice(): React.JSX.Element | null {
  const { t } = useText()
  const language = usePoe2Preferences((all) => all.language)
  const { state, file, notOpened } = useVersion()
  const offer = state?.offer
  if (!state?.notice || !offer) {
    return null
  }
  const title = t('versionOut', { version: offer.version })
  const notes = notesFor(offer, language)
  // "Open the file" and "do not open it" are never said together.
  const isWrong = state.opened && file === 'wrong'
  const view = updateView(state, t)
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={title}>
        <Icon name="sync" size={32} />
        <div>
          <h2>{title}</h2>
          {view?.percent == null ? null : (
            <div className="guide-progress">
              <progress aria-label={title} max={100} value={view.percent} />
            </div>
          )}
          {view?.text ? (
            <p
              role={view.percent === null ? 'status' : undefined}
              className={view.isBad ? 'version-bad' : undefined}
            >
              {view.text}
            </p>
          ) : isWrong ? null : state.opened ? (
            <p>{t('versionThen')}</p>
          ) : notes.length > 0 ? (
            <ul className="version-notes">
              {notes.map((note, index) => (
                <li key={index}>
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {file ? (
            <p role="status" className={file === 'right' ? 'version-good' : 'version-bad'}>
              {t(FILE_TEXT[file])}
            </p>
          ) : null}
          {notOpened ? (
            <p role="status" className="version-bad">
              {t('versionNotOpened')}
            </p>
          ) : null}
        </div>
        <div className="campaign-answers">
          {view?.actions.map(({ label, press }, index) => (
            <button
              key={label}
              type="button"
              className={index === 0 && view.percent === null ? 'primary' : 'secondary'}
              onClick={press}
            >
              {t(label)}
            </button>
          ))}
          {!view && (!state.opened || isWrong) ? (
            <button type="button" className="primary" onClick={() => void downloadVersion()}>
              {t('versionDownload')}
            </button>
          ) : null}
          {state.opened && offer.canCheck ? (
            <button type="button" className="secondary" onClick={() => void checkDownloaded()}>
              {t('versionCheck')}
            </button>
          ) : null}
          {view?.canWait === false ? null : (
            <button type="button" className="quiet" onClick={closeVersionNotice}>
              {t(state.opened ? 'versionOk' : 'versionLater')}
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
