import { useEffect, useState } from 'react'
import { keptName } from '../build/kept-words'
import { forgetImportError, switchToBuild, useBuild } from '../build/current-build'
import { useText } from '../i18n/use-text'
import { ClassSymbol } from '../art/ClassSymbol'
import { useLive } from './live-store'
import { optionWords } from './live-words'
import {
  isSureOf,
  switchAnswers as answers,
  useBuildToOpen,
  usePlayed,
  useSwitchOffer
} from './played'

/** The person came into the game with a character of another build of theirs: offered
 *  once, and never changed without them. */
export function SwitchOffer(): React.JSX.Element | null {
  const text = useText()
  const { t } = text
  const state = useLive((all) => all.state)
  const toOpen = useBuildToOpen()
  const offer = useSwitchOffer()
  const isReading = useBuild((all) => all.reading)
  const who = usePlayed()
  const [answered, setAnswered] = useState(answers.read)
  const [failed, setFailed] = useState(false)

  // Back with the character of this build: the next time is another time.
  const isBack = isSureOf(state) && who.is === 'build' && !toOpen
  useEffect(() => {
    if (isBack) {
      answers.keep(null)
      setAnswered(null)
      setFailed(false)
    }
  }, [isBack])

  const [shown] = state?.characters ?? []
  if (!offer || !shown || answered === offer.question) {
    return null
  }
  const { match, question } = offer
  const title = t('changedTo', {
    character: optionWords(text, { ...shown, points: null }) || match.className
  })
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={title}>
        <ClassSymbol character={match} size={32} />
        <div>
          <h2>{title}</h2>
          {t('switchOffer', { build: keptName(text, match) })}
          {failed ? <p role="alert">{t('switchFailed')}</p> : null}
        </div>
        <div className="campaign-answers">
          <button
            type="button"
            className="primary"
            disabled={isReading}
            onClick={() =>
              void switchToBuild(match.id).then((isDone) => {
                forgetImportError()
                setFailed(!isDone)
              })
            }
          >
            {t('switchYes')}
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              answers.keep(question)
              setAnswered(question)
            }}
          >
            {t('switchNo')}
          </button>
        </div>
      </section>
    </div>
  )
}
