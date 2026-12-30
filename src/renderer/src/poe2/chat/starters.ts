import type { TextKey } from '../i18n/use-text'
import type { IconName } from '../shell/Icon'

/** What the app knows of the person now. Null and false for what it does not. */
export type StarterFacts = {
  hasCharacter: boolean
  died: boolean
  /** The level just reached, until what it changed is done. */
  levelled: number | null
  /** The question about the item copied last. */
  copied: string | null
  /** To find another like it, of what nobody wears. */
  alike: string | null
  level: number | null
  /** What the build lacks first. */
  lack: { title: string; question: string } | null
  /** Chaos damage does nothing to them. */
  isChaosImmune: boolean
  /** As the game calls it. */
  skill: string | null
}

export type Starter = {
  icon: IconName
  /** One of ours, or words the app already shows elsewhere. */
  text: { key: TextKey; values?: Readonly<Record<string, string | number>> } | { said: string }
  /** What goes to the field when it is more than the text. */
  question?: string
}

const SHOWN = 3
const FIRST_LEVELS = 12
/** From here on the next levels say little; and what comes later is not to be given away. */
const LAST_LEVELS = 60

/** Three questions for an empty conversation: what just happened, then the build, then what anyone
 *  can ask. */
export function startersFor(facts: StarterFacts): readonly Starter[] {
  const { hasCharacter, died, levelled, copied, alike, level, lack, skill, isChaosImmune } = facts
  const isBeginning = level !== null && level <= FIRST_LEVELS
  const general: Starter[] = hasCharacter
    ? [
        { icon: 'build', text: { key: 'askImprove' } },
        ...(level !== null && level < LAST_LEVELS && !isBeginning
          ? [{ icon: 'chat', text: { key: 'askNextLevels' } } as const]
          : []),
        ...(isChaosImmune ? [] : [{ icon: 'chaos', text: { key: 'askChaos' } } as const]),
        { icon: 'tree', text: { key: 'askPoints' } }
      ]
    : [
        { icon: 'chat', text: { key: 'askBegin' } },
        { icon: 'build', text: { key: 'askWhatIsBuild' } },
        { icon: 'tree', text: { key: 'askTree' } }
      ]
  const all: Starter[] = [
    ...(died ? [{ icon: 'shield', text: { key: 'askDied' } } as const] : []),
    ...(levelled === null
      ? []
      : [{ icon: 'chat', text: { key: 'askLevelled', values: { level: levelled } } } as const]),
    ...(copied === null
      ? []
      : [{ icon: 'build', text: { key: 'askLastItem' }, question: copied } as const]),
    ...(alike === null
      ? []
      : [{ icon: 'chat', text: { key: 'askAlike' }, question: alike } as const]),
    ...(hasCharacter && isBeginning
      ? [{ icon: 'tree', text: { key: 'askFirstLevels' } } as const]
      : []),
    ...(hasCharacter && lack
      ? [{ icon: 'shield', text: { said: lack.title }, question: lack.question } as const]
      : []),
    ...(hasCharacter && skill !== null
      ? [{ icon: 'spirit', text: { key: 'askSkill', values: { skill } } } as const]
      : []),
    ...general
  ]
  return all.slice(0, SHOWN)
}
