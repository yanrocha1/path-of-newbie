import { useRef } from 'react'
import type {
  LevelingBonus,
  LevelingChoice,
  LevelingOption,
  LevelingStep
} from '../../../../shared/poe2/leveling'
import { useTipAnchor } from '../game-tip/use-tip-anchor'
import { useText } from '../i18n/use-text'
import { useMoveOnChange } from '../motion/use-motion'
import { Icon } from '../shell/Icon'
import { chooseOption, markStep } from './leveling-store'
import { isDone } from './road-plan'
import { showPlaceOf } from './shown-places'
import { shortOption } from './short-names'
import { StepNote } from './StepNote'
import { DID, type LevelingWords } from './step-words'

const ARRIVES = [
  { opacity: 0.1, transform: 'translateY(0.45em)' },
  { opacity: 1, transform: 'none' }
]

function Option(props: {
  step: LevelingBonus
  option: LevelingOption
  choice: LevelingChoice
  words: LevelingWords
}): React.JSX.Element {
  const { step, option, choice, words } = props
  const { t } = useText()
  const isTaken = choice.taken === option.id
  const isAdvised = choice.advised === option.id
  const name = words.text(shortOption(option))
  const whole = words.text(option.gives)
  const { onClick: _pins, ...tip } = useTipAnchor(
    name === whole ? null : { kind: 'words', title: whole, lines: [] }
  )
  return (
    <li>
      <button
        type="button"
        className="item"
        aria-pressed={isTaken}
        data-advised={isAdvised || undefined}
        {...tip}
        onClick={() => void chooseOption(step.id, isTaken ? null : option.id)}
      >
        {isTaken ? <Icon name="accept" size={16} inherit /> : null}
        {name}
        {isAdvised ? <small>{t('levelForBuild')}</small> : null}
      </button>
    </li>
  )
}

/** What a bonus lets one choose, in few words, and which the build asks for. */
export function StepOptions(props: {
  step: LevelingBonus
  words: LevelingWords
}): React.JSX.Element | null {
  const { step, words } = props
  const { t } = useText()
  const { choice } = step
  if (!choice || choice.options.length === 0) {
    return null
  }
  return (
    <ul className="lv-options" aria-label={t('levelOptions')}>
      {choice.options.map((option) => (
        <Option key={option.id} step={step} option={option} choice={choice} words={words} />
      ))}
    </ul>
  )
}
/** Got it, put it in, swapped it; and what is marked can be taken back. */
export function DidButton({ step }: { step: LevelingStep }): React.JSX.Element {
  const { t } = useText()
  const done = isDone(step)
  return (
    <button
      type="button"
      className={done ? 'secondary' : 'primary'}
      onClick={() => void markStep(step.id, !done)}
    >
      <Icon name={done ? 'undo' : 'accept'} size={18} inherit />
      {t(done ? 'levelUnmark' : DID[step.kind])}
    </button>
  )
}

/** Two lines at most, and all of it for the hand that rests there. */
export function Why({ text }: { text: string }): React.JSX.Element {
  const { onClick: _pins, ...tip } = useTipAnchor({ kind: 'words', title: text, lines: [] })
  return <span {...tip}>{text}</span>
}

/** One step as the title of the screen. */
export function StepHead(props: {
  step: LevelingStep
  words: LevelingWords
  eyebrow: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  const { step, words } = props
  const { t } = useText()
  const { name, why } = words.step(step)
  const { text, how, hides } = words.note(step)
  const title = useRef<HTMLHeadingElement>(null)
  useMoveOnChange(title, step.id, ARRIVES, { duration: 280 })
  return (
    <>
      {props.eyebrow}
      <h1 ref={title} data-long={name.length > 22 || undefined}>
        {name}
      </h1>
      <StepNote
        id={step.id}
        note={text}
        hides={hides}
        how={how}
        where={t('levelWhere')}
        onWhere={() => showPlaceOf(step.id)}
      />
      {how || why ? (
        <p className="lv-more">
          {how ? <span className="lv-how">{how}</span> : null}
          {why ? <Why key={why} text={why} /> : null}
        </p>
      ) : null}
      {step.kind === 'bonus' ? <StepOptions step={step} words={words} /> : null}
      <div className="lv-do">
        <DidButton step={step} />
        {props.children}
      </div>
    </>
  )
}
