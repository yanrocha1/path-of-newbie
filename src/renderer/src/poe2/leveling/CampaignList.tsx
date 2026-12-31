import { useMemo, useRef, useState } from 'react'
import type { LevelingActId, LevelingPlan } from '../../../../shared/poe2/leveling'
import { useText } from '../i18n/use-text'
import { useOpens } from '../motion/use-opens'
import { Button } from '../system/Button'
import { Titled } from '../system/Titled'
import { AskAll } from './AskAll'
import { ActsLine } from './ActsLine'
import { useLeveling } from './leveling-store'
import { listedPlan, piecesLeaving } from './list-plan'
import { ListAct } from './ListAct'
import type { RowContext } from './ListRow'
import { PlanActions } from './PlanActions'
import { AT_NOW, hasMore, shownOf } from './road-plan'
import { SpoilerState } from './SpoilerState'
import { useLevelingWords } from './step-words'
import { useListPlace } from './use-list-place'
import { ViewSwitch } from './ViewSwitch'

function BackToNow({ onBack }: { onBack: () => void }): React.JSX.Element {
  const { t } = useText()
  const button = useRef<HTMLSpanElement>(null)
  useOpens(button)
  return (
    <span ref={button}>
      <Button className="ll-back" symbol="target" onClick={onBack}>
        {t('levelBackNow')}
      </Button>
    </span>
  )
}

/** The whole plan, one act under the other: the same steps and marks as on the road. */
export function CampaignList({ plan }: { plan: LevelingPlan }): React.JSX.Element {
  const { t } = useText()
  const words = useLevelingWords(true)
  const failed = useLeveling((state) => state.failed)
  const { home } = shownOf(plan, AT_NOW)
  // Decided when it opens: an act that ends while it is read does not fold under the eyes.
  const [folds, setFolds] = useState<ReadonlySet<LevelingActId>>(
    () =>
      new Set(
        plan.acts.filter(({ id, state }) => state === 'done' && id !== home).map(({ id }) => id)
      )
  )
  if (folds.has(home)) {
    setFolds(new Set([...folds].filter((id) => id !== home)))
  }
  // Marked, it stays where it was, to be taken back.
  const [missed, setMissed] = useState<ReadonlySet<string>>(() => new Set(plan.left))
  if (plan.left.some((id) => !missed.has(id))) {
    setMissed(new Set([...missed, ...plan.left]))
  }
  const [open, setOpen] = useState<ReadonlySet<LevelingActId>>(new Set())
  const room = useRef<HTMLDivElement>(null)
  const { reading, isAway, goBack, goTo } = useListPlace(room, { plan, home })
  const listed = useMemo(() => listedPlan(plan), [plan])
  const context: RowContext = {
    words,
    next: plan.next,
    left: useMemo(() => new Set(plan.left), [plan]),
    leaving: useMemo(() => piecesLeaving(plan), [plan])
  }
  const fold = (id: LevelingActId, isOpen: boolean): void =>
    setOpen((before) => new Set(isOpen ? [...before, id] : [...before].filter((one) => one !== id)))
  return (
    <div className="lv-list">
      <div className="ll-top">
        <header>
          <h1>
            <Titled>{t('levelEmpty')}</Titled>
          </h1>
          {isAway ? <BackToNow onBack={goBack} /> : null}
          <SpoilerState />
          <ViewSwitch />
        </header>
        <ActsLine
          acts={plan.acts}
          home={home}
          shown={reading}
          words={words}
          onLook={(id) => {
            fold(id, true)
            goTo(id)
          }}
        />
        <AskAll />
        {failed ? (
          <p className="ll-failed" role="alert">
            {t('levelNotKept')}
          </p>
        ) : null}
      </div>
      <div ref={room} className="ll-room">
        {plan.acts.map((act, at) => (
          <ListAct
            key={act.id}
            act={act}
            listed={listed[at]!}
            context={context}
            isHome={act.id === home}
            missed={missed}
            isOpen={folds.has(act.id) ? open.has(act.id) : null}
            onFold={() => fold(act.id, !open.has(act.id))}
          >
            {act.id === home ? (
              <div className="lv-do">
                {plan.next === null ? (
                  <p className="ll-all">{t(hasMore(plan) ? 'levelNothingNow' : 'levelAllDone')}</p>
                ) : null}
                <PlanActions plan={plan} />
              </div>
            ) : null}
          </ListAct>
        ))}
      </div>
    </div>
  )
}
