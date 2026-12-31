import {
  CAMPAIGN,
  campaignNameIn,
  LEVELING_ACTS,
  type LevelingActId,
  type LevelingPlan,
  type LevelingStep,
  type LevelingText
} from '../../../shared/poe2/leveling'
import { ToolRefused } from './tool-refused'

const LONGEST_WHY = 160
/** Control marks and invisible ones: none belongs in a sentence. */
const NOT_WORDS = /[\p{C}<>`]/gu

/** The one free text the AI writes: short, with nothing of the story and no number of its own. */
export function whyIn(raw: unknown, names: readonly string[]): LevelingText | null {
  if (raw === undefined || raw === null || raw === '') {
    return null
  }
  if (typeof raw !== 'string') {
    throw new ToolRefused('"why" must be one short sentence.')
  }
  const words = raw.replace(/\s+/g, ' ').replace(NOT_WORDS, '').trim()
  if (words.length > LONGEST_WHY) {
    throw new ToolRefused(`"why" has at most ${LONGEST_WHY} letters.`)
  }
  const spoiler = campaignNameIn(words, names)
  if (spoiler !== null) {
    throw new ToolRefused(
      `"why" names "${spoiler}", which is of the campaign: say only the act and the bonus.`
    )
  }
  if (/\d\s*%|\bdps\b/i.test(words)) {
    throw new ToolRefused(
      'Leave percentages and damage out of "why": the app shows what it measured.'
    )
  }
  return words === '' ? null : { pt: words, en: words }
}

export const rangeOf = (act: LevelingActId): { readonly from: number; readonly last: number } => {
  const { from, to } = CAMPAIGN.acts[act - 1]!
  return { from, last: to ?? 100 }
}

const at = (level: number | null): string => (level === null ? '' : ` at ${level}`)

function stepSaid(step: LevelingStep): string | null {
  const by = step.from === 'ai' ? ' (yours)' : ''
  switch (step.kind) {
    case 'piece':
      if (step.swaps) {
        return `weapon sets change places${at(step.level)}: ${step.unique ?? step.base ?? 'any'} goes to set 1, ${step.swaps.unique ?? step.swaps.base ?? 'any'} to set 2${by}`
      }
      return `${step.slot}${step.weaponSet ? ` of weapon set ${step.weaponSet}` : ''}${at(step.level)}: ${step.unique ?? step.base ?? step.held ?? 'any'}${
        step.lookFor.length > 0 ? `, look for ${step.lookFor.map(({ en }) => en).join(', ')}` : ''
      }${by}`
    case 'points':
      return `points${step.isSpread ? ` by level ${step.level}, a few at a time` : at(step.level)}: ${step.isMaybe ? 'only if one is left, ' : ''}take ${step.take}, give back ${step.back}${
        step.moves ? `, ${step.moves} stay and only change weapon set` : ''
      }${by}`
    case 'support':
      return `support ${step.gem} in ${step.skill}${at(step.level)}${
        step.instead ? ` instead of ${step.instead}` : ''
      }${step.damage === undefined ? '' : `, measured ${step.damage > 0 ? '+' : ''}${step.damage}% damage`}${by}`
    case 'bonus':
      return step.choice
        ? `choice ${step.id.slice('bonus/'.length)}: ${step.choice.options
            .map(({ id, gives }) => `${id} = ${gives.en}`)
            .join('; ')}. ${
            step.choice.taken
              ? `The player took ${step.choice.taken}.`
              : step.choice.advised
                ? `You advised ${step.choice.advised}.`
                : 'Nobody advised one yet.'
          }`
        : null
    default:
      return null
  }
}

/** The plan as the AI reads it: never with a name of the campaign, whatever the player chose to see. */
export function planSaid({ acts, now, level, over }: LevelingPlan): string {
  return [
    over.is
      ? 'The player finished the campaign.'
      : `The player is in act ${now}${level === null ? '' : `, level ${level}`}.`,
    ...acts.flatMap(({ id, skills, steps, unknown }) => {
      const { from, last } = rangeOf(id)
      return [
        `${id === LEVELING_ACTS.at(-1) ? 'First maps (act 7)' : `Act ${id}`}, levels ${from} to ${last}:`,
        ...skills.map(
          ({ gem, main, supports }) =>
            `- ${main ? 'main skill' : 'skill'} ${gem}${supports.length > 0 ? ` with ${supports.map((one) => one.gem).join(', ')}` : ''}`
        ),
        ...steps.flatMap((step) => {
          const said = stepSaid(step)
          return said === null ? [] : [`- ${said}`]
        }),
        ...(unknown.length > 0 ? [`- not known, nobody told: ${unknown.join(', ')}`] : [])
      ]
    })
  ].join('\n')
}
