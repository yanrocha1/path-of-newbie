import { useContext, useEffect, useMemo } from 'react'
import { NativeChatViewTabContext } from '@/components/native-chat/pane/ownership/native-chat-view-memory'
import { readAnswerBlocks } from '../../../../shared/poe2/answer-blocks'
import { atlasWithin, partWithin, suggestedPart } from '../../../../shared/poe2/atlas'
import { useAtlasData, useAtlasOpen } from '../atlas/atlas-data'
import { useTreeProgress } from '../atlas/atlas-progress'
import { useAtlasId } from '../atlas/atlas-store'
import { isAtlasInDoubt } from '../atlas/atlas-whose'
import { useBuild } from '../build/current-build'
import { useNewestAtlasAnswer } from '../chat/stopped-answers-context'
import { useText, type TextKey } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Icon } from '../shell/Icon'
import { swapIdOf } from '../swap/swap-store'
import { AtlasSteps } from './AtlasSteps'
import {
  acceptAtlasSteps,
  canTakeBack,
  hasNewerCard,
  noteAtlasCard,
  readAtlasSteps,
  refuseAtlasSteps,
  suggestedTree,
  useAtlasCards
} from './atlas-proposal'

export type AtlasOfferProps = {
  answerId: string
  /** The whole answer, block included. */
  words: string
  /** The answer was interrupted. */
  stopped: boolean
}

type Offer = { answerId: string; suggestion: unknown; isCut: boolean }

/** False while the saved build is still being read, or while only the person can say whose it is. */
function useIsAtlasKnown(): boolean {
  const isReading = useBuild((state) => state.build === null && !state.loaded)
  const id = useAtlasId()
  return !isReading && !isAtlasInDoubt(id)
}

/** What the steps say now: on top of what the person has, or as they were taken in. */
function useSteps(suggestion: unknown, added: readonly number[] | null) {
  const atlas = useAtlasData((state) => state.atlas)
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const id = useMemo(() => suggestedTree(atlas, suggestion)?.id, [atlas, suggestion])
  const { plan, placed, options } = useTreeProgress(id ?? '')
  return useMemo(() => {
    const whole = suggestedTree(atlas, suggestion)
    const tree = atlas && atlasWithin(atlas, spoilers).find((one) => one.id === id)
    if (!whole || !tree) {
      return null
    }
    const read = added ? null : readAtlasSteps(whole, suggestion, { plan, placed, options })
    const part = added ? suggestedPart(whole, suggestion, added) : read?.ok ? read.part : null
    const asides = read?.ok ? read.aside : []
    const shown = part && partWithin(part, spoilers)
    const aside = partWithin({ steps: asides.map(({ step }) => step) }, spoilers).steps
    return {
      tree,
      title: shown?.title ?? '',
      fits: read?.ok === true,
      adds: part !== null,
      canUndo: added !== null && canTakeBack(plan, added),
      lines: [
        ...(shown?.steps ?? []).map((step) => ({ step })),
        ...aside.map((step, index) => ({ step, aside: asides[index]?.why }))
      ]
    }
  }, [atlas, suggestion, id, spoilers, added, plan, placed, options])
}

function OfferCard({ answerId, suggestion, isCut }: Offer): React.JSX.Element {
  const { t } = useText()
  const chat = useContext(NativeChatViewTabContext)?.conversation ?? ''
  const id = swapIdOf(chat, answerId)
  const atlas = useAtlasId()
  const newest = useNewestAtlasAnswer()
  const at = newest?.id === answerId ? newest.at : null
  const card = useAtlasCards((all) => all[id])
  const isNewest = useAtlasCards((all) => at !== null && !hasNewerCard(all, { chat, at }))
  // The newest card, and only for the Atlas it was made for.
  const decides = isNewest && (card === undefined || card.atlas === atlas)
  const isIn = card?.decision === 'accepted'
  const steps = useSteps(suggestion, isIn ? card.added : null)
  const fitted = steps?.fits === true
  const isNew = card === undefined
  useEffect(() => {
    if (isNew && isNewest && at !== null) {
      noteAtlasCard(id, { chat, at, fitted })
    }
  }, [id, chat, at, isNew, isNewest, fitted])

  if (!decides && !isIn) {
    const isOut = card?.decision === 'undone'
    return (
      <p className="poe2-swap-past">{t(isOut ? 'atlasProposalPastOut' : 'atlasProposalPast')}</p>
    )
  }
  const isWrong = !isIn && !fitted && card?.decision !== 'undone'
  const canChoose = decides && steps?.adds === true && (!isIn || steps.canUndo)
  const status = (): TextKey | null => {
    if (isIn) {
      return decides && !steps?.canUndo ? 'atlasProposalChanged' : 'atlasProposalIn'
    }
    if (card?.decision === 'undone') {
      return 'atlasProposalOut'
    }
    if (isCut) {
      return 'atlasProposalCut'
    }
    if (isWrong) {
      return card?.fitted ? 'atlasProposalStale' : 'atlasProposalWrong'
    }
    return steps?.adds ? null : 'atlasProposalNothingNew'
  }
  const said = status()
  return (
    <section className="poe2-swap" data-offer="atlas" aria-label={t('atlasProposal')}>
      <header>
        <b>{steps?.title || t('atlasProposal')}</b>
      </header>
      {isWrong ? null : <p>{t('atlasProposalNote')}</p>}
      {steps && steps.lines.length > 0 ? (
        <AtlasSteps tree={steps.tree} lines={steps.lines} past={!decides} />
      ) : null}
      <p role="status" className={isWrong ? 'swap-warning' : undefined}>
        {said ? t(said) : ''}
      </p>
      {canChoose ? (
        <div className="swap-buttons">
          <button
            type="button"
            className="primary"
            disabled={isIn}
            onClick={() => acceptAtlasSteps(id, suggestion)}
          >
            <Icon name="accept" inherit />
            {t('atlasProposalAccept')}
          </button>
          <button
            type="button"
            className="secondary"
            disabled={card?.decision === 'undone'}
            onClick={() => refuseAtlasSteps(id, suggestion)}
          >
            <Icon name="undo" inherit />
            {t(isIn ? 'undo' : 'atlasProposalNo')}
          </button>
        </div>
      ) : null}
    </section>
  )
}

/**
 * Under the answer that suggested Atlas steps: the card, and the only place to accept or undo them.
 * It shows only where the Atlas does: the conversation must not tell that it exists.
 */
export function AtlasOffer(props: AtlasOfferProps): React.JSX.Element | null {
  const { answerId, words, stopped } = props
  const { atlasSteps, isAtlasCut } = useMemo(
    () => readAnswerBlocks(words, false, stopped),
    [words, stopped]
  )
  const isOpen = useAtlasOpen()
  const isKnown = useIsAtlasKnown()
  return isOpen && isKnown && atlasSteps !== undefined ? (
    <OfferCard answerId={answerId} suggestion={atlasSteps} isCut={isAtlasCut} />
  ) : null
}
