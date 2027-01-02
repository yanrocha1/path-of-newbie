import type { LevelingBonus, LevelingGain, LevelingStep } from '../../../../shared/poe2/leveling'
import type { PanelStepLook } from '../../../../shared/poe2/windows/panel-report'
import type { CharacterClass } from '../art/class-art'
import { ClassSymbol } from '../art/ClassSymbol'
import { itemKind, piecePicture } from '../build/item-look'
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

/** Only what the drawing needs: it also goes to the window over the game. */
export function lookOf(step: LevelingStep): PanelStepLook {
  switch (step.kind) {
    case 'bonus':
      return { kind: step.kind, gains: gainsOf(step).slice(0, MOST_GAINS) }
    case 'gem':
    case 'support':
      return { kind: step.kind, gem: step.gem }
    case 'piece':
      return { kind: step.kind, slot: step.slot, unique: step.unique, base: step.base }
    default:
      return { kind: step.kind }
  }
}

/** What a step is about, without the place it stands in. */
export function StepDrawing(props: {
  look: PanelStepLook
  character: CharacterClass | null
}): React.JSX.Element | null {
  const { character } = props
  const { kind, gains = [], gem = '', slot, unique = null, base = null } = props.look
  switch (kind) {
    case 'bonus':
      return (
        <>
          {gains.map((gain) => (
            <Icon key={gain} name={GAIN_ICONS[gain]} />
          ))}
        </>
      )
    case 'ascendancy':
      return <ClassSymbol character={character} size={36} />
    case 'gem':
    case 'support':
      return <GemStone name={gem} image={imageNamed(gem)} support={kind === 'support'} />
    case 'piece':
      return slot ? (
        <PieceFigure
          slot={slot}
          image={unique || !base ? null : imageNamed(base)}
          picture={piecePicture({ isUnique: unique !== null, name: unique, base })}
          kind={base ? itemKind(base) : null}
          empty={false}
        />
      ) : null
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
