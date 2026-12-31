import type { LevelingPiece, LevelingStep } from '../../../../shared/poe2/leveling'
import type { TextKey } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { toggleStep } from './leveling-store'
import { isDone } from './road-plan'
import { StepOptions, Why } from './StepHead'
import { StepPicture } from './StepPicture'
import { didOf, levelKeyOf, type LevelingWords } from './step-words'
import { WholeWords } from './WholeWords'

export type RowContext = {
  readonly words: LevelingWords
  readonly next: string | null
  readonly left: ReadonlySet<string>
  readonly leaving: ReadonlyMap<string, LevelingPiece>
}

/** The same button before and after the click, so the keyboard stays on it. */
function Mark(props: { step: LevelingStep; name: string; isNow: boolean }): React.JSX.Element {
  const { step, name, isNow } = props
  const { t } = useText()
  const done = isDone(step)
  const did = t(didOf(step))
  return (
    <button
      type="button"
      role="checkbox"
      className="ll-mark"
      data-now={isNow || undefined}
      aria-checked={done}
      aria-label={`${did}: ${name}${step.state === 'seen' ? `, ${t('levelSeen')}` : ''}`}
      title={done ? t('levelUnmark') : did}
      onClick={() => void toggleStep(step.id, done)}
    >
      <Icon name="accept" size={isNow ? 18 : 16} inherit />
      {isNow ? did : null}
    </button>
  )
}

/** What the plan takes out when the step comes in; null when it does not say. */
function leavingOf(step: LevelingStep, leaving: RowContext['leaving']): LevelingStep | null {
  if (step.kind === 'piece') {
    return leaving.get(step.id) ?? null
  }
  return (step.kind === 'gem' || step.kind === 'support') && step.instead
    ? { ...step, gem: step.instead }
    : null
}

function Leaving({ step, words }: { step: LevelingStep; words: LevelingWords }): React.JSX.Element {
  const { t } = useText()
  return (
    <div className="ll-out">
      <StepPicture step={step} />
      <span>
        <small>{t('levelOut')}</small>
        {words.step(step).name}
      </span>
    </div>
  )
}

/** One step of the plan, on one line. */
export function ListRow(props: {
  step: LevelingStep
  context: RowContext
  /** What a bonus is good for, the first time the act gives one like it. */
  gives?: TextKey | null
}): React.JSX.Element {
  const { step, context, gives } = props
  const { words } = context
  const { t } = useText()
  const { name, small, why } = words.step(step)
  const { text, how } = words.note(step)
  const isNow = step.id === context.next
  const done = isDone(step)
  const out = leavingOf(step, context.leaving)
  const choice = step.kind === 'bonus' ? step.choice : null
  const reason = why ?? (choice?.why && words.text(choice.why))
  const give = gives && !done ? t(gives) : null
  const due = done ? null : reason
  const said = [text, how, give, due].filter((one) => typeof one === 'string')
  const isLeft = context.left.has(step.id)
  return (
    <li
      className="ll-row"
      data-step={step.id}
      data-kind={step.kind}
      data-state={isNow ? 'now' : done ? 'done' : 'later'}
      aria-current={isNow ? 'step' : undefined}
    >
      <StepPicture step={step} />
      <div className="ll-words">
        {isNow || isLeft ? (
          <span className="ll-tag">{t(isNow ? 'levelNext' : 'levelMissing')}</span>
        ) : null}
        <div className="ll-swap">
          <span className="ll-name">
            {out && !isNow ? <small>{t('levelIn')}</small> : null}
            <b>{name}</b>
          </span>
          {out ? <Leaving step={out} words={words} /> : null}
        </div>
        {said.length > 0 ? (
          <WholeWords words={said} hasMore={how !== null && !isNow}>
            {text ? <p className="lv-note">{text}</p> : null}
            {isNow && how ? <p className="ll-why">{how}</p> : null}
            {give ? <p className="ll-why">{give}</p> : null}
            {due ? (
              <p className="ll-why">
                <Why key={due} text={due} />
              </p>
            ) : null}
          </WholeWords>
        ) : null}
        {choice && step.kind === 'bonus' ? (
          done ? (
            choice.taken ? (
              <p className="ll-why">{small}</p>
            ) : null
          ) : (
            <StepOptions step={step} words={words} />
          )
        ) : null}
      </div>
      <span className="ll-level">
        {step.level === null ? null : t(levelKeyOf(step), { n: step.level })}
      </span>
      <Mark step={step} name={name} isNow={isNow} />
    </li>
  )
}
