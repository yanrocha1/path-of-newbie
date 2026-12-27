import { Flag } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { useText } from '../i18n/use-text'
import { OptionRow, RowIcon } from '../settings/rows'
import { answerCampaign, useCampaign } from './campaign'

/** The answer of `CampaignQuestion`, which is asked only once. */
export function CampaignSetting(): React.JSX.Element {
  const { t } = useText()
  const done = useCampaign((state) => state.answer === 'done')
  return (
    <OptionRow
      icon={<RowIcon icon={Flag} />}
      label={t('campaign')}
      htmlFor="settings-campaign"
      text={t('campaignSettingText')}
    >
      <Switch
        id="settings-campaign"
        checked={done}
        onCheckedChange={(over) => answerCampaign(over ? 'done' : 'not-yet')}
      />
    </OptionRow>
  )
}
