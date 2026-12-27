import { useEffect, useState } from 'react'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { startBring } from '../bring/bring-store'
import { answerLive, useLive } from './live-store'
import { wordsOfAll } from './live-words'
import { movePieces, useOwnPieces } from './own-pieces-store'
import { switchAnswers, useLacksBuild, useSwitchOffer } from './played'

/** The app went along with the character the game showed: said once, with the way back. When something
 *  was kept meanwhile for the one before, it can go to this one too. While `SwitchOffer`
 *  says it all, this only asks of those pieces. */
export function CharacterChanged(): React.JSX.Element | null {
  const text = useText()
  const { t } = text
  const state = useLive((all) => all.state)
  const strayed = useOwnPieces(({ pieces }) => pieces.strayed)
  const seen = useOwnPieces(({ seenChange }) => seenChange)
  const [failed, setFailed] = useState(false)
  const isOfAnother = useLacksBuild()
  const offer = useSwitchOffer()
  const switched = state?.switched ?? null
  const between = switched ?? strayed
  const change = between && [switched?.id, between.from, between.to].join('|')
  const [from, to] = [between?.from, between?.to].map((id) =>
    state?.characters.find((one) => one.id === id)
  )
  const pieces = from && to && strayed?.from === from.id && strayed.to === to.id ? strayed.worn : []
  const isSaidThere =
    offer !== null &&
    offer.question !== switchAnswers.read() &&
    switched !== null &&
    pieces.length === 0
  useEffect(() => {
    // Nor does it come once the build was changed.
    if (isSaidThere) {
      useOwnPieces.setState({ seenChange: change })
    }
  }, [isSaidThere, change])
  if (!from || !to || change === seen || isSaidThere) {
    return null
  }
  const close = (): void => useOwnPieces.setState({ seenChange: change })
  const after = (done: Promise<boolean>): void =>
    void done.then((isDone) => {
      setFailed(!isDone)
      if (isDone) {
        close()
      }
    })
  const names = pieces.map(({ name }) => name ?? t('copiedUnnamed')).join(', ')
  const words = wordsOfAll(text, state?.characters ?? [])
  const [before, now] = [from, to].map(({ id }) => words.get(id) || t('piecesOther')) as [
    string,
    string
  ]
  const title = switched ? t('changedTo', { character: now }) : t('piecesWhose')
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={title}>
        <Icon name="overview" size={32} />
        <div>
          <h2>{title}</h2>
          {pieces.length > 0
            ? t('changedPieces', { character: before, list: names })
            : t('changedText')}
          {switched && isOfAnother ? <p>{t('besideOtherBuild')}</p> : null}
          {failed ? <p role="alert">{t('liveFailed')}</p> : null}
        </div>
        <div className="campaign-answers">
          {switched && isOfAnother ? (
            <button
              type="button"
              className="primary"
              onClick={() => {
                close()
                startBring()
              }}
            >
              {t('besideBring')}
            </button>
          ) : null}
          {pieces.length > 0 ? (
            <button
              type="button"
              className="primary"
              onClick={() => after(movePieces({ from: from.id, to: to.id, slot: null }))}
            >
              {t('changedPass', { character: now })}
            </button>
          ) : null}
          {switched ? (
            <button
              type="button"
              className="secondary"
              onClick={() => after(answerLive({ question: null, option: from.id }))}
            >
              {t('changedBack', { character: before })}
            </button>
          ) : null}
          <button
            type="button"
            className={pieces.length > 0 || switched ? 'quiet' : 'secondary'}
            onClick={close}
          >
            {t(pieces.length > 0 ? 'changedLeave' : 'changedOk')}
          </button>
        </div>
      </section>
    </div>
  )
}
