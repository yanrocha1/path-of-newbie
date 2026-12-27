import { useMemo } from 'react'
import {
  END_RESISTANCE_PENALTY,
  uncountedRewards
} from '../../../../shared/poe2/build/campaign-rewards'
import type { Poe2CheckUp } from '../../../../shared/poe2/engine'
import { FIRST_AT_THE_END } from '../../../../shared/poe2/live'
import { CAMPAIGN_ASK_LEVEL, useCampaign } from '../atlas/campaign'
import { useBuild } from '../build/current-build'
import { useOwnLevel } from '../build/shown-character'
import { useGoalItems } from '../build/goal-items'
import { useGameWords } from '../game-tip/use-game-words'
import { useText } from '../i18n/use-text'
import { mainSkill } from '../playing/main-skill'
import type { CheckNotice } from './check-notice'
import { checkNotices } from './check-up-notices'
import { useCheckUp } from './use-check-up'

/** The person's answer first, then their level. Where neither tells it, `maybe`: by the build, or by a
 *  level at which the campaign may be over. */
export function useCampaignNow(checkUp: Poe2CheckUp | null): 'still' | 'maybe' | 'over' {
  const answer = useCampaign((state) => state.answer)
  const level = useOwnLevel()
  if (answer !== null) {
    return answer === 'not-yet' ? 'still' : 'over'
  }
  if (level === null) {
    return checkUp?.facts.campaign ? 'maybe' : 'over'
  }
  return level < CAMPAIGN_ASK_LEVEL ? 'still' : level < FIRST_AT_THE_END ? 'maybe' : 'over'
}

/** What the build lacks at the stage on the screen, and never what the person lacks, as the Build tab says it; null while nobody knows. */
export function useCheckNotices(): readonly CheckNotice[] | null {
  const { t, n } = useText()
  const words = useGameWords()
  const checkUp = useCheckUp()
  const itemIn = useGoalItems()
  const campaign = useCampaignNow(checkUp)
  const build = useBuild((state) => state.build)
  const selection = useBuild((state) => state.selection)
  return useMemo(() => {
    // What a planner's file does not say is not lacking in the build.
    if (!checkUp || build?.source.kind === 'planner') {
      return null
    }
    const { resistancePenalty, charms } = checkUp.facts
    return checkNotices(
      checkUp,
      {
        t,
        n,
        slotName: (slot) => itemIn(slot).slotName,
        gemName: (gem) => words.name('gems', gem),
        isEmpty: (slot) => itemIn(slot).name === null
      },
      {
        inCampaign: campaign !== 'over',
        campaignUnsure: campaign === 'maybe',
        endPenalty: resistancePenalty === END_RESISTANCE_PENALTY,
        rewardsUncounted: !build || !selection || uncountedRewards(build, selection),
        idleCharms: charms.worn > charms.limit,
        mainSkill: build && selection && (mainSkill(build, selection.skillSetId)?.name ?? null)
      }
    )
  }, [checkUp, itemIn, campaign, build, selection, t, n, words])
}
