import { ENDGAME_ACT, LEVELING_ASK, type LevelingPlan } from '../../../../shared/poe2/leveling'
import { useAtlasData } from '../atlas/atlas-data'
import { answerCampaign, useCampaign } from '../atlas/campaign'
import { askInConversation } from '../chat/ask-in-conversation'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Button } from '../system/Button'
import { showAtlasPart } from './atlas-part'
import { showOwnLeveling } from './leveling-store'
import { isDone } from './road-plan'

/** Writes the request where the person writes; they are the one who sends it. */
export function useAsk(): () => void {
  const language = usePoe2Preferences((state) => state.language)
  return () => askInConversation(LEVELING_ASK[language])
}

/** The end can only be told when it is near, and when a yes shows something. */
function useEndAsked(plan: LevelingPlan): boolean {
  const hasAtlas = useAtlasData((state) => state.atlas !== null)
  const saidDone = useCampaign((state) => state.answer === 'done')
  const last = plan.acts.find(({ id }) => id === ENDGAME_ACT - 1)
  return (
    hasAtlas &&
    !saidDone &&
    (plan.now === ENDGAME_ACT || (plan.now === last?.id && last.steps.every(isDone)))
  )
}

/** What can be done with the plan itself, in either view of it. */
export function PlanActions({ plan }: { plan: LevelingPlan }): React.JSX.Element {
  const { t } = useText()
  const ask = useAsk()
  const isEnd = useEndAsked(plan)
  return (
    <>
      {isEnd ? (
        <Button
          onClick={() => {
            showAtlasPart('road')
            answerCampaign('done')
          }}
        >
          {t('levelOver')}
        </Button>
      ) : null}
      <Button kind="word" onClick={plan.hasAi ? () => void showOwnLeveling(plan.byAi) : ask}>
        {t(plan.byAi ? 'levelUseOwn' : plan.hasAi ? 'levelUseAi' : 'levelComplete')}
      </Button>
    </>
  )
}
