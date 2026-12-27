import { useId, useRef } from 'react'
import type {
  LevelingAct,
  LevelingGain,
  LevelingStep,
  LevelingUnknown
} from '../../../../shared/poe2/leveling'
import type { TextKey } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import { useOpens } from '../motion/use-opens'
import { GemStone } from '../shell/GemStone'
import { Icon, type IconName } from '../shell/Icon'
import { imageNamed } from '../shell/item-images'
import type { ListedAct, ListedSkill } from './list-plan'
import { ListRow, type RowContext } from './ListRow'
import { isDone } from './road-plan'

const UNKNOWN = {
  gems: 'levelGems',
  pieces: 'levelPieces',
  points: 'levelTree'
} as const satisfies Record<LevelingUnknown, TextKey>

const GIVES: Readonly<Partial<Record<LevelingGain, TextKey>>> = {
  spirit: 'levelGivesSpirit',
  points: 'levelGivesPoints',
  charm: 'levelGivesCharm',
  fire: 'levelGivesResistance',
  cold: 'levelGivesResistance',
  lightning: 'levelGivesResistance'
}

/** What each one is good for, said once in the act. */
function givesOf(steps: readonly LevelingStep[]): readonly (TextKey | null)[] {
  const said = new Set<TextKey>()
  return steps.map((step) => {
    const key =
      step.kind === 'ascendancy'
        ? 'levelGivesAscendancy'
        : step.kind === 'bonus'
          ? step.gains.map((gain) => GIVES[gain]).find(Boolean)
          : null
    if (!key || said.has(key) || isDone(step)) {
      return null
    }
    said.add(key)
    return key
  })
}

function Group(props: {
  icon: IconName
  name: TextKey
  children: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  const id = useId()
  return (
    <section className="ll-group" aria-labelledby={id}>
      <h3 id={id}>
        <Icon name={props.icon} size={20} />
        {t(props.name)}
      </h3>
      <div>{props.children}</div>
    </section>
  )
}

function Rows(props: {
  steps: readonly LevelingStep[]
  context: RowContext
  gives?: readonly (TextKey | null)[]
}): React.JSX.Element | null {
  const { steps, context, gives } = props
  return steps.length > 0 ? (
    <ul className="ll-rows">
      {steps.map((step, at) => (
        <ListRow key={step.id} step={step} context={context} gives={gives?.[at]} />
      ))}
    </ul>
  ) : null
}

function Skill({ skill, context }: { skill: ListedSkill; context: RowContext }): React.JSX.Element {
  const { t } = useText()
  const { gem } = context.words
  return (
    <div className="ll-skill">
      {skill.steps.length > 0 ? (
        <Rows steps={skill.steps} context={context} />
      ) : (
        <div className="ll-has">
          <GemStone name={skill.gem} image={imageNamed(skill.gem)} />
          <span>
            <b>{gem(skill.gem)}</b>
            <small>
              {skill.had.length > 0
                ? t('levelWith', { names: skill.had.map(gem).join(', ') })
                : t('levelHas')}
            </small>
          </span>
        </div>
      )}
      <Rows steps={skill.supports} context={context} />
    </div>
  )
}

function GemLine(props: {
  label: TextKey
  gems: readonly string[]
  context: RowContext
}): React.JSX.Element | null {
  const { t } = useText()
  return props.gems.length > 0 ? (
    <p className="ll-gems">
      <span>{t(props.label)}</span>
      {props.gems.map((name) => (
        <span key={name} className="ll-gem">
          <GemStone name={name} image={imageNamed(name)} />
          {props.context.words.gem(name)}
        </span>
      ))}
    </p>
  ) : null
}

function ActBody(props: {
  act: LevelingAct
  listed: ListedAct
  context: RowContext
  /** Pressed to open, and not there from the start. */
  opens: boolean
}): React.JSX.Element {
  const { act, listed, context } = props
  const { t } = useText()
  const body = useRef<HTMLDivElement>(null)
  useOpens(body, props.opens)
  const { skills, gone, kept, pieces, campaign, points } = listed
  return (
    <div ref={body} className="ll-body">
      {skills.length + gone.length > 0 ? (
        <Group icon="gems" name="levelGems">
          {skills.map((skill) => (
            <Skill key={skill.gem} skill={skill} context={context} />
          ))}
          <GemLine label="levelGone" gems={gone} context={context} />
          <GemLine label="levelKept" gems={kept} context={context} />
        </Group>
      ) : null}
      {pieces.length > 0 ? (
        <Group icon="build" name="levelPieces">
          <Rows steps={pieces} context={context} />
        </Group>
      ) : null}
      {campaign.length > 0 ? (
        <Group icon="flag" name="levelCampaign">
          <Rows steps={campaign} context={context} gives={givesOf(campaign)} />
        </Group>
      ) : null}
      {points.length > 0 ? (
        <Group icon="tree" name="levelTree">
          <Rows steps={points} context={context} />
        </Group>
      ) : null}
      {act.unknown.length > 0 ? (
        <p className="ll-unknown">
          {t('levelNotSaid', {
            names: act.unknown.map((one) => t(UNKNOWN[one]).toLowerCase()).join(', ')
          })}
        </p>
      ) : null}
    </div>
  )
}

/** One act of the list. One already behind is a line that opens, with what was missed still under it. */
export function ListAct(props: {
  act: LevelingAct
  listed: ListedAct
  context: RowContext
  /** Steps that were left behind at any time since the list opened. */
  missed: ReadonlySet<string>
  isHome: boolean
  /** Null for an act that does not fold. */
  isOpen: boolean | null
  onFold: () => void
  children?: React.ReactNode
}): React.JSX.Element {
  const { act, listed, context, isHome, isOpen } = props
  const { t } = useText()
  const { words } = context
  const id = useId()
  const done = act.steps.filter(isDone).length
  const all = act.steps.length
  const missed = act.steps.filter((step) => props.missed.has(step.id))
  const count = t('levelDoneOf', { n: done, all })
  const levels =
    act.to === null
      ? t('levelLevelsOn', { from: act.from })
      : t('levelLevels', { from: act.from, to: act.to })
  const about = [levels, act.goal === null ? null : t('levelGoal', { n: act.goal })]
    .filter(Boolean)
    .join(' · ')
  return (
    <section
      className="ll-act"
      data-act={act.id}
      data-home={isHome || undefined}
      data-folded={isOpen === false || undefined}
      aria-labelledby={id}
    >
      <header>
        <h2 id={id}>
          {isOpen === null ? (
            words.act(act.id)
          ) : (
            <button type="button" className="ll-fold" aria-expanded={isOpen} onClick={props.onFold}>
              {words.act(act.id)}
              <Icon name="arrow" size={16} inherit />
            </button>
          )}
        </h2>
        <p className="ll-about">{about}</p>
        <p className="ll-count">
          <i
            aria-hidden="true"
            style={{ '--done': all === 0 ? 0 : done / all } as React.CSSProperties}
          />
          {count}
        </p>
      </header>
      {props.children}
      {isOpen === false ? (
        <Rows steps={missed} context={context} />
      ) : (
        <ActBody act={act} listed={listed} context={context} opens={isOpen !== null} />
      )}
    </section>
  )
}
