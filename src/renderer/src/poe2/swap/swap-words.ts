import type { SwapCard, SwapRefusal } from '../../../../shared/poe2/swap'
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

export const sayRefusal = (
  { t }: Pick<Poe2Texts, 't'>,
  { reason, name }: { reason: SwapRefusal; name?: string }
): string =>
  name ? t(REFUSAL_TEXT[reason], { name }) : t(WITHOUT_NAME[reason] ?? REFUSAL_TEXT[reason])

export function damageLabel({ damage }: SwapCard): TextKey {
  if (damage.from !== 'minion') {
    return 'damagePerSecond'
  }
  return damage.of !== 'main-skill' ? 'minionsDamagePerSecond' : 'oneMinionDamagePerSecond'
}
