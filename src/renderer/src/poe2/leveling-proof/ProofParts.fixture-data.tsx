import { ClassArt } from '../art/ClassArt'
import { GemStone } from '../shell/GemStone'
import { Icon } from '../shell/Icon'
import { ItemImage } from '../shell/item-images'
import type { Leveling, Skill, Step, Support } from './steps.fixture-data'

export const LICH = { className: 'Witch', ascendancy: 'Lich' }
export const Art = (): React.JSX.Element => <ClassArt character={LICH} />

export function StepPicture({ step }: { step: Step }): React.JSX.Element {
  return (
    <span className={`lv-picture is-${step.is}`}>
      {step.is === 'bonus' ? (
        <Icon name={step.icon} size={24} />
      ) : step.is === 'gem' ? (
        <GemStone name={step.gem} image={step.image} support={step.support} />
      ) : (
        <ItemImage name={step.image} />
      )}
    </span>
  )
}

export function Mark({ done }: { done: boolean }): React.JSX.Element {
  return (
    <i className="lv-mark" data-done={done || undefined} aria-hidden="true">
      {done ? <Icon name="accept" size={12} inherit /> : null}
    </i>
  )
}

export const saidOf = (step: Step): string => (step.is === 'bonus' ? (step.act ?? '') : step.when)

export function Where({ step }: { step: Step }): React.JSX.Element | null {
  return step.is === 'bonus' ? (
    <span className="lv-where">
      <span>
        <Icon name="atlas" size={16} />
        {step.map}
      </span>
      <span>
        <Icon name="target" size={16} />
        {step.boss}
      </span>
    </span>
  ) : null
}

const VERB = { bonus: 'Peguei', gem: 'Coloquei', piece: 'Troquei' } as const

export function DoneButton({ of, step }: { of: Leveling; step: Step }): React.JSX.Element {
  return (
    <button type="button" className="primary" onClick={() => of.toggle(step.id)}>
      <Icon name="accept" size={18} inherit />
      {VERB[step.is]}
    </button>
  )
}

/** One step as a whole button: a click marks it, another takes the mark away. */
export function StepButton({ of, step }: { of: Leveling; step: Step }): React.JSX.Element {
  const done = of.isDone(step.id)
  const words =
    of.spoilers && step.is === 'bonus'
      ? [step.map, step.boss]
      : done && step.seen
        ? ['visto no jogo']
        : saidOf(step)
          ? [saidOf(step)]
          : []
  return (
    <button
      type="button"
      className="item lv-step"
      aria-pressed={done}
      title={done && step.seen ? 'Visto no jogo' : undefined}
      onClick={() => of.toggle(step.id)}
    >
      <StepPicture step={step} />
      <b>{step.name}</b>
      <Mark done={done} />
      {words.length > 0 ? (
        <small>
          {words.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </small>
      ) : null}
    </button>
  )
}

export function SpoilerSwitch({ of }: { of: Leveling }): React.JSX.Element {
  return (
    <button
      type="button"
      className="lv-spoilers"
      aria-pressed={of.spoilers}
      onClick={() => of.setSpoilers(!of.spoilers)}
    >
      <Icon name={of.spoilers ? 'overview' : 'locked'} size={16} inherit />
      {of.spoilers ? 'Com spoilers' : 'Sem spoilers'}
    </button>
  )
}

function Stone(props: {
  of: Leveling
  one: Support
  support?: boolean
  named?: boolean
}): React.JSX.Element {
  const { of, one, support = false, named = true } = props
  const waits = !of.isDone(one.step)
  return (
    <span className="lv-stone" data-waits={waits || undefined} title={one.name}>
      <GemStone name={one.gem} image={one.image} support={support} />
      {named ? <span>{one.name}</span> : null}
    </span>
  )
}

/** A skill and its supports, as stones. What waits for a later step is dim. */
export function SkillRow(props: {
  of: Leveling
  skill: Skill
  named?: boolean
}): React.JSX.Element {
  const { of, skill, named } = props
  return (
    <li className="lv-skill">
      <Stone of={of} one={skill} />
      <span className="lv-supports">
        {skill.supports.map((one) => (
          <Stone key={one.name} of={of} one={one} support named={named} />
        ))}
      </span>
    </li>
  )
}

export function AskButton(): React.JSX.Element {
  return (
    <button type="button" className="primary">
      <Icon name="chat" size={18} inherit />
      Pedir à IA para montar
    </button>
  )
}
