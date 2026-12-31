import { useRef, useState } from 'react'
import type { LevelingAct, LevelingPlan, LevelingStep } from '../../../../shared/poe2/leveling'
import { goOnOrBegin } from '../bring/bring-flow'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Ember } from '../shell/Ember'
import { Button } from '../system/Button'
import { ScreenTitle } from '../system/ScreenTitle'
import { emberOf } from '../system/Titled'
import { AskAll } from './AskAll'
import { ActsLine } from './ActsLine'
import { CampaignList } from './CampaignList'
import { InUse } from './InUse'
import { LeftBehind } from './LeftBehind'
import { useLeveling } from './leveling-store'
import { PlanActions } from './PlanActions'
import { EmptyRoad, Road } from './Road'
import { AT_NOW, hasMore, isDone, isToCome, shownOf, stepOf, type Look } from './road-plan'
import { SpoilerState } from './SpoilerState'
import { StepHead } from './StepHead'
import { doneOf, useLevelingWords } from './step-words'
import { useRoadHand } from './use-road-hand'
import { ViewSwitch } from './ViewSwitch'

function Empty(): React.JSX.Element {
  const { t } = useText()
  const [first, last] = emberOf(t('levelEmpty'))
  return (
    <div className="lv-way">
      <EmptyRoad />
      <header>
        <ScreenTitle title={first} ember={last ?? undefined} />
        <div className="lv-do">
          <Button kind="main" symbol="build" onClick={goOnOrBegin}>
            {t('playedBring')}
          </Button>
        </div>
      </header>
    </div>
  )
}

/** What an act asks of the character, while no step of it is chosen. */
function ActHead(props: { act: LevelingAct; name: string; above: string }): React.JSX.Element {
  const { act, name, above } = props
  const { t } = useText()
  const [first, last] = emberOf(name)
  const levels =
    act.to === null
      ? t('levelLevelsOn', { from: act.from })
      : t('levelLevels', { from: act.from, to: act.to })
  return (
    <ScreenTitle above={above} title={first} ember={last ?? undefined} long={name.length > 12}>
      <p className="lv-note">
        {[levels, act.goal === null ? null : t('levelGoal', { n: act.goal })]
          .filter(Boolean)
          .join('. ')}
      </p>
    </ScreenTitle>
  )
}

function Way({ plan }: { plan: LevelingPlan }): React.JSX.Element {
  const { t } = useText()
  const words = useLevelingWords()
  const failed = useLeveling((state) => state.failed)
  const [look, setLook] = useState<Look>(AT_NOW)
  const { home, act, next, step } = shownOf(plan, look)
  const shown = act?.id ?? home
  const isHere = shown === home
  const isLooking = !isHere || (look.step !== null && step !== next)
  const road = useRef<HTMLDivElement>(null)
  const { isAway, goBack } = useRoadHand(road, {
    shown: String(shown),
    // An act already behind, or still ahead, begins at its first step.
    stop: isHere ? (next?.id ?? null) : look.step,
    follows: isHere && !isLooking
  })
  const isTall =
    plan.asks === true ||
    plan.saidAll === true ||
    (act?.steps.some(
      (one) =>
        words.step(one).why ?? words.note(one).how ?? (one.kind === 'bonus' ? one.choice : null)
    ) ??
      false)
  const left = plan.left.flatMap((id) => stepOf(plan, id) ?? [])
  const at = act?.steps.findIndex(({ id }) => id === plan.next) ?? -1
  const isPassed = (one: LevelingStep): boolean => (act?.steps.indexOf(one) ?? at) < at
  const actName = (id: LevelingAct['id']): string =>
    plan.nowFrom === 'level' && id === plan.now
      ? t('levelByLevel', { act: words.act(id) })
      : words.act(id)
  const stateOf = (one: LevelingStep): string =>
    t(
      isDone(one)
        ? doneOf(one)
        : one === next
          ? 'levelNext'
          : !isToCome(one, plan.level) && (one.act < home || isPassed(one))
            ? 'levelMissing'
            : 'levelAhead'
    )
  const above = step
    ? // Of a point nobody knows of, neither is sure.
      step.id === plan.spare
      ? actName(step.act)
      : `${actName(step.act)}, ${stateOf(step).toLocaleLowerCase()}`
    : isHere
      ? actName(shown)
      : t(act?.state === 'done' ? 'levelBehind' : 'levelAhead')
  // Nothing now is not all done: more comes with the levels, or nobody knows of it.
  const [all, done] = emberOf(t(hasMore(plan) ? 'levelNothingNow' : 'levelAllDone'))
  const spare = stepOf(plan, plan.spare ?? null)
  const beside = (
    <>
      {isLooking || isAway ? (
        <Button
          className="lv-back"
          symbol="target"
          onClick={() => {
            setLook(AT_NOW)
            goBack()
          }}
        >
          {t('levelBackNow')}
        </Button>
      ) : (
        <PlanActions plan={plan} />
      )}
      {spare && spare !== step ? (
        <Button
          kind="word"
          className="lv-spare"
          onClick={() => setLook({ act: spare.act, step: spare.id })}
        >
          {t('levelSpare', { name: words.step(spare).name })}
        </Button>
      ) : null}
      <LeftBehind
        steps={left}
        words={words}
        onLook={(one) => setLook({ act: one.act, step: one.id })}
      />
    </>
  )
  return (
    <div className="lv-way" data-tall={isTall || undefined}>
      <header>
        {step ? (
          <StepHead step={step} words={words} above={above}>
            {beside}
          </StepHead>
        ) : (
          <>
            {act && !isHere ? (
              <ActHead act={act} name={words.act(act.id)} above={above} />
            ) : (
              <ScreenTitle above={above} title={all} ember={done ?? undefined} />
            )}
            <div className="lv-do">{beside}</div>
          </>
        )}
        <AskAll />
        {failed ? (
          <p className="lv-more" role="alert">
            {t('levelNotKept')}
          </p>
        ) : null}
      </header>
      <div className="lv-ways">
        <SpoilerState />
        <ViewSwitch />
      </div>
      {act ? (
        <>
          <Road
            roadRef={road}
            steps={act.steps}
            words={words}
            chosen={look.step}
            label={t('levelRoad', { act: words.act(act.id) })}
            onChoose={(one) =>
              setLook(one === next ? AT_NOW : { act: isHere ? null : one.act, step: one.id })
            }
          />
          <InUse key={act.id} act={act} words={words} />
        </>
      ) : null}
      <ActsLine
        acts={plan.acts}
        home={home}
        shown={shown}
        words={words}
        onLook={(id) => setLook(id === home ? AT_NOW : { act: id, step: null })}
      />
    </div>
  )
}

function Plan({ plan }: { plan: LevelingPlan }): React.JSX.Element {
  const view = usePoe2Preferences((state) => state.levelingView)
  return view === 'list' ? <CampaignList plan={plan} /> : <Way plan={plan} />
}

/** The whole plan, to look at in town or before playing; what to do at each moment is in Playing. */
export function LevelingTab(): React.JSX.Element {
  const { plan, isRead } = useLeveling()
  if (!isRead) {
    return (
      <div className="panel-empty" role="status">
        <Ember moving />
      </div>
    )
  }
  // Keyed: what was looked at in one build means nothing in another.
  return plan ? <Plan key={`${plan.build} ${plan.path}`} plan={plan} /> : <Empty />
}
