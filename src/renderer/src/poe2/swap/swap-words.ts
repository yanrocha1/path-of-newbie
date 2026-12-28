import type { SwapCard, SwapRefusal } from '../../../../shared/poe2/swap'
import type { GameWords } from '../../../../shared/poe2/game-language'
import type { Poe2Texts, TextKey } from '../i18n/use-text'

/** Every refusal in words for whoever is new to the game. */
export const REFUSAL_TEXT: Readonly<Record<SwapRefusal, TextKey>> = {
  'no-build': 'swapNoBuild',
  'low-memory': 'swapLowMemory',
  'engine-disabled': 'swapNoEngine',
  timeout: 'swapTimeout',
  'engine-error': 'swapEngineError',
  unreadable: 'swapUnreadable',
  many: 'swapMany',
  cut: 'swapCut',
  'unknown-skill': 'swapUnknownSkill',
  'which-skill': 'swapWhichSkill',
  'skill-off': 'swapSkillOff',
  'unknown-support': 'swapUnknownSupport',
  'support-not-there': 'swapSupportNotThere',
  'already-there': 'swapAlreadyThere',
  'no-free-socket': 'swapNoFreeSocket',
  'support-does-not-fit': 'swapSupportDoesNotFit',
  'unknown-point': 'swapUnknownPoint',
  'which-point': 'swapWhichPoint',
  'other-ascendancy': 'swapOtherAscendancy',
  'ascendancy-full': 'swapAscendancyFull',
  'free-point': 'swapFreePoint',
  'ascendancy-unsure': 'swapAscendancyUnsure',
  'needs-what-leaves': 'swapNeedsWhatLeaves',
  'point-taken': 'swapPointTaken',
  'point-not-taken': 'swapPointNotTaken',
  'unreachable-point': 'swapUnreachablePoint',
  'no-item-text': 'swapNoItemText',
  'many-items': 'swapManyItems',
  'unreadable-item': 'swapUnreadableItem',
  'lines-missed': 'swapLinesMissed',
  'wrong-place': 'swapWrongPlace',
  'build-not-supported': 'swapBuildNotSupported',
  'attribute-missing': 'swapAttributeMissing',
  stale: 'swapStale',
  'numbers-differ': 'swapNumbersDiffer',
  'not-saved': 'swapNotSaved',
  'changed-since': 'swapChangedSince',
  'too-old': 'swapTooOld',
  'not-kept': 'swapNotKept'
}

/** The same, for when the game has nothing by the name the AI gave. */
const WITHOUT_NAME: Partial<Record<SwapRefusal, TextKey>> = {
  'skill-off': 'swapThisSkillOff',
  'support-not-there': 'swapNoSuchSupportThere'
}

const OF_GEMS: ReadonlySet<SwapRefusal> = new Set([
  'which-skill',
  'skill-off',
  'support-not-there',
  'already-there',
  'no-free-socket'
])

/** The name in the person's game, as the cards say it. */
const nameInGame = (
  { reason, name = '', node = 0 }: Refusal,
  words: Pick<GameWords, 'name' | 'point'>
): string =>
  reason === 'lines-missed'
    ? name
    : OF_GEMS.has(reason)
      ? words.name('gems', name)
      : words.point(node, name)

type Refusal = { readonly reason: SwapRefusal; readonly name?: string; readonly node?: number }

export const sayRefusal = (
  { t }: Pick<Poe2Texts, 't'>,
  words: Pick<GameWords, 'name' | 'point'>,
  refusal: Refusal
): string =>
  refusal.name
    ? t(REFUSAL_TEXT[refusal.reason], { name: nameInGame(refusal, words) })
    : t(WITHOUT_NAME[refusal.reason] ?? REFUSAL_TEXT[refusal.reason])

export function damageLabel({ damage }: SwapCard): TextKey {
  if (damage.from !== 'minion') {
    return 'damagePerSecond'
  }
  return damage.of !== 'main-skill' ? 'minionsDamagePerSecond' : 'oneMinionDamagePerSecond'
}
