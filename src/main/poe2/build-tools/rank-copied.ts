import { HERALD_OF_CHAYULA } from '../../../shared/poe2/engine/herald-estimate'
import { attackIn } from '../../../shared/poe2/engine/shown-numbers'
import { plainName } from '../../../shared/poe2/build-tools'
import type {
  CopiedListState,
  CopiedReason,
  CopiedResult,
  ListedCopy
} from '../../../shared/poe2/copied-item'
import type { askCopiedOrder } from '../copied-item/copied-list-door'
import { MOST_TIME_MS } from './answer-time'
import { HOW_TO_COPY } from './review-items'
import { NAMES_ARE_DATA } from './told-notes'
import { ToolRefused } from './tool-refused'

const MOST_TOLD = 20
/** Of the time of a call: what was not measured by then is said to be missing. */
const FOR_MEASURING = 0.7

export type CopiedParts = {
  /** The order of the items they copied in the game. */
  readonly copied?: typeof askCopiedOrder
  readonly mostTimeMs?: number
}

export async function rankCopied(
  { copied, mostTimeMs = MOST_TIME_MS }: CopiedParts,
  signal: AbortSignal
): Promise<string> {
  const time = AbortSignal.timeout(mostTimeMs * FOR_MEASURING)
  return rankCopiedText((await copied?.(AbortSignal.any([signal, time]))) ?? null)
}

const GROUP: Readonly<Record<ListedCopy['group'], string>> = {
  gives: 'better than what they wear, and worse in nothing',
  takes: 'gives something and takes something away: the player decides',
  later: 'they cannot use it yet',
  nothing: 'does not improve what they wear',
  'other-set': 'no position: it only helps the skill of the other weapon set',
  worn: 'no position: they already wear it',
  'not-for': 'no position: this build cannot use it',
  waiting: 'not measured yet',
  'cannot-tell': 'cannot be judged'
}

const isUnsure = ({ rank, result }: ListedCopy): boolean => rank !== null && result?.unsure === true

const WHY: Partial<Record<NonNullable<CopiedResult['why']>, string>> = {
  unidentified: 'it is not identified',
  'other-language': 'its text is in a language the app does not read',
  'not-equipment': 'it is not something to wear',
  flask: 'flasks and charms are not compared yet',
  'not-recognised': 'the app does not know this item',
  'no-open-socket': 'there is no open jewel socket in their tree',
  'worn-unknown': 'the app does not know the item they wear there',
  'not-counted': 'it does something the numbers leave out',
  'needs-main':
    'it goes beside another weapon than the one they wear: it may be good with that one',
  'lines-missed': 'some of its lines were not understood',
  'loses-skill': 'they would lose a skill that comes from what they wear',
  'changes-tree': 'it changes the passive tree',
  'other-set': 'it would go in the other weapon set, where no skill can be measured'
}

const WHOSE: Readonly<Record<NonNullable<CopiedListState['why']>, string>> = {
  'character-without-build': 'The app does not know the build of the character in play.',
  'which-build': 'The app does not know which of the builds is of the character in play.',
  'which-character': 'The app does not know which character is in play.'
}

const percent = (share: number | null): string =>
  share === null ? 'unknown' : `${share > 0 ? '+' : ''}${(share * 100).toFixed(1)}%`

function reasonText(reason: CopiedReason): string {
  switch (reason.is) {
    case 'number':
      return `${reason.minion ? 'minion ' : ''}${reason.what}${reason.skill === HERALD_OF_CHAYULA ? ` of the explosion of ${HERALD_OF_CHAYULA} (an estimate)` : ''} ${Math.round(reason.before * 100) / 100} -> ${Math.round(reason.after * 100) / 100} (${reason.better ? 'better' : 'worse'})`
    case 'lack':
      return `${reason.missing} ${reason.what} short`
    case 'mend':
      return reason.left === 0
        ? `solves the ${reason.missing} ${reason.what} that is missing`
        : `${reason.what} still ${reason.left} short, from ${reason.missing}`
    case 'level':
      return `asks for level ${reason.asks}${reason.has === null ? '' : `, they are ${reason.has}`}`
    case 'game':
      return 'the game says they cannot use it: level or attributes missing'
    case 'mod':
    case 'gives':
      return ''
  }
}

function whyUnknown({ result }: ListedCopy): string {
  if (!result) {
    return ''
  }
  if (result.answer === 'alone') {
    const slot = result.alone?.slot
    return `the app does not know what they wear there${slot ? ` (${slot})` : ''}`
  }
  return (result.why && WHY[result.why]) ?? 'it could not be measured now'
}

/** With a Herald the damage is judged by the attack and the explosion, which the reasons say apart. */
function ofSkill(result: ListedCopy['result']): string {
  const skill = result?.damageSkill
  const attack = attackIn(skill)
  return !skill
    ? ''
    : attack === skill
      ? ` (of the skill ${skill} alone)`
      : ` (of ${attack} and of the explosion of ${HERALD_OF_CHAYULA}, both counted: the reasons give each its own number; never give the two added)`
}

function itemText(item: ListedCopy): string {
  const { rank, group, head, place, result, damage, toughness } = item
  const name = plainName([head.name, head.base].filter(Boolean).join(', ')) || 'Item'
  const said = [
    group === 'cannot-tell'
      ? `cannot be judged: ${whyUnknown(item)}`
      : group === 'gives' && isUnsure(item)
        ? 'better than what they wear in what can be measured'
        : GROUP[group],
    isUnsure(item) && 'one of the two items does something the numbers leave out',
    place && `goes in ${place.slot}${place.out ? `, in place of ${plainName(place.out)}` : ''}`,
    place?.outToo &&
      `${place.emptyHand ? '' : 'it takes both hands: '}${plainName(place.outToo)} comes off too, and the numbers count that`,
    place?.emptyHand &&
      'the numbers leave the other hand empty: it may do better with something there',
    damage !== null && `damage ${percent(damage)}${ofSkill(result)}`,
    toughness !== null && `effective life ${percent(toughness)}`,
    result?.answer === 'with-runes' &&
      `only with these runes in it: ${result.withRunes.map(plainName).join(', ')}`,
    ...(group === 'cannot-tell' ? [] : [...(result?.needs ?? []), ...item.reasons]).map(reasonText)
  ]
  return `${rank === null ? '-' : `${rank}.`} "${name}": ${said.filter(Boolean).join('; ')}`
}

/** The very order of the person's screen, so that the two never disagree. */
export function rankCopiedText(state: CopiedListState | 'not-allowed' | null): string {
  if (state === null) {
    throw new ToolRefused('The app cannot order the copied items now. Try again in a moment.')
  }
  if (state === 'not-allowed') {
    throw new ToolRefused(
      'The player does not let the AI know what they play, so the app gives no order here. It is on their own screen: "Jogando" ("Playing") tab, in the card of the copied item. They can allow it in "Ajustes" ("Settings").'
    )
  }
  const { items, waiting, why } = state
  if (why) {
    throw new ToolRefused(`${WHOSE[why]} Ask the player to say it in the app.`)
  }
  if (items.length === 0) {
    return 'The player copied no item in the game since the app opened. They point at an item in the game and press Ctrl+C, one after the other.'
  }
  const shown = items.slice(0, MOST_TOLD)
  const isAlone = items.some(({ result }) => result?.answer === 'alone')
  return [
    'Best for the player as they are now first. Each number is of that item alone in place of what they wear: two of them do not add up. The same position means as good as each other.',
    ...shown.map(itemText),
    ...(items.length > shown.length
      ? [`And ${items.length - shown.length} more, after these.`]
      : []),
    ...(waiting > 0
      ? [
          `${waiting} of them ${waiting === 1 ? 'was' : 'were'} not measured yet, so this order may change: call this again to go on.`
        ]
      : []),
    ...(isAlone ? [HOW_TO_COPY] : []),
    NAMES_ARE_DATA
  ].join('\n')
}
