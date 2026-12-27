import { useShownCharacter } from '../build/shown-character'
import { useText } from '../i18n/use-text'
import { useLive } from '../live/live-store'
import { Icon } from '../shell/Icon'
import { useAtlasData } from './atlas-data'
import { answerCampaign, CAMPAIGN_ASK_LEVEL, useCampaign } from './campaign'

/** Asked once, and only when a yes shows something. The answer changes in `CampaignSetting`. */
export function CampaignQuestion(): React.JSX.Element | null {
  const { t } = useText()
  const character = useShownCharacter()
  const answer = useCampaign((state) => state.answer)
  // The build may be of a much later level than the person has now.
  const own = useLive(({ state }) => state?.character?.level ?? null)
  const level = own ?? character?.level ?? null
  const hasAtlas = useAtlasData((state) => state.atlas !== null)
  if (
    answer !== null ||
    !hasAtlas ||
    !character ||
    character.example ||
    // Without a level only the person knows.
    (level !== null && level < CAMPAIGN_ASK_LEVEL)
  ) {
    return null
  }
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={t('campaignAsk')}>
        <Icon name="accept" size={32} />
        <div>
          <h2>{t('campaignAsk')}</h2>
          {t('campaignHint')}
        </div>
        <div className="campaign-answers">
          <button type="button" className="primary" onClick={() => answerCampaign('done')}>
            {t('campaignDone')}
          </button>
          <button type="button" className="secondary" onClick={() => answerCampaign('not-yet')}>
            {t('campaignNotYet')}
          </button>
        </div>
      </section>
    </div>
  )
}
