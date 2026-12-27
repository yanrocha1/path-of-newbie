import type { LevelingStep } from '../../../../shared/poe2/leveling'
import { useTipAnchor } from '../game-tip/use-tip-anchor'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { isDone } from './road-plan'
import { StepPicture } from './StepPicture'
import type { LevelingWords } from './step-words'

type Kind = 'done' | 'next' | 'later'
type Spot = { readonly x: number; readonly y: number }

/** What is done takes little of the road, and the next step the most. */
const ROOM: Record<Kind, number> = { done: 84, next: 216, later: 148 }
const HEIGHTS = [56, 32, 58, 36, 46, 28, 54, 32, 52]
/** With so few the road would be one stretched line. */
const FEW = 4

const kindOf = (step: LevelingStep): Kind =>
  isDone(step) ? 'done' : step.state === 'now' ? 'next' : 'later'

function spotsOf(kinds: readonly Kind[]): {
  readonly spots: readonly Spot[]
  readonly width: number
} {
  const margin = kinds.length < FEW ? (FEW - kinds.length) * 0.5 * ROOM.later : 0
  const width = kinds.reduce((sum, kind) => sum + ROOM[kind], margin * 2)
  let before = margin
  const spots = kinds.map((kind, at) => {
    const x = ((before + ROOM[kind] / 2) / width) * 100
    before += ROOM[kind]
    return { x, y: HEIGHTS[at % HEIGHTS.length] ?? 50 }
  })
  return { spots, width }
}

function wayBetween(from: Spot, to: Spot): string {
  const middle = (from.x + to.x) / 2
  return `M${from.x} ${from.y}C${middle} ${from.y} ${middle} ${to.y} ${to.x} ${to.y}`
}

type Placed = React.CSSProperties & { readonly '--y': number }
const placeOf = ({ x, y }: Spot): Placed => ({ left: `${x}%`, '--y': y / 100 })

function Way(props: {
  spots: readonly Spot[]
  kinds: readonly (Kind | undefined)[]
}): React.JSX.Element {
  const { spots, kinds } = props
  const all = [{ x: -4, y: 46 }, ...spots, { x: 104, y: 42 }]
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {all.slice(1).map((to, at) => (
        <path key={at} d={wayBetween(all[at] ?? to, to)} data-kind={kinds[at] ?? 'later'} />
      ))}
    </svg>
  )
}

function Stop(props: {
  step: LevelingStep
  spot: Spot
  words: LevelingWords
  isChosen: boolean
  onChoose: () => void
}): React.JSX.Element {
  const { step, spot, words, isChosen, onChoose } = props
  const { t } = useText()
  const kind = kindOf(step)
  const { name, small } = words.step(step)
  const place = words.spoiler(step)
  const state = step.state === 'seen' ? t('levelSeen') : kind === 'done' ? t('levelDone') : null
  // The others have their name under them.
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
      style={placeOf(spot)}
      aria-current={kind === 'next' ? 'step' : undefined}
      aria-pressed={isChosen}
      aria-label={[name, small, state].filter(Boolean).join(', ')}
      {...tip}
      onClick={onChoose}
    >
      <StepPicture step={step} />
      {kind === 'done' ? (
        <i className="lv-mark" aria-hidden="true">
          <Icon name="accept" size={12} inherit />
        </i>
      ) : null}
      {kind === 'later' ? (
        <span className="lv-name">
          <b>{name}</b>
          {place?.area || place?.target ? (
            [place.area, place.target].map((line) => line && <small key={line}>{line}</small>)
          ) : small ? (
            <small>{small}</small>
          ) : null}
        </span>
      ) : null}
    </button>
  )
}

/** The steps of one act in the order they come, on a way that goes on past both sides. */
export function Road(props: {
  roadRef: React.RefObject<HTMLDivElement | null>
  steps: readonly LevelingStep[]
  words: LevelingWords
  chosen: string | null
  label: string
  onChoose: (step: LevelingStep) => void
}): React.JSX.Element {
  const { steps, words, roadRef } = props
  const kinds = steps.map(kindOf)
  const { spots, width } = spotsOf(kinds)
  return (
    <div className="lv-road">
      <div ref={roadRef} className="lv-road-view" role="group" aria-label={props.label}>
        <div className="lv-road-all" style={{ minWidth: width }}>
          <Way spots={spots} kinds={kinds} />
          {steps.map((step, at) => (
            <Stop
              key={step.id}
              step={step}
              spot={spots[at] ?? { x: 50, y: 50 }}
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

const NO_STEPS: readonly Kind[] = Array.from({ length: 7 }, () => 'later')

/** Before there is a plan. */
export function EmptyRoad(): React.JSX.Element {
  const { spots } = spotsOf(NO_STEPS)
  return (
    <div className="lv-road" data-empty="" aria-hidden="true">
      <Way spots={spots} kinds={NO_STEPS} />
      {spots.map(({ x, y }) => (
        <i key={x} className="lv-stop" data-kind="empty" style={placeOf({ x, y })} />
      ))}
    </div>
  )
}
