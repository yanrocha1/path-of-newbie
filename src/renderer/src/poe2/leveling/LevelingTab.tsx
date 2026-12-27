import { useRef, useState } from 'react'
import type { LevelingAct, LevelingPlan, LevelingStep } from '../../../../shared/poe2/leveling'
import { ClassArt } from '../art/ClassArt'
import { useShownCharacter } from '../build/shown-character'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Ember } from '../shell/Ember'
import { Icon } from '../shell/Icon'
import { ActsLine } from './ActsLine'
import { CampaignList } from './CampaignList'
import { InUse } from './InUse'
import { LeftBehind } from './LeftBehind'
import { useLeveling } from './leveling-store'
import { PlanActions, useAsk } from './PlanActions'
import { EmptyRoad, Road } from './Road'
import { AT_NOW, shownOf, stepOf, type Look } from './road-plan'
import { SpoilerState } from './SpoilerState'
import { StepHead } from './StepHead'
import { useLevelingWords } from './step-words'
import { useRoadHand } from './use-road-hand'
import { ViewSwitch } from './ViewSwitch'
import '../styles/poe2-leveling.css'

function Empty(): React.JSX.Element {
  const { t } = useText()
  return (
    <div className="lv-way">
      <ClassArt character={useShownCharacter()} />
      <header>
        <h1>{t('levelEmpty')}</h1>
        <div className="lv-do">
          <button type="button" className="primary" onClick={useAsk()}>
            <Icon name="chat" size={18} inherit />
            {t('levelAsk')}
          </button>
        </div>
      </header>
      <EmptyRoad />
    </div>
  )
}

/** What an act asks of the character, while no step of it is chosen. */
function ActHead({ act, name }: { act: LevelingAct; name: string }): React.JSX.Element {
  const { t } = useText()
  const levels =
    act.to === null
      ? t('levelLevelsOn', { from: act.from })
      : t('levelLevels', { from: act.from, to: act.to })
  return (
    <>
      <h1>{name}</h1>
      <p className="lv-more">
        {[levels, act.goal === null ? null : t('levelGoal', { n: act.goal })]
          .filter(Boolean)
          .join(' · ')}
      </p>
    </>
  )
}

function Way({ plan }: { plan: LevelingPlan }): React.JSX.Element {
  const { t } = useText()
  const words = useLevelingWords()
  const character = useShownCharacter()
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
  const isTall = act?.steps.some((one) => words.step(one).why ?? words.note(one).how) ?? false
  const left = plan.left.flatMap((id) => stepOf(plan, id) ?? [])
  const stateOf = (one: LevelingStep): string =>
    t(
      one.state === 'seen'
        ? 'levelSeen'
        : one.state === 'done'
          ? 'levelDone'
          : one === next
            ? 'levelNext'
            : one.act < home
              ? 'levelMissing'
              : 'levelAhead'
    )
  const eyebrow = (
    <div className="title-line">
      <span className="eyebrow">
        {step
          ? `${words.act(step.act)} · ${stateOf(step)}`
          : isHere
            ? words.act(shown)
            : t(act?.state === 'done' ? 'levelBehind' : 'levelAhead')}
      </span>
      <SpoilerState />
      <ViewSwitch />
    </div>
  )
  const beside = (
    <>
      {isLooking || isAway ? (
        <button
          type="button"
          className="secondary lv-back"
          onClick={() => {
            setLook(AT_NOW)
            goBack()
          }}
        >
          <Icon name="target" size={18} inherit />
          {t('levelBackNow')}
        </button>
      ) : (
        <PlanActions plan={plan} />
      )}
      <LeftBehind
        steps={left}
        words={words}
        onLook={(one) => setLook({ act: one.act, step: one.id })}
      />
    </>
  )
  return (
    <div className="lv-way">
      <ClassArt character={character} />
      <header data-tall={isTall || undefined}>
        {step ? (
          <StepHead step={step} words={words} eyebrow={eyebrow}>
            {beside}
          </StepHead>
        ) : (
          <>
            {eyebrow}
            {act && !isHere ? (
              <ActHead act={act} name={words.act(act.id)} />
            ) : (
              <h1>{t('levelAllDone')}</h1>
            )}
            <div className="lv-do">{beside}</div>
          </>
        )}
        {failed ? (
          <p className="lv-more" role="alert">
            {t('levelNotKept')}
          </p>
        ) : null}
      </header>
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
