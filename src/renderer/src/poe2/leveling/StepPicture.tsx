import type { LevelingBonus, LevelingGain, LevelingStep } from '../../../../shared/poe2/leveling'
import { ClassSymbol } from '../art/ClassSymbol'
import { itemKind, piecePicture } from '../build/item-look'
import { useShownCharacter } from '../build/shown-character'
import { GemStone } from '../shell/GemStone'
import { Icon, type IconName } from '../shell/Icon'
import { imageNamed } from '../shell/item-images'
import { PieceFigure } from '../shell/PieceFigure'

const GAIN_ICONS: Record<LevelingGain, IconName> = {
  points: 'tree',
  spirit: 'spirit',
  fire: 'fire',
  cold: 'cold',
  lightning: 'lightning',
  life: 'life',
  mana: 'mana',
  charm: 'charm',
  choice: 'assorted'
}
const MOST_GAINS = 3
/** The options with a drawing of their own. */
const PICKED: Readonly<Record<string, LevelingGain>> = {
  fire: 'fire',
  cold: 'cold',
  lightning: 'lightning',
  mana: 'mana'
}

/** That there is something to choose is in the words; the drawing says what it gives. */
function gainsOf({ gains, choice }: LevelingBonus): readonly LevelingGain[] {
  const given = gains.filter((gain) => gain !== 'choice')
  const picked = PICKED[choice?.taken ?? choice?.advised ?? '']
  return given.length > 0 ? given : picked ? [picked] : gains
}

function Drawing({ step }: { step: LevelingStep }): React.JSX.Element {
  const character = useShownCharacter()
  switch (step.kind) {
    case 'bonus':
      return (
        <>
          {gainsOf(step)
            .slice(0, MOST_GAINS)
            .map((gain) => (
              <Icon key={gain} name={GAIN_ICONS[gain]} />
            ))}
        </>
      )
    case 'ascendancy':
      return <ClassSymbol character={character} size={36} />
    case 'gem':
    case 'support':
      return (
        <GemStone name={step.gem} image={imageNamed(step.gem)} support={step.kind === 'support'} />
      )
    case 'piece':
      return (
        <PieceFigure
          slot={step.slot}
          image={step.unique || !step.base ? null : imageNamed(step.base)}
          picture={piecePicture({
            isUnique: step.unique !== null,
            name: step.unique,
            base: step.base
          })}
          kind={step.base ? itemKind(step.base) : null}
          empty={false}
        />
      )
    case 'points':
      return <Icon name="tree" />
    case 'flask':
      return (
        <>
          <Icon name="lifeFlask" />
          <Icon name="manaFlask" />
        </>
      )
  }
}

/** What a step is about, in the same round place for all of them. The name goes beside it. */
export function StepPicture({ step }: { step: LevelingStep }): React.JSX.Element {
  return (
    <span className={`lv-picture is-${step.kind}`} aria-hidden="true">
      <Drawing step={step} />
    </span>
  )
}
