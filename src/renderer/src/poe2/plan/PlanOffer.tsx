import { useEffect, useRef, useState, type RefObject } from 'react'
import type { PlanState, PlanSuggestion } from '../../../../shared/poe2/plan'
import { askInConversation } from '../chat/ask-in-conversation'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Icon } from '../shell/Icon'
import { SeeInBuild } from '../swap/SeeInBuild'
import { SwapCard } from '../swap/SwapCard'
import { REFUSAL_TEXT } from '../swap/swap-words'
import {
  acceptStep,
  cancelPlan,
  openPlan,
  startPlan,
  undoStep,
  useFollowedPlan,
  usePlans
} from './plan-store'
import { STAGE_TEXT, STOP_TEXT } from './plan-words'
import { useStepTaken } from './use-step-taken'
import { SoFar, StepNotices, type Ready } from './PlanNotes'

const JUST_CAME_MS = 10 * 60_000

/** By this computer's clock, so a window opened later shows the same time. */
function Clock({ since }: { since: number }): React.JSX.Element {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.floor((now - since) / 1000))
  const shown = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  return <span aria-hidden="true">{shown}</span>
}

function Working(props: { state: PlanState & { status: 'working' }; onCancel: () => void }) {
  const { t } = useText()
  const { state } = props
  return (
    <>
      <p role="status" className="plan-working">
        <span className="plan-dot" aria-hidden="true" />
        <span>{t(STAGE_TEXT[state.stage])}</span>
        <Clock since={state.since} />
      </p>
      <p>{t('planTakes')}</p>
      <div className="swap-buttons">
        <button type="button" className="secondary" onClick={props.onCancel}>
          {t('cancel')}
        </button>
      </div>
    </>
  )
}

/** Where the person is, step by step; the one on the card is marked. */
function Progress({ state }: { state: Ready }): React.JSX.Element {
  return (
    <ol className="plan-progress" aria-hidden="true">
      {state.steps.map((_, at) => (
        <li
          key={at}
          data-step={at < state.taken ? 'done' : at === state.taken ? 'now' : undefined}
        />
      ))}
    </ol>
  )
}

function Steps(props: {
  id: string
  answerId: string
  state: Ready
  latest: boolean
  card: RefObject<HTMLElement | null>
}): React.JSX.Element {
  const { t } = useText()
  const { id, answerId, state, latest } = props
  useStepTaken(props.card, state.taken)
  const { busy = null, problem = null } = usePlans((all) => all[id]) ?? {}
  const { steps, taken, place } = state
  const next = steps[taken]
  const isHere = place === 'here'
  return (
    <>
      <header>
        <b>
          {next
            ? t('planStep', { step: taken + 1, all: steps.length })
            : t('planDone', { all: steps.length })}
        </b>
        {next && isHere ? <SeeInBuild id={id} answerId={answerId} /> : null}
      </header>
      <Progress state={state} />
      {next ? null : <SoFar state={state} />}
      {next && isHere ? (
        <>
          <StepNotices card={next} />
          <SwapCard key={taken} card={next} choosing={false} />
        </>
      ) : null}
      <p role="status" className={problem || !isHere ? 'swap-warning' : undefined}>
        {busy
          ? t('swapSaving')
          : problem
            ? t(REFUSAL_TEXT[problem])
            : place === 'newer-first'
              ? t('planNewerFirst')
              : place === 'other-build'
                ? t('planOtherBuild')
                : next
                  ? t(taken === 0 ? 'swapNothingYet' : 'planMayStop')
                  : t('planAllDone')}
      </p>
      {state.hidden > 0 && !next ? <p>{t('planHidden')}</p> : null}
      {isHere ? (
        <div className="swap-buttons">
          {next ? (
            <button
              type="button"
              className="primary"
              disabled={busy !== null}
              onClick={() => void acceptStep(id, taken + 1)}
            >
              <Icon name="accept" inherit />
              {t('planAccept', { step: taken + 1 })}
            </button>
          ) : null}
          {taken > 0 ? (
            <button
              type="button"
              className="secondary"
              disabled={busy !== null || !state.canUndo}
              onClick={() => void undoStep(id, taken)}
            >
              <Icon name="undo" inherit />
              {t('planUndo', { step: taken })}
            </button>
          ) : null}
          {next && latest ? (
            <button
              type="button"
              className="quiet"
              disabled={busy !== null}
              onClick={() => askInConversation(t('planExplainQuestion', { step: taken + 1 }))}
            >
              {t('planExplain')}
            </button>
          ) : null}
        </div>
      ) : null}
      {/* Below the buttons: the step to decide comes first. */}
      {next ? <SoFar state={state} /> : null}
      {isHere && taken > 0 && !state.canUndo ? <p>{t('swapTooOld')}</p> : null}
    </>
  )
}

/** Under the answer that asked for a plan: the search, and then its steps, one at a time. The AI
 *  waits for nothing and no message is spent. */
export function PlanOffer(props: {
  id: string
  answerId: string
  wanted: PlanSuggestion
  latest: boolean
  /** When the answer was written; null when nothing tells. */
  writtenAt: number | null
}): React.JSX.Element | null {
  const { t } = useText()
  const { id, wanted, latest, writtenAt } = props
  const hasBuild = usePoe2Preferences((state) => state.character === 'build')
  const shown = usePlans((all) => all[id])
  const isNew = shown === undefined
  useFollowedPlan(id, !isNew)
  useEffect(() => {
    if (hasBuild && isNew) {
      // Minutes of work begin by themselves only for an answer that has just come.
      const isRecent = writtenAt !== null && Date.now() - writtenAt < JUST_CAME_MS
      void openPlan(id, latest && isRecent ? wanted : null)
    }
  }, [id, wanted, latest, writtenAt, hasBuild, isNew])

  const card = useRef<HTMLElement>(null)
  const state = shown?.state ?? null
  if (!hasBuild) {
    return latest ? (
      <section className="poe2-swap" aria-label={t('planTitle')}>
        <p className="swap-warning">{t('swapNoBuild')}</p>
      </section>
    ) : null
  }
  if (!state) {
    return null
  }
  if (!latest && state.status !== 'ready' && state.status !== 'working') {
    return <p className="poe2-swap-past">{t('planNotKept')}</p>
  }
  if (state.status === 'ready') {
    return (
      <section
        ref={card}
        className="poe2-swap"
        aria-label={t('planTitle')}
        aria-busy={shown?.busy !== null}
      >
        <Steps {...props} state={state} card={card} />
      </section>
    )
  }
  return (
    <section
      className="poe2-swap"
      aria-label={t('planTitle')}
      aria-busy={state.status === 'working'}
    >
      <header>
        <b>{t('planTitle')}</b>
      </header>
      {state.status === 'working' ? (
        <Working state={state} onCancel={() => cancelPlan(id)} />
      ) : (
        <>
          <p
            role="status"
            className={
              state.status === 'stopped' && !CALM.has(state.reason) ? 'swap-warning' : undefined
            }
          >
            {t(state.status === 'none' ? 'planNotKept' : STOP_TEXT[state.reason])}
          </p>
          {state.status === 'none' || AGAIN.has(state.reason) ? (
            <div className="swap-buttons">
              <button type="button" className="secondary" onClick={() => startPlan(id, wanted)}>
                {t('planAgain')}
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  )
}

/** Ends that are nobody's failure. */
const CALM: ReadonlySet<string> = new Set(['cancelled', 'nothing-better', 'interrupted'])
const AGAIN: ReadonlySet<string> = new Set([
  'cancelled',
  'interrupted',
  'build-changed',
  'low-memory',
  'timeout',
  'engine-error'
])
