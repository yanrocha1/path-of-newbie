import { Icon, type IconName } from '../shell/Icon'
import {
  Art,
  AskButton,
  DoneButton,
  Mark,
  saidOf,
  SkillRow,
  SpoilerSwitch,
  StepPicture,
  Where
} from './ProofParts.fixture-data'
import type { Leveling, Step } from './steps.fixture-data'

type Spot = { x: number; y: number }
/** What is done takes little of the road, and the next step the most. */
const ROOM = { done: 0.62, next: 1.7, later: 1.05 }
const HEIGHTS = [58, 34, 60, 38, 46, 30, 56, 32, 54]

function spotsOf(kinds: readonly (keyof typeof ROOM)[]): readonly Spot[] {
  const whole = kinds.reduce((sum, kind) => sum + ROOM[kind], 0)
  let before = 0
  return kinds.map((kind, at) => {
    const x = ((before + ROOM[kind] / 2) / whole) * 100
    before += ROOM[kind]
    return { x, y: HEIGHTS[at % HEIGHTS.length] ?? 50 }
  })
}

function wayBetween(from: Spot, to: Spot): string {
  const middle = (from.x + to.x) / 2
  return `M${from.x} ${from.y}C${middle} ${from.y} ${middle} ${to.y} ${to.x} ${to.y}`
}

function Road({ of }: { of: Leveling }): React.JSX.Element {
  const { steps, next } = of
  const isEmpty = of.moment === 'none'
  const kindOf = (step: Step): keyof typeof ROOM =>
    isEmpty ? 'later' : of.isDone(step.id) ? 'done' : step === next ? 'next' : 'later'
  const spots = spotsOf(steps.map(kindOf))
  const all = [{ x: -4, y: 46 }, ...spots, { x: 104, y: 42 }]
  return (
    <div className="lv-road" data-empty={isEmpty || undefined}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {all.slice(1).map((to, at) => {
          const step = steps[at]
          return (
            <path
              key={to.x}
              d={wayBetween(all[at] ?? to, to)}
              data-kind={step ? kindOf(step) : 'later'}
            />
          )
        })}
      </svg>
      {steps.map((step, at) => {
        const spot = spots[at] ?? { x: 0, y: 0 }
        const kind = kindOf(step)
        const place = { left: `${spot.x}%`, top: `${spot.y}%` }
        return isEmpty ? (
          <i key={step.id} className="lv-stop" data-kind="empty" style={place} />
        ) : (
          <button
            key={step.id}
            type="button"
            className="lv-stop"
            data-kind={kind}
            style={place}
            aria-pressed={kind === 'done'}
            aria-label={[step.name, saidOf(step)].filter(Boolean).join(', ')}
            title={
              kind === 'done' ? `${step.name}${step.seen ? ' · visto no jogo' : ''}` : undefined
            }
            onClick={() => of.toggle(step.id)}
          >
            <StepPicture step={step} />
            {kind === 'done' ? <Mark done /> : null}
            {kind === 'later' ? (
              <span>
                <b>{step.name}</b>
                {of.spoilers && step.is === 'bonus' ? (
                  <>
                    <small>{step.map}</small>
                    <small>{step.boss}</small>
                  </>
                ) : saidOf(step) ? (
                  <small>{saidOf(step)}</small>
                ) : null}
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}

const BROUGHT: readonly (readonly [IconName, string, string])[] = [
  ['tree', '24', 'pontos'],
  ['spirit', '100', 'Spirit'],
  ['fire', '+10%', 'fogo'],
  ['cold', '+10%', 'gelo']
]

function Foot({ of }: { of: Leveling }): React.JSX.Element {
  return of.over ? (
    <dl className="lv-brought" aria-label="O que veio da campanha">
      <h3>Da campanha</h3>
      {BROUGHT.map(([icon, amount, name]) => (
        <div key={name}>
          <Icon name={icon} />
          <dd>{amount}</dd>
          <dt>{name}</dt>
        </div>
      ))}
    </dl>
  ) : (
    <nav className="lv-acts" aria-label="Atos">
      {of.acts.map(({ id, name, state }) => (
        <button
          key={id}
          type="button"
          data-state={state}
          aria-current={state === 'now' ? 'step' : undefined}
        >
          {state === 'done' ? <Mark done /> : null}
          {name}
        </button>
      ))}
    </nav>
  )
}

/** Proposal C: Jogando itself. One step at a time, on a road in the order it happens. */
export function RoadScreen({ of }: { of: Leveling }): React.JSX.Element {
  const isEmpty = of.moment === 'none'
  const { next } = of
  return (
    <div className="lv-way">
      <Art />
      <header>
        {isEmpty || !next ? (
          <>
            <span className="eyebrow">Lich · Nível {of.level}</span>
            <h1>Sua campanha</h1>
            {isEmpty ? <AskButton /> : null}
          </>
        ) : (
          <>
            <div className="title-line">
              <span className="eyebrow">
                {[of.title, 'Próximo passo', saidOf(next)].filter(Boolean).join(' · ')}
              </span>
              <SpoilerSwitch of={of} />
            </div>
            <h1>{next.name}</h1>
            {of.spoilers ? <Where step={next} /> : null}
            <div className="lv-do">
              <DoneButton of={of} step={next} />
              <button type="button" className="lv-point">
                <Icon name="tree" size={18} />1 ponto na árvore
              </button>
            </div>
          </>
        )}
      </header>
      <Road of={of} />
      {isEmpty ? null : (
        <ul className="lv-skills lv-in-use" aria-label="Gemas em uso">
          {of.skills.map((skill) => (
            <SkillRow key={skill.name} of={of} skill={skill} named={false} />
          ))}
        </ul>
      )}
      <Foot of={of} />
    </div>
  )
}
