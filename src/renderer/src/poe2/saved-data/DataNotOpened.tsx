import { useEffect, useState } from 'react'
import type { SavedPart, SavedProblem } from '../../../../shared/poe2/saved-data'
import { useText, type TextKey } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Icon } from '../shell/Icon'

const PARTS: Readonly<Record<SavedPart, TextKey>> = {
  build: 'dataBuild',
  atlas: 'dataAtlas',
  game: 'dataGame',
  choices: 'dataChoices',
  chats: 'dataChats',
  accounts: 'dataAccounts'
}

/** Something the person saved did not open. It was kept, and here is the way back to its copy. */
export function DataNotOpened(): React.JSX.Element | null {
  const { t } = useText()
  const language = usePoe2Preferences((choices) => choices.language)
  const [problems, setProblems] = useState<readonly SavedProblem[]>([])
  const [doing, setDoing] = useState<'busy' | 'failed' | null>(null)
  useEffect(() => {
    let isGone = false
    window.api.poe2SavedData?.get().then(
      (found) => {
        if (!isGone) {
          setProblems(found)
        }
      },
      (error: unknown) => console.error('[poe2] the saved data was not asked about', error)
    )
    return () => {
      isGone = true
    }
  }, [])
  if (problems.length === 0) {
    return null
  }
  const names = (some: readonly SavedProblem[]): string =>
    new Intl.ListFormat(language).format(some.map(({ part }) => t(PARTS[part])))
  const lost = problems.filter(({ isBack }) => !isBack)
  const back = problems.filter(({ isBack }) => isBack)
  const [copy] = lost.flatMap(({ copyFrom }) => copyFrom ?? []).toSorted()
  const run = (action: () => Promise<unknown>, isDone: (result: unknown) => void): void => {
    setDoing('busy')
    action().then(isDone, (error: unknown) => {
      console.error('[poe2] the answer about the saved data was not kept', error)
      setDoing('failed')
    })
  }
  const title = t(lost.length > 0 ? 'dataNotOpened' : 'dataAccountsBack')
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={title}>
        <Icon name="alert" size={32} />
        <div>
          <h2>{title}</h2>
          {lost.length > 0 ? <p>{t('dataNotOpenedText', { list: names(lost) })}</p> : null}
          {back.length > 0 ? <p>{t('dataIsBack', { list: names(back) })}</p> : null}
          {copy ? <p className="muted">{t('dataGoBackHint')}</p> : null}
          {doing === 'failed' ? <p role="alert">{t('dataFailed')}</p> : null}
        </div>
        <div className="campaign-answers">
          {copy ? (
            <button
              type="button"
              className="primary"
              disabled={doing === 'busy'}
              onClick={() =>
                run(
                  () => window.api.poe2SavedData.goBack(),
                  // Until the app closes, nothing else is to be pressed.
                  (isGoing) => setDoing(isGoing ? 'busy' : 'failed')
                )
              }
            >
              {t('dataGoBack', { date: new Date(copy).toLocaleDateString(language) })}
            </button>
          ) : null}
          <button
            type="button"
            className="secondary"
            disabled={doing === 'busy'}
            onClick={() =>
              run(
                () => window.api.poe2SavedData.leave(),
                () => setProblems([])
              )
            }
          >
            {t(copy ? 'dataLeave' : 'dataOk')}
          </button>
        </div>
      </section>
    </div>
  )
}
