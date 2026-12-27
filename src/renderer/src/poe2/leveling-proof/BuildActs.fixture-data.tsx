import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { Icon } from '../shell/Icon'
import type { ImageName } from '../shell/item-images'
import { PieceFigure } from '../shell/PieceFigure'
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
import type { Leveling, PieceStep } from './steps.fixture-data'
import '../styles/poe2-phases.css'
import '../styles/poe2-gear.css'

const WORN = {
  weapon: 'Attuned_Wand',
  helmet: 'Magus_Tiara',
  amulet: 'Solar_Amulet',
  offhand: 'Oracular_Focus',
  ring1: 'Sapphire_Ring',
  body: 'Altar_Robe',
  ring2: 'Amethyst_Ring',
  gloves: 'Adorned_Gloves',
  belt: 'Fine_Belt',
  boots: 'Elaborate_Sandals'
} as const satisfies Partial<Record<ItemSlot, ImageName>>
const PLACES = Object.keys(WORN) as (keyof typeof WORN)[]

function Gear({ of }: { of: Leveling }): React.JSX.Element {
  const steps = of.moment === 'none' ? [] : of.steps
  return (
    <div className="gear-board">
      <div className="inventory">
        {PLACES.map((slot) => {
          const step = steps.find(
            (one): one is PieceStep => one.is === 'piece' && one.slot === slot
          )
          const done = step ? of.isDone(step.id) : false
          return (
            <button
              key={slot}
              type="button"
              className={`slot ${slot} ${step && !done ? 'rare lv-swap' : 'magic'}`}
              aria-label={step ? `${step.name}, ${step.when}` : slot}
              aria-pressed={step ? done : undefined}
              onClick={() => step && of.toggle(step.id)}
            >
              <PieceFigure slot={slot} image={WORN[slot]} kind={null} empty={false} />
              {step ? done ? <Mark done /> : <em>{step.when}</em> : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Stages({ of }: { of: Leveling }): React.JSX.Element {
  const stages = of.over
    ? [
        ['Campanha', '1 bônus ficou', 'done'],
        ['Começo do endgame', `${of.doneCount} de ${of.steps.length}`, 'now'],
        ['Nv 80', '', 'later'],
        ['Final', '', 'later']
      ]
    : of.acts.map(({ name, state }) => [
        name,
        state === 'now' ? `${of.doneCount} de ${of.steps.length}` : '',
        state
      ])
  return (
    <div className="phases detailed lv-stages">
      {stages.map(([name, said, state]) => (
        <button key={name} type="button" data-state={state} aria-pressed={state === 'now'}>
          <span>
            <b>{name}</b>
            {said ? <small>{said}</small> : null}
          </span>
          {state === 'done' ? <Mark done /> : null}
        </button>
      ))}
    </div>
  )
}

/** Proposal B: the Build tab, with the acts where its stages are. */
export function BuildActs({ of }: { of: Leveling }): React.JSX.Element {
  const isEmpty = of.moment === 'none'
  const { next } = of
  const bonuses = of.steps.filter((step) => step.is === 'bonus' && step !== next)
  return (
    <div className="character build lv-build">
      <Art />
      <header>
        <div className="title-line">
          <span className="eyebrow">Lich · Nível {of.level}</span>
          {isEmpty ? null : <SpoilerSwitch of={of} />}
        </div>
        <button type="button" className="lv-build-name" title="Minhas builds">
          <h1>Pretend Lich</h1>
          <Icon name="followers" size={22} />
        </button>
      </header>
      {isEmpty ? (
        <div className="lv-ask">
          <Icon name="otherWay" size={26} />
          <b>Campanha, ato por ato</b>
          <AskButton />
        </div>
      ) : (
        <>
          <Stages of={of} />
          {next ? (
            <div className="lv-line">
              <StepPicture step={next} />
              <span className="muted">Próximo</span>
              <b>{next.name}</b>
              {saidOf(next) ? <span className="muted">{saidOf(next)}</span> : null}
              {of.spoilers ? <Where step={next} /> : null}
              <DoneButton of={of} step={next} />
            </div>
          ) : null}
        </>
      )}
      <div className="lv-two">
        <section>
          <RuledTitle>Equipamento</RuledTitle>
          <Gear of={of} />
        </section>
        <section>
          <RuledTitle>Gemas</RuledTitle>
          <ul className="lv-skills">
            {of.skills.map((skill) => (
              <SkillRow key={skill.name} of={of} skill={skill} named={false} />
            ))}
          </ul>
        </section>
        {isEmpty ? null : (
          <section className="lv-bonuses">
            <RuledTitle>{of.over ? 'Ficou para trás' : 'Bônus permanentes'}</RuledTitle>
            <div>
              {bonuses.map((step) => (
                <StepButton key={step.id} of={of} step={step} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
