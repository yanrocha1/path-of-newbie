import { Flag } from 'lucide-react'
import { useText } from '../i18n/use-text'
import { answerCampaign, useCampaign } from './campaign'
import { SettingRow } from '../system/Settings'

/** The answer of `CampaignQuestion`, which is asked only once. */
export function CampaignSetting(): React.JSX.Element {
  const { t } = useText()
  const done = useCampaign((state) => state.answer === 'done')
  return (
    <SettingRow
      symbol={Flag}
      name={t('campaign')}
      text={t('campaignSettingText')}
      id="settings-campaign"
      on={done}
      onChange={(over) => answerCampaign(over ? 'done' : 'not-yet')}
    />
  )
}
