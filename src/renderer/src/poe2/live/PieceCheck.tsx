import { useCallback, useEffect, useRef, useState } from 'react'
import { isUnidentified, type CopiedKind } from '../../../../shared/poe2/copied-item'
import {
  kindsIn,
  onlySecond,
  placesFor,
  usualPlaces,
  type OwnSlot
} from '../../../../shared/poe2/live'
import { ownArt } from '../build/piece-art'
import { useBuild } from '../build/current-build'
import { ownLevelNow } from '../build/shown-character'
import { turnCopiedItem, useCopiedItem } from '../copied-item/copied-item-store'
import { useText } from '../i18n/use-text'
import { useDialog } from '../shell/dialog'
import { useLive } from './live-store'
import { takeAllOff, undoWear, useOwnPieces, wearPieces } from './own-pieces-store'
import { PieceBoard, type BoardPiece } from './PieceBoard'
import { changeCopies, useCopies, type Copied } from './piece-draft'
import { heldTogether, moved, movesOf } from './piece-moves'
import { SLOT_WORDS } from './slot-words'
import {
  PassPiece,
  PiecesOwner,
  UnclaimedAnswers,
  useUnclaimedWords,
  WhoPlays
} from './WhosePieces'
import '../styles/poe2-live.css'

type Placed<T> = T & { readonly slot: OwnSlot }

/** People do wear two rings that are the same in every word; two of anything else would be odd. */
const isTwin = (
  before: readonly Placed<{ readonly text: string }>[],
  text: string,
  places: readonly OwnSlot[]
): boolean =>
  places.includes('Ring 2') &&
  before.filter((one) => one.text === text).length === 1 &&
  !places.every((place) => before.some((one) => one.slot === place))

/** Each copy goes to the next free place of its kind; one more than fits takes the last one's. The
 *  same item again changes nothing, but a ring goes to the other hand too while that is free. */
export function placed<T extends { readonly text: string }>(
  before: readonly Placed<T>[],
  next: T,
  places: readonly OwnSlot[]
): readonly Placed<T>[] {
  const isAgain = before.some(({ text }) => text === next.text)
  if (places.length === 0 || (isAgain && !isTwin(before, next.text, places))) {
    return before
  }
  const slot = places.find((place) => !before.some((one) => one.slot === place)) ?? places.at(-1)!
  return [...before.filter((one) => one.slot !== slot), { ...next, slot }]
}

/** The first set, but for what the build asks for only in the second. */
function placesByBuild(kind: CopiedKind | null): readonly OwnSlot[] {
  const { build } = useBuild.getState()
  const isHeld = placesFor(kind).some((slot) => slot.endsWith('Swap'))
  const second = build && isHeld ? onlySecond(kind, kindsIn(build, ownLevelNow())) : []
  return second.length > 0 ? second : usualPlaces(kind)
}

/** The person copies in the game each piece they wear, in any order, and keeps them with one press. */
export function PieceCheck(): React.JSX.Element {
  const { t } = useText()
  const { close } = useDialog()
  const hasBuild = useBuild((state) => state.build !== null)
  const isOn = useCopiedItem(({ state }) => state?.on === true)
  const card = useCopiedItem(({ state }) => state?.card ?? null)
  const { worn, canUndo, whose, character } = useOwnPieces((state) => state.pieces)
  const isAsked = useLive(({ state }) => (state?.question ?? null) !== null)
  const unclaimed = useUnclaimedWords()
  // The one that was there before this opened was not copied for it, and each copy counts once.
  const seen = useRef(card?.id)
  const copied = useCopies()
  const [pressed, setPressed] = useState<OwnSlot | null>(null)
  const [failed, setFailed] = useState(false)
  // What was chosen on the board was of the character before.
  const [pressedFor, setPressedFor] = useState(character)
  if (character !== pressedFor) {
    setPressedFor(character)
    setPressed(null)
  }
  useEffect(() => {
    if (card && card.id !== seen.current) {
      seen.current = card.id
      const { name, base, said, kind, rarity } = card.head
      changeCopies((before) =>
        heldTogether(
          placed(
            before,
            {
              id: card.id,
              text: card.text,
              name: said?.name ?? name,
              kind,
              rarity,
              art: ownArt({ name, base, rarity }),
              partly: card.missed.length > 0
            },
            placesByBuild(kind)
          )
        )
      )
      setPressed(null)
    }
    // Of a game in English only the engine says which lines it does not read, and it does so later.
    if (card?.result?.unread) {
      const { id } = card
      changeCopies((before) =>
        before.some((one) => one.id === id && !one.partly)
          ? before.map((one) => (one.id === id ? { ...one, partly: true } : one))
          : before
      )
    }
  }, [card])
  const last = copied.at(-1)
  const chosen = pressed ?? last?.slot ?? null
  const nameOf = (piece: Pick<BoardPiece, 'name'>): string => piece.name ?? t('copiedUnnamed')
  const now = copied.find(({ slot }) => slot === chosen)
  const old = worn.find(({ slot }) => slot === chosen)
  const twin = last && copied.some((one) => one !== last && one.text === last.text) ? last : null
  const wordsOf = (some: Copied): string => some.map(({ slot }) => t(SLOT_WORDS[slot])).join(', ')
  const partly = copied.filter((one) => one.partly)
  const hidden = copied.filter(({ text }) => isUnidentified(text))
  if (!hasBuild || !isOn) {
    return (
      <div className="live-consent">
        <p>{t(hasBuild ? 'checkNeedsCopy' : 'liveNoTarget')}</p>
        {hasBuild ? <p className="muted">{t('setCopiedText')}</p> : null}
        <div className="campaign-answers">
          {hasBuild ? (
            <button type="button" className="primary" onClick={() => void turnCopiedItem(true)}>
              {t('liveTurnOn')}
            </button>
          ) : null}
          <button type="button" className={hasBuild ? 'quiet' : 'secondary'} onClick={close}>
            {t('notNow')}
          </button>
        </div>
      </div>
    )
  }
  const save = async (): Promise<void> => {
    if (await wearPieces(copied.map(({ slot, text }) => ({ slot, text })))) {
      changeCopies((now) => (now === copied ? [] : now))
      close()
    } else {
      setFailed(true)
    }
  }
  return (
    <div className="piece-check">
      {whose === 'unsure' ? (
        <div className="piece-owner" role="group" aria-label={t('piecesWho')}>
          <p>
            <b>{t('piecesWho')}</b> {t(isAsked ? 'liveAskText' : 'piecesWhoText')}
          </p>
          <div className="campaign-answers">
            <WhoPlays />
          </div>
        </div>
      ) : (
        <PiecesOwner words="piecesOf" />
      )}
      {whose !== 'unsure' && unclaimed ? (
        <div className="piece-owner" role="group" aria-label={t('piecesWhose')}>
          <p>
            <b>{t('piecesWhose')}</b> {unclaimed}
          </p>
          <div className="campaign-answers">
            <UnclaimedAnswers />
          </div>
        </div>
      ) : null}
      <p>{t('checkHow')}</p>
      <PieceBoard
        copied={new Map(copied.map((one) => [one.slot, one]))}
        kept={new Map(worn.map((one) => [one.slot, { ...one, art: ownArt(one) }]))}
        chosen={chosen}
        onChoose={setPressed}
      />
      <div className="piece-keep">
        <div className="piece-said" role="status">
          {chosen && (now || old) ? (
            <>
              <small>
                {t(SLOT_WORDS[chosen])}
                {now ? null : ` · ${t('checkOld')}`}
              </small>
              <p>
                {now && old ? (
                  <>
                    <s>{nameOf(old)}</s> <span aria-hidden="true">→</span>{' '}
                  </>
                ) : null}
                <b>{nameOf(now ?? old!)}</b>
              </p>
              {now && now === twin ? (
                <small>{t('checkTwin', { place: t(SLOT_WORDS[twin.slot]) })}</small>
              ) : null}
              {now ? (
                <button
                  type="button"
                  onClick={() => {
                    changeCopies((before) => before.filter((one) => one.slot !== chosen))
                    setPressed(null)
                  }}
                >
                  {t('wearUndo')}
                </button>
              ) : (
                <PassPiece key={chosen} slot={chosen} />
              )}
              {now && movesOf(copied, now.slot).length > 0 ? (
                <span className="piece-answers">
                  {movesOf(copied, now.slot).map((place) => (
                    <button
                      key={place}
                      type="button"
                      onClick={() => {
                        changeCopies((before) => moved(before, now.slot, place))
                        setPressed(place)
                      }}
                    >
                      {t('checkMove', { place: t(SLOT_WORDS[place]) })}
                    </button>
                  ))}
                </span>
              ) : null}
            </>
          ) : (
            <p>{t(worn.length > 0 ? 'checkKeptOnes' : 'checkNone')}</p>
          )}
        </div>
        {partly.length > 0 ? (
          <p className="piece-partly" role="status">
            {t('checkPartly', { list: wordsOf(partly) })}
          </p>
        ) : null}
        {hidden.length > 0 ? (
          <p className="piece-partly" role="status">
            {t('checkUnidentified', { list: wordsOf(hidden) })}
          </p>
        ) : null}
        {failed ? <p role="alert">{t('liveFailed')}</p> : null}
        <div className="piece-answers">
          <button
            type="button"
            className="primary"
            disabled={copied.length === 0 || whose === 'unsure'}
            onClick={() => void save()}
          >
            {copied.length === 0
              ? t('checkSaveNone')
              : t(copied.length === 1 ? 'checkSaveOne' : 'checkSave', { n: copied.length })}
          </button>
          {canUndo ? (
            <button type="button" onClick={() => void undoWear()}>
              {t('checkUndo')}
            </button>
          ) : null}
          {worn.length > 0 ? (
            <button type="button" onClick={() => void takeAllOff()}>
              {t('checkTakeOff')}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

export function usePieceCheck(): () => void {
  const { t } = useText()
  const { open } = useDialog()
  return useCallback(() => open({ title: t('checkTitle'), body: <PieceCheck /> }), [open, t])
}
