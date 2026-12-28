import type { LevelingStep } from '../../../../shared/poe2/leveling'
import road from '../assets/paintings/road.webp'
import traveller from '../assets/paintings/traveller.webp'
import { useTipAnchor } from '../game-tip/use-tip-anchor'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { isDone } from './road-plan'
import { StepPicture } from './StepPicture'
import type { LevelingWords } from './step-words'

type Kind = 'done' | 'next' | 'later'

const kindOf = (step: LevelingStep): Kind =>
  isDone(step) ? 'done' : step.state === 'now' ? 'next' : 'later'

function Stop(props: {
  step: LevelingStep
  words: LevelingWords
  isChosen: boolean
  onChoose: () => void
}): React.JSX.Element {
  const { step, words, isChosen, onChoose } = props
  const { t } = useText()
  const kind = kindOf(step)
  const { name, small } = words.step(step)
  const place = words.spoiler(step)
  const state = step.state === 'seen' ? t('levelSeen') : kind === 'done' ? t('levelDone') : null
  const inLevel = t('levelInLevel', { n: step.level ?? 0 })
  const under =
    kind !== 'later'
      ? []
      : place?.area || place?.target
        ? [place.area, place.target]
        : [small === t('levelShort', { n: step.level ?? 0 }) ? inLevel : small]
  const { onClick: _pins, ...tip } = useTipAnchor(
    kind === 'later'
      ? null
      : { kind: 'words', title: name, lines: small ? [small] : [], ...(state && { state }) }
  )
  return (
    <button
      type="button"
      className="lv-stop"
      data-step={step.id}
      data-kind={kind}
      aria-current={kind === 'next' ? 'step' : undefined}
      aria-pressed={isChosen}
      aria-label={[name, small, state].filter(Boolean).join(', ')}
      {...tip}
      onClick={onChoose}
    >
      {kind === 'next' ? <img className="lv-traveller" src={traveller} alt="" /> : null}
      <span className="lv-spot">
        <StepPicture step={step} />
        {kind === 'done' ? (
          <i aria-hidden="true">
            <Icon name="accept" size={14} inherit />
          </i>
        ) : null}
      </span>
      <span className="lv-name">
        <b>{name}</b>
        {under.map((line) => line && <small key={line}>{line}</small>)}
      </span>
    </button>
  )
}

/** The painting stands on the line of the steps, however wide the window is. */
function Landscape(): React.JSX.Element {
  return <img className="lv-landscape" src={road} alt="" />
}

/** The steps of one act in the order they come, on one straight line with whoever walks it. */
export function Road(props: {
  roadRef: React.RefObject<HTMLDivElement | null>
  steps: readonly LevelingStep[]
  words: LevelingWords
  chosen: string | null
  label: string
  onChoose: (step: LevelingStep) => void
}): React.JSX.Element {
  const { steps, words, roadRef } = props
  return (
    <div className="lv-road">
      <Landscape />
      <div ref={roadRef} className="lv-road-view" role="group" aria-label={props.label}>
        <div className="lv-road-all">
          {steps.map((step) => (
            <Stop
              key={step.id}
              step={step}
              words={words}
              isChosen={props.chosen === step.id}
              onChoose={() => props.onChoose(step)}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

/** Before there is a plan: whoever will walk it is there already. */
export function EmptyRoad(): React.JSX.Element {
  return (
    <div className="lv-road" data-empty="" aria-hidden="true">
      <Landscape />
      <img className="lv-traveller" src={traveller} alt="" />
    </div>
  )
}
