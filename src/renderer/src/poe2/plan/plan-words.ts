import type { PlanStage, PlanStop } from '../../../../shared/poe2/plan'
import type { SwapFeel } from '../../../../shared/poe2/swap'
import type { TextKey } from '../i18n/use-text'

export const STAGE_TEXT: Readonly<Record<PlanStage, TextKey>> = {
  searching: 'planSearching',
  splitting: 'planSplitting',
  checking: 'planChecking'
}

/** Every end without a plan, in words for whoever is new to the game. */
export const STOP_TEXT: Readonly<Record<PlanStop, TextKey>> = {
  'no-build': 'swapNoBuild',
  'low-memory': 'swapLowMemory',
  'engine-disabled': 'swapNoEngine',
  timeout: 'swapTimeout',
  'engine-error': 'planFailed',
  'unsupported-piece': 'planFailed',
  'unsupported-skill': 'planFailed',
  'build-changed': 'planBuildChanged',
  cancelled: 'planCancelled',
  interrupted: 'planInterrupted',
  'nothing-better': 'planNothingBetter',
  'numbers-differ': 'planDiffers',
  'build-not-supported': 'swapBuildNotSupported'
}

export const FEEL_TEXT: Readonly<Record<SwapFeel, TextKey>> = {
  speed: 'planFeelSpeed',
  area: 'planFeelArea',
  duration: 'planFeelDuration',
  'skill-lost': 'planFeelSkillLost',
  'skill-new': 'planFeelSkillNew',
  'no-freeze-shock-ignite': 'planFeelNoAilments'
}
