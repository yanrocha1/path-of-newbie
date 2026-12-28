import { useContext, useEffect, useMemo, useRef } from 'react'
import { NativeChatViewTabContext } from '@/components/native-chat/pane/ownership/native-chat-view-memory'
import {
  readSwapBlock,
  type SwapAttribute,
  type SwapSuggestion,
  type WindowRefusal,
  type WrittenSwap
} from '../../../../shared/poe2/swap'
import { isWornThere } from '../../../../shared/poe2/live/worn-place'
import { askInConversation } from '../chat/ask-in-conversation'
import { useGameWords } from '../game-tip/use-game-words'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Icon } from '../shell/Icon'
import { useOwnPieces } from '../live/own-pieces-store'
import { FeelNotice } from '../plan/PlanNotes'
import { PlanOffer } from '../plan/PlanOffer'
import { personItem } from './person-item'
import {
  acceptSwap,
  checkSwap,
  tellRefused,
  swapIdOf,
  undoSwap,
  useSwaps,
  type SwapQuestion
} from './swap-store'
import { SeeInBuild } from './SeeInBuild'
import { SwapCard } from './SwapCard'
import { SwapExit } from './SwapExit'
import { useSwapDecided } from './use-swap-moves'
import { REFUSAL_TEXT, sayRefusal } from './swap-words'

export type SwapOfferProps = {
  answerId: string
  /** The whole answer, block included. */
  words: string
  /** Only the latest answer is worked out; an earlier one shows what became of it. */
  latest: boolean
  /** The answer was interrupted. */
  stopped: boolean
  /** When it was written, by the clock; null when nothing tells. */
  writtenAt: number | null
}

type Found = Pick<SwapOfferProps, 'answerId' | 'latest'> & {
  id: string
  conversation: string
}

/** Under the answer that suggested a swap, or asked for a plan of them. */
export function SwapOffer(props: SwapOfferProps): React.JSX.Element | null {
  const { answerId, words, latest, stopped, writtenAt } = props
  const conversation = useContext(NativeChatViewTabContext)?.conversation ?? ''
  const written = useMemo(() => readSwapBlock(words, false, stopped).swap, [words, stopped])
  if (!written) {
    return null
  }
  const found: Found = {
    answerId,
    latest,
    conversation,
    id: swapIdOf(conversation, answerId)
  }
  return !written.ok ? (
    <OneSwap {...found} written={written} />
  ) : written.suggestion.kind === 'plan' ? (
    <PlanOffer {...found} wanted={written.suggestion} writtenAt={writtenAt} />
  ) : (
    <OneSwap {...found} written={{ ok: true, suggestion: written.suggestion }} />
  )
}

type OneWritten =
  | { readonly ok: true; readonly suggestion: SwapSuggestion }
  | Extract<WrittenSwap, { ok: false }>

/** The card of a swap, and the only place to accept or undo it. */
function OneSwap(props: Found & { written: OneWritten }): React.JSX.Element | null {
  const { answerId, latest, id, conversation, written } = props
  const { t } = useText()
  const words = useGameWords()
  const hasBuild = usePoe2Preferences((state) => state.character === 'build')
  const shown = useSwaps((all) => all[id])
  // This card measures against the build: beside the numbers of what they wear it would say the opposite.
  const slot = written.ok && written.suggestion.kind === 'item' ? written.suggestion.slot : null
  const isWorn = useOwnPieces(({ pieces }) => slot !== null && isWornThere(pieces, slot))

  const question = useMemo((): SwapQuestion | null => {
    if (!written.ok) {
      return null
    }
    const { suggestion } = written
    return {
      suggestion,
      attribute: null,
      calculate: latest && !isWorn,
      ...(suggestion.kind === 'item' ? { itemText: () => personItem(conversation, answerId) } : {})
    }
  }, [written, latest, isWorn, conversation, answerId])
  const box = useRef<HTMLElement>(null)
  useSwapDecided(box, shown?.answer?.status)
  const isNew = shown === undefined
  useEffect(() => {
    if (question && hasBuild && isNew) {
      void checkSwap(id, question)
    }
  }, [id, question, hasBuild, isNew])

  const answer = !written.ok
    ? ({ status: 'refused', reason: written.reason } as const)
    : hasBuild
      ? (shown?.answer ?? null)
      : ({ status: 'refused', reason: 'no-build' } as const)
  const refusal = answer?.status === 'refused' ? answer : null
  // What only the window knows; a swap already accepted or undone still has its card.
  const unseen: WindowRefusal | null = !latest
    ? null
    : !written.ok
      ? written.reason
      : !hasBuild
        ? 'no-build'
        : isWorn && refusal
          ? 'worn-known'
          : null
  useEffect(() => {
    if (unseen) {
      tellRefused(id, unseen)
    }
  }, [id, unseen])
  if (isWorn && (refusal || !answer)) {
    return null
  }
  if (!latest && (refusal || !answer)) {
    return refusal ? <p className="poe2-swap-past">{t('swapNotKept')}</p> : null
  }
  const card = answer && 'card' in answer ? answer.card : null
  const { busy = null, problem = null, left = [], later } = shown ?? {}
  const isTooOld = answer?.status === 'accepted' && answer.undo === 'too-old'
  const again = question ? () => void checkSwap(id, { ...question, calculate: true }) : undefined
  const choose = (attribute: SwapAttribute): void => {
    if (question) {
      void checkSwap(id, { ...question, attribute, calculate: true })
    }
  }
  const mustChoose = Boolean(card?.points?.attributes && !card.points.attribute)
  const stale = problem === 'stale' || problem === 'numbers-differ' || later === 'gone'
  // What cannot be accepted is never called a suggested swap.
  const title = t(refusal && !busy ? 'swapNotMade' : 'swapTitle')
  // Accepted, and the app no longer has the way back: the AI can still suggest it.
  const noWayBack =
    answer?.status === 'accepted' && (isTooOld || later === 'saved' || problem === 'changed-since')
  return (
    <section ref={box} className="poe2-swap" aria-label={title} aria-busy={busy !== null}>
      <header>
        <b>{title}</b>
        {card?.skill ? (
          <small>{t('swapSkill', { skill: words.name('gems', card.skill.name) })}</small>
        ) : null}
        {card ? <SeeInBuild id={id} answerId={answerId} /> : null}
      </header>
      {card ? <FeelNotice card={card} /> : null}
      {card ? (
        <SwapCard
          card={card}
          choosing={busy !== null}
          onAttribute={answer?.status === 'accepted' ? undefined : choose}
        />
      ) : null}
      {card && left.length > 0 ? (
        <p className="swap-warning">{t('swapLeftOut', { text: shortened(left.join(' / ')) })}</p>
      ) : null}
      {isTooOld ? <p>{t('swapTooOld')}</p> : null}
      <p role="status" className={refusal || problem ? 'swap-warning' : undefined}>
        {busy === 'saving'
          ? t('swapSaving')
          : busy || !answer
            ? t('swapCalculating')
            : refusal
              ? sayRefusal({ t }, words, refusal)
              : problem
                ? t(REFUSAL_TEXT[problem])
                : answer.status === 'accepted'
                  ? t(later ? LATER_TEXT[later] : 'swapAccepted')
                  : answer.status === 'undone'
                    ? t('swapUndone')
                    : t('swapNothingYet')}
      </p>
      {card ? (
        <div className="swap-buttons">
          {stale ? (
            <button type="button" className="primary" disabled={busy !== null} onClick={again}>
              {t('swapAgain')}
            </button>
          ) : (
            <button
              type="button"
              className="primary"
              disabled={busy !== null || mustChoose || answer?.status === 'accepted'}
              onClick={() => void acceptSwap(id)}
            >
              <Icon name="accept" inherit />
              {t('swapAccept')}
            </button>
          )}
          <button
            type="button"
            className="secondary"
            disabled={
              busy !== null || answer?.status !== 'accepted' || isTooOld || later !== undefined
            }
            onClick={() => void undoSwap(id)}
          >
            <Icon name="undo" inherit />
            {t('undo')}
          </button>
          {noWayBack ? (
            <button
              type="button"
              className="quiet"
              onClick={() => askInConversation(t('swapUndoWords'))}
            >
              {t('swapAskUndo')}
            </button>
          ) : null}
        </div>
      ) : null}
      {refusal && !busy ? (
        <SwapExit id={id} answerId={answerId} refusal={refusal} again={again} />
      ) : null}
    </section>
  )
}

const LATER_TEXT = { gone: 'swapGone', saved: 'swapSavedOver' } as const

const shortened = (text: string): string => (text.length > 240 ? `${text.slice(0, 240)}…` : text)
