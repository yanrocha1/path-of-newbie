import { useState } from 'react'
import type { LiveOption, OwnSlot } from '../../../../shared/poe2/live'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { answerLive, useLive } from './live-store'
import { wordsOfAll } from './live-words'
import { answerLater, givePieces, movePieces, useOwnPieces, WHO } from './own-pieces-store'

/** The rest of a long list is one line, and the panel stays short. */
const MOST_NAMES = 4

/** The character whose pieces are shown, in words. Null with no other one to take it for. */
export function usePiecesOwner(): string | null {
  const text = useText()
  const character = useOwnPieces(({ pieces }) => pieces.character)
  const characters = useLive(({ state }) => state?.characters) ?? []
  return character !== null && characters.length > 1
    ? (wordsOfAll(text, characters).get(character) ?? null)
    : null
}

/** Whose the pieces here are, with one press to change it. */
export function PiecesOwner({
  words
}: {
  words: 'piecesOf' | 'wearFor'
}): React.JSX.Element | null {
  const { t } = useText()
  const owner = usePiecesOwner()
  const [isChanging, setIsChanging] = useState(false)
  if (!owner) {
    return null
  }
  return (
    <span className="piece-owner">
      <span>{t(words, { character: owner })}</span>{' '}
      <button
        type="button"
        className="quiet"
        aria-expanded={isChanging}
        onClick={() => setIsChanging(!isChanging)}
      >
        {t('piecesChange')}
      </button>
      {isChanging ? (
        <span className="campaign-answers" role="group" aria-label={t('piecesWho')}>
          <WhoPlays onlyOthers onDone={() => setIsChanging(false)} />
        </span>
      ) : null}
    </span>
  )
}

/** The characters it may be, each a button. What the person was about to keep waits for this. */
export function WhoPlays(props: { onlyOthers?: boolean; onDone?: () => void }): React.JSX.Element {
  const text = useText()
  const { t } = text
  const question = useLive(({ state }) => state?.question ?? null)
  const characters = useLive(({ state }) => state?.characters)
  const [failed, setFailed] = useState(false)
  const playing = useOwnPieces(({ pieces }) => pieces.character)
  const all: readonly LiveOption[] = question?.options ?? characters ?? []
  const options = props.onlyOthers ? all.filter(({ id }) => id !== playing) : all
  if (options.length === 0) {
    return <span role="status">{t('liveReading')}</span>
  }
  const words = wordsOfAll(text, all)
  return (
    <>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className="secondary"
          onClick={() =>
            void answerLive({ question: question?.id ?? null, option: option.id }).then((done) => {
              setFailed(!done)
              if (done) {
                props.onDone?.()
              }
            })
          }
        >
          {words.get(option.id) || t('piecesOther')}
        </button>
      ))}
      {failed ? <span role="alert">{t('liveFailed')}</span> : null}
    </>
  )
}

/** A kept piece that is of another of the person's characters goes to that one. */
export function PassPiece({ slot }: { slot: OwnSlot }): React.JSX.Element | null {
  const text = useText()
  const { t } = text
  const from = useOwnPieces(({ pieces }) => pieces.character)
  const characters = useLive(({ state }) => state?.characters) ?? []
  const [isAsking, setIsAsking] = useState(false)
  const [failed, setFailed] = useState(false)
  const others = characters.filter(({ id }) => id !== from)
  const words = wordsOfAll(text, characters)
  if (from === null || others.length === 0) {
    return null
  }
  if (!isAsking) {
    return (
      <button type="button" onClick={() => setIsAsking(true)}>
        {t('piecePass')}
      </button>
    )
  }
  return (
    <span className="campaign-answers" role="group" aria-label={t('piecePass')}>
      {others.map((option) => (
        <button
          key={option.id}
          type="button"
          className="secondary"
          onClick={() =>
            void movePieces({ from, to: option.id, slot }).then((done) => setFailed(!done))
          }
        >
          {words.get(option.id) || t('piecesOther')}
        </button>
      ))}
      {failed ? <span role="alert">{t('liveFailed')}</span> : null}
    </span>
  )
}

/** Whose the pieces kept without a character are. Until it is answered nothing counts them. */
export function UnclaimedAnswers(): React.JSX.Element | null {
  const text = useText()
  const { t } = text
  const unclaimed = useOwnPieces(({ pieces }) => pieces.unclaimed)
  const characters = useLive(({ state }) => state?.characters) ?? []
  const [failed, setFailed] = useState(false)
  if (!unclaimed) {
    return null
  }
  const words = wordsOfAll(text, characters)
  const give = (to: string | null): void =>
    void givePieces({ from: unclaimed.id, to }).then((done) => setFailed(!done))
  return (
    <>
      {characters.map((option) => (
        <button key={option.id} type="button" className="secondary" onClick={() => give(option.id)}>
          {words.get(option.id) || t('piecesOther')}
        </button>
      ))}
      <button type="button" className="quiet" onClick={() => give(null)}>
        {t('piecesNobody')}
      </button>
      {failed ? <span role="alert">{t('liveFailed')}</span> : null}
    </>
  )
}

export function useUnclaimedWords(): string | null {
  const { t } = useText()
  const worn = useOwnPieces(({ pieces }) => pieces.unclaimed?.worn)
  if (!worn) {
    return null
  }
  const names = worn.slice(0, MOST_NAMES).map(({ name }) => name ?? t('copiedUnnamed'))
  const more = worn.length - names.length
  return t(more > 0 ? 'piecesWhoseMore' : 'piecesWhoseText', { list: names.join(', '), n: more })
}

/** Asked only when the answer changes something: there are pieces kept, or one about to be. */
export function PiecesQuestion(): React.JSX.Element | null {
  const { t } = useText()
  const unclaimedWords = useUnclaimedWords()
  const { pieces, waiting, later } = useOwnPieces()
  // With a question of the game's log there is already a notice, and its answer is this one.
  // The one played last is gone, and nothing tells yet which of the others it is.
  const isNobody = useLive(
    ({ state }) =>
      state !== null &&
      state.characters.length > 0 &&
      state.character === null &&
      // Said already: none of those the app knows.
      state.saidBuild === undefined
  )
  const isWho = pieces.whose === 'unsure' && isNobody && (pieces.everyone > 0 || waiting !== null)
  const about = isWho ? WHO : pieces.whose === 'unsure' ? null : (pieces.unclaimed?.id ?? null)
  if (about === null || (later === about && waiting === null)) {
    return null
  }
  const title = t(isWho ? 'piecesWho' : 'piecesWhose')
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={title}>
        <Icon name="overview" size={32} />
        <div>
          <h2>{title}</h2>
          {isWho ? t('piecesWhoText') : unclaimedWords}
        </div>
        <div className="campaign-answers">
          {isWho ? <WhoPlays /> : <UnclaimedAnswers />}
          <button type="button" className="quiet" onClick={() => answerLater(about)}>
            {t('notNow')}
          </button>
        </div>
      </section>
    </div>
  )
}
