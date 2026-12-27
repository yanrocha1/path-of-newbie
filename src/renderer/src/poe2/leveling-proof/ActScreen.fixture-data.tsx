import { Icon } from '../shell/Icon'
import { RuledTitle } from '../screens/Panel'
import {
  Art,
  AskButton,
  DoneButton,
  Mark,
  saidOf,
  SkillRow,
  SpoilerSwitch,
  StepButton,
  StepPicture,
  Where
} from './ProofParts.fixture-data'
import type { Leveling } from './steps.fixture-data'

function Rail({ of }: { of: Leveling }): React.JSX.Element {
  return (
    <nav className="lv-rail" aria-label="Atos">
      {of.acts.map(({ id, name, short, state }) => (
        <button
          key={id}
          type="button"
          data-state={state}
          aria-current={state === 'now' ? 'step' : undefined}
          aria-label={name}
          title={name}
        >
          {state === 'done' ? (
            <Mark done />
          ) : short ? (
            short
          ) : (
            <Icon name="atlas" size={18} inherit />
          )}
        </button>
      ))}
    </nav>
  )
}

function Empty({ of }: { of: Leveling }): React.JSX.Element {
  return (
    <div className="lv-act">
      <Art />
      <Rail of={of} />
      <section className="lv-act-body lv-empty">
        <span className="eyebrow">Lich · Nível {of.level}</span>
        <h1>Leveling</h1>
        <p className="muted">Gemas, trocas de peça e bônus de cada ato.</p>
        <AskButton />
      </section>
    </div>
  )
}

/** Proposal A: a tab of its own, one act at a time, which gives its place to the Atlas. */
export function ActScreen({ of }: { of: Leveling }): React.JSX.Element {
  if (of.moment === 'none') {
    return <Empty of={of} />
  }
  const { next, over } = of
  const rest = of.steps.filter((step) => step !== next)
  const bonuses = rest.filter(({ is }) => is === 'bonus')
  const pieces = rest.filter(({ is }) => is === 'piece')
  return (
    <div className="lv-act">
      <Art />
      <Rail of={of} />
      <section className="lv-act-body">
        <header>
          <div className="title-line">
            <span className="eyebrow">Lich · Nível {of.level}</span>
            <SpoilerSwitch of={of} />
          </div>
          <h1>{over ? 'Atlas' : of.title}</h1>
          {over ? (
            <div className="choices">
              <button type="button" aria-pressed="true">
                Começo
              </button>
              <button type="button" aria-pressed="false">
                Árvore do Atlas
              </button>
            </div>
          ) : null}
        </header>
        {next ? (
          <div className="lv-next">
            <StepPicture step={next} />
            <div>
              <small>{['Próximo', saidOf(next)].filter(Boolean).join(' · ')}</small>
              <h2>{next.name}</h2>
              {of.spoilers ? <Where step={next} /> : null}
            </div>
            <DoneButton of={of} step={next} />
          </div>
        ) : null}
        <div className="lv-act-rest">
          <section className="lv-bonuses">
            <RuledTitle>{over ? 'Ficou para trás' : 'Bônus permanentes'}</RuledTitle>
            <div>
              {bonuses.map((step) => (
                <StepButton key={step.id} of={of} step={step} />
              ))}
            </div>
          </section>
          <section>
            <RuledTitle>Gemas</RuledTitle>
            <ul className="lv-skills">
              {of.skills.map((skill) => (
                <SkillRow key={skill.name} of={of} skill={skill} />
              ))}
            </ul>
          </section>
          <section>
            <RuledTitle>Peças</RuledTitle>
            <div className="lv-pieces">
              {pieces.map((step) => (
                <StepButton key={step.id} of={of} step={step} />
              ))}
            </div>
          </section>
        </div>
      </section>
    </div>
  )
}
