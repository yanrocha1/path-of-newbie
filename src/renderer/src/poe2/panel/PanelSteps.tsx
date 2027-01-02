import { useEffect, useRef } from 'react'
import type { PanelReport, PanelStep } from '../../../../shared/poe2/windows/panel-report'
import type { Poe2Texts } from '../i18n/texts'
import { StepDrawing } from '../leveling/StepDrawing'
import { Icon } from '../shell/Icon'

/** The ascendancy's own symbol needs to know whose it is. */
export function StepFigure(props: {
  step: PanelStep
  who: string
  large?: boolean
}): React.JSX.Element {
  const { step, who, large } = props
  return (
    <span
      className="pn-figure"
      data-kind={step.look.kind}
      data-large={large || undefined}
      aria-hidden="true"
    >
      <StepDrawing look={step.look} character={{ ascendancy: who, className: who }} />
    </span>
  )
}

/** One step in a line: its drawing, its name and from which level. */
export function StepRow(props: {
  step: PanelStep
  who: string
  texts: Poe2Texts
  isNow?: boolean
}): React.JSX.Element {
  const { step, who, texts, isNow } = props
  const row = useRef<HTMLLIElement>(null)
  useEffect(() => {
    if (isNow) {
      row.current?.scrollIntoView({ block: 'center' })
    }
  }, [isNow, step.id])
  return (
    <li ref={row} data-done={step.isDone || undefined} aria-current={isNow ? 'step' : undefined}>
      <StepFigure step={step} who={who} />
      <span>
        <b>{step.name}</b>
        {isNow && step.note ? <small>{step.note}</small> : null}
      </span>
      {step.isDone ? (
        <Icon name="accept" inherit size={18} />
      ) : step.level === null ? null : (
        <small>{texts.t('levelShort', { n: step.level })}</small>
      )}
    </li>
  )
}

/** The steps of the act they are in; the next one in sight and in cream. */
export function PanelCampaign(props: {
  act: NonNullable<PanelReport['act']>
  who: string
  texts: Poe2Texts
}): React.JSX.Element {
  const { act, who, texts } = props
  const done = act.steps.filter(({ isDone }) => isDone).length
  return (
    <div className="pn-campaign">
      <p className="pn-head">
        <b>{act.name}</b>
        <span className="pn-quiet">
          {texts.t('levelDoneOf', { n: done, all: act.steps.length })}
        </span>
      </p>
      <ul className="pn-steps pn-scroll">
        {act.steps.map((step) => (
          <StepRow
            key={step.id}
            step={step}
            who={who}
            texts={texts}
            isNow={step.id === act.now}
          />
        ))}
      </ul>
    </div>
  )
}
