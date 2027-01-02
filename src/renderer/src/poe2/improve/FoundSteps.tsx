import { useState } from 'react'
import type { ImproveState, ImproveStep } from '../../../../shared/poe2/improve'
import { isOwnSlot, type OwnPlace, type OwnSlot } from '../../../../shared/poe2/live'
import type { SwapCard as Card } from '../../../../shared/poe2/swap'
import { useAiCanAnswer } from '../atlas/ask-ai'
import forge from '../assets/paintings/forge.webp'
import { askInConversation } from '../chat/ask-in-conversation'
import { goToChecked } from '../check-up/go-to-checked'
import { useText } from '../i18n/use-text'
import { FeelNotice } from '../plan/PlanNotes'
import { acceptStep, undoStep, useFollowedPlan, usePlans } from '../plan/plan-store'
import { STOP_TEXT } from '../plan/plan-words'
import { SideTable } from '../shopping/Showcase'
import { useDialog } from '../shell/dialog'
import { SwapCard } from '../swap/SwapCard'
import { REFUSAL_TEXT } from '../swap/swap-words'
import { Button } from '../system/Button'
import { Leather } from '../system/Leather'
import { PicturePlace } from '../system/PicturePlace'
import { ScreenTitle } from '../system/ScreenTitle'
import { cardLines, withoutResistances } from './card-lines'
import { CopyPieces } from './CopyPieces'
import { aboutWords, stepWords, type Known, type StepWords } from './found-words'
import { useKnown } from './use-known'
import { PieceBeside } from './PieceBeside'
import { StepPath } from './StepPath'
import { givesWords, VERDICT } from './verdict-words'
import { WornBoard } from './WornBoard'
import { useWornCells } from './worn-cells'
import { findImprovements, lookAgain, stopImproving } from './improve-store'

const LOOKING = {
  broken: 'foundLookingBroken',
  free: 'foundLookingFree',
  pieces: 'foundLookingPieces'
} as const

/** One of the plan of small steps: accepted in the build and given back, in order. */
function Accepting(props: {
  step: ImproveStep & { kind: 'plan' }
  /** Among all the steps on the screen, the one that comes before in the plan. */
  before: { at: number; show: () => void } | null
}): React.JSX.Element {
  const { step, before } = props
  const { t } = useText()
  const { open } = useDialog()
  useFollowedPlan(step.plan, true)
  const plan = usePlans((all) => all[step.plan])
  const busy = plan?.busy ?? null
  const state = plan?.state?.status === 'ready' ? plan.state : null
  const taken = state?.taken ?? 0
  const isLast = step.step === taken
  const decide = (act: typeof acceptStep) => (): void =>
    void act(step.plan, step.step).then(lookAgain)
  const showAll = (card: Card): void =>
    open({
      title: t('foundChanges'),
      body: (
        <div className="poe2-swap">
          <SwapCard card={card} choosing={false} />
        </div>
      )
    })
  return (
    <>
      <FeelNotice card={step.card} />
      <div className="im-acts">
        {step.done ? (
          isLast && state?.canUndo ? (
            <Button waiting={busy === 'undoing'} onClick={decide(undoStep)}>
              {t('foundUndo')}
            </Button>
          ) : null
        ) : before && step.step > taken + 1 ? (
          <Button onClick={before.show}>{t('foundBefore', { n: before.at })}</Button>
        ) : (
          <Button kind="main" waiting={busy === 'accepting'} onClick={decide(acceptStep)}>
            {t('foundAccept')}
          </Button>
        )}
        <Button kind="word" onClick={() => showAll(step.card)}>
          {t('foundAll')}
        </Button>
        <small data-below>{t('foundOnlyHere')}</small>
      </div>
      {plan?.problem ? (
        <p className="im-old" role="status">
          {t(REFUSAL_TEXT[plan.problem])}
        </p>
      ) : null}
    </>
  )
}

/** What there is to do of a step that is of no piece. */
function OffPiece(props: {
  step: ImproveStep
  known: ReturnType<typeof useKnown>
  before: { at: number; show: () => void } | null
}): React.JSX.Element | null {
  const { step, known, before } = props
  const { texts } = known
  const { t } = texts
  if (step.kind === 'copy') {
    return <CopyPieces slots={step.slots} />
  }
  if (step.kind === 'plan') {
    const shown = known.withoutPieces ? { ...step, card: withoutResistances(step.card) } : step
    return (
      <>
        <SideTable
          title={t('foundChanges')}
          heads={[t('foundInBuild'), t('after')]}
          lines={cardLines(shown.card, texts)}
        />
        <Accepting key={`${step.plan}/${step.step}`} step={shown} before={before} />
      </>
    )
  }
  return step.kind === 'point' || step.kind === 'socket' ? (
    <div className="wn-acts">
      <Button kind="main" onClick={() => goToChecked({ targets: ['tree'], point: step.point })}>
        {t('foundOnTree')}
      </Button>
    </div>
  ) : null
}

/** Steps of another level are never shown as those of now. */
function oldWords(
  state: ImproveState & { status: 'ready' | 'working' },
  { t }: Known['texts']
): string | null {
  const { about, levelNow } = state
  const was = about?.level ?? null
  return levelNow === undefined
    ? null
    : was === null || levelNow === null
      ? t('foundOldAny')
      : t('foundOld', { was, now: levelNow })
}

/** The answer without a step to show, in one sentence. */
function sayNone(
  state: ImproveState & { status: 'ready' }
):
  | readonly ['foundRight', 'foundRightText']
  | readonly ['foundNothing', 'foundNothingText']
  | readonly ['foundStoppedEmpty', 'foundStoppedEmptyText'] {
  const { stopped, about } = state
  return stopped
    ? ['foundStoppedEmpty', 'foundStoppedEmptyText']
    : about.lacks || about.missed || about.unsure.length > 0 || about.unknownDamage
      ? ['foundNothing', 'foundNothingText']
      : ['foundRight', 'foundRightText']
}

/** Nothing was copied yet: what to do, in the order it is done. */
function FirstUse({ slots }: { slots: readonly OwnSlot[] }): React.JSX.Element {
  const { t } = useText()
  return (
    <>
      <ScreenTitle long title={t('wornFirstUse')} ember={t('wornFirstUseEmber')}>
        <p>{t('wornFirstUseText')}</p>
      </ScreenTitle>
      <ol className="wn-how">
        <li>{t('wornFirstUseOne')}</li>
        <li>{t('wornFirstUseTwo')}</li>
        <li>{t('wornFirstUseThree')}</li>
      </ol>
      <CopyPieces slots={slots} isBrief />
    </>
  )
}

type Chosen = { readonly step: number } | { readonly slot: OwnPlace } | null

const slotOf = (step: ImproveStep | undefined): OwnPlace | null =>
  !step
    ? null
    : 'buy' in step
      ? (step.buy.slot as OwnPlace)
      : step.kind === 'socket'
        ? `Jewel ${step.point}`
        : null

const NO_STEPS: readonly ImproveStep[] = []

/** "Buscar melhorias": the whole equipment with what each piece is worth, every step in order, and the
 *  chosen one of them beside it. */
export function FoundSteps(props: {
  state: ImproveState
  menu: React.ReactNode
}): React.JSX.Element {
  const { state, menu } = props
  const [picked, setPicked] = useState<Chosen>(null)
  const canAsk = useAiCanAnswer()
  const about = 'about' in state ? state.about : null
  const known = useKnown(about?.of ?? 'person', about?.withoutPieces === true)
  const { t } = known.texts
  const steps = 'steps' in state ? state.steps : NO_STEPS
  const isWorking = state.status === 'working'
  // The first one still to do; what the person picks stays.
  const next = Math.max(
    0,
    steps.findIndex(({ done }) => !done)
  )
  const firstBuy = steps.find((step) => !step.done && 'buy' in step)
  const cells = useWornCells(state, known.of, (slot) => {
    const one = steps.find((step) => 'buy' in step && step.buy.slot === slot && !step.done)
    return one && 'buy' in one ? { isFirst: one === firstBuy, wishes: one.buy.wishes } : null
  })
  const old = 'levelNow' in state ? oldWords(state, known.texts) : null
  const notes = [
    isWorking
      ? t(state.stage === 'broken' && steps.length > 0 ? 'foundLookingFix' : LOOKING[state.stage])
      : null,
    state.status === 'ready' && state.stopped && steps.length > 0 ? t('foundStopped') : null,
    old,
    ...(about ? aboutWords(about, known) : [])
  ].filter((note) => note !== null)

  const byStep = picked && 'step' in picked && picked.step < steps.length ? picked.step : null
  const bySlot = picked && 'slot' in picked ? picked.slot : null
  const ofSlot = bySlot === null ? -1 : steps.findIndex((step) => slotOf(step) === bySlot)
  const at = byStep ?? (ofSlot !== -1 ? ofSlot : bySlot === null && steps.length > 0 ? next : null)
  const step = at === null ? undefined : steps[at]
  const slot = bySlot ?? slotOf(step)
  const cell = cells.find((one) => one.slot === slot) ?? null

  const words = (one: ImproveStep): StepWords => stepWords(one, known, known.of, about ?? {})
  const said = (one: ImproveStep): string => {
    const [wish] = 'buy' in one ? one.buy.wishes : one.kind === 'socket' ? (one.wishes ?? []) : []
    return wish && (one.kind === 'piece' || one.kind === 'socket')
      ? givesWords(wish.gain, known)
      : words(one).short
  }
  const toCopy = cells.flatMap((one) =>
    one.verdict === 'unseen' && isOwnSlot(one.slot) && !/Swap|Flask|Charm/.test(one.slot)
      ? [one.slot]
      : []
  )
  const isFirstUse =
    known.of === 'person' &&
    picked === null &&
    state.status !== 'failed' &&
    !(state.status === 'changed' && state.knowsPieces) &&
    cells.every((one) => one.item.name === null || !isOwnSlot(one.slot)) &&
    toCopy.length > 0
  const none =
    state.status === 'none'
      ? [t('foundAsk'), t('foundNoneText')]
      : state.status === 'ready'
        ? old
          ? [t('foundOldTitle'), old]
          : sayNone(state).map((key) => t(key))
        : state.status === 'failed'
          ? [t('foundFailed'), t(STOP_TEXT[state.reason])]
          : state.status === 'changed'
            ? state.knowsPieces
              ? [t('foundKnowsPieces'), t('foundKnowsPiecesText')]
              : [t('foundChanged'), t('foundChangedText')]
            : [t('foundLooking'), t('foundLookingText')]
  const beforeAt =
    step?.kind === 'plan'
      ? steps.findIndex(
          (one) => one.kind === 'plan' && one.plan === step.plan && one.step === step.step - 1
        )
      : -1
  const find = t(state.status === 'none' ? 'foundLook' : 'foundAgain')
  // With nothing else beside the board, the way on is said there.
  const isAlone = !step && !cell && !isFirstUse
  const findsBeside = isAlone && ['none', 'changed', 'failed'].includes(state.status)
  const looks = isWorking ? (
    <Button onClick={() => void stopImproving()}>{t('foundStop')}</Button>
  ) : findsBeside ? null : (
    <Button onClick={findImprovements}>{find}</Button>
  )
  return (
    <div className="im wn">
      <PicturePlace side="all">
        <img className="im-forge" src={forge} alt="" />
      </PicturePlace>
      <div className="wn-head">
        <ScreenTitle title={t('wornTitle')} ember={t('wornTitleEmber')} />
        <div className="wn-tools">
          {looks}
          {menu}
        </div>
        <p role="status">{notes.join(' ')}</p>
      </div>
      <StepPath
        steps={steps}
        wordsOf={words}
        saidOf={said}
        chosen={at}
        isWorking={isWorking}
        isOpen={state.status !== 'ready'}
        onChoose={(index) => setPicked({ step: index })}
      />
      <WornBoard
        cells={cells}
        of={known.of}
        known={known}
        chosen={slot}
        onChoose={(place) => setPicked({ slot: place })}
      />
      <Leather className="wn-beside" label={t('wornBoard')}>
        <div key={at ?? slot ?? 'none'} aria-live="polite">
          {isFirstUse ? (
            <FirstUse slots={toCopy} />
          ) : step ? (
            <header>
              <p>{t('foundStep', { n: (at ?? 0) + 1 })}</p>
              <h2>{words(step).title.join(' ').trim()}</h2>
              {words(step).text ? <p>{words(step).text}</p> : null}
            </header>
          ) : cell ? (
            <header>
              <p>{cell.item.slotName}</p>
              <h2>{cell.item.name ?? t(VERDICT[cell.verdict].word)}</h2>
            </header>
          ) : (
            <header>
              <h2>{none[0]}</h2>
              <p>{none[1]}</p>
              {findsBeside ? (
                <div className="wn-acts">
                  <Button kind="main" onClick={findImprovements}>
                    {find}
                  </Button>
                </div>
              ) : null}
            </header>
          )}
          {isFirstUse ? null : cell || step?.kind === 'socket' ? (
            <PieceBeside
              cell={cell}
              wishes={
                step && 'buy' in step
                  ? step.buy.wishes
                  : step?.kind === 'socket'
                    ? step.wishes
                    : undefined
              }
              search={step && 'buy' in step ? step.buy.search : undefined}
              known={known}
              isStep={step !== undefined}
            />
          ) : null}
          {step && !isFirstUse && !(cell && step.kind === 'socket') ? (
            <OffPiece
              step={step}
              known={known}
              before={
                beforeAt === -1
                  ? null
                  : { at: beforeAt + 1, show: () => setPicked({ step: beforeAt }) }
              }
            />
          ) : null}
          {step && canAsk && !isFirstUse ? (
            <div className="wn-acts">
              <Button
                kind="word"
                symbol="chat"
                onClick={() =>
                  askInConversation(
                    t('foundAskAiText', { step: words(step).title.join(' ').trim() })
                  )
                }
              >
                {t('foundAskAi')}
              </Button>
            </div>
          ) : null}
        </div>
      </Leather>
    </div>
  )
}
