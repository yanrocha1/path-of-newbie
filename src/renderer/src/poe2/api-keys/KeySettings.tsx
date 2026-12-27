import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import type { AiEntry } from '../ai/ai-registry'
import { ConnectorStep } from '../chat/ConnectorStep'
import { useAccount } from '../chat/use-account'
import { useText } from '../i18n/use-text'
import { KeyPanel } from './KeyPanel'

/** The person's own keys, in the settings. Their models come from OpenCode, so it comes first. */
export function KeySettings({ ai }: { ai: AiEntry }): React.JSX.Element {
  const { t } = useText()
  const { installed, notice } = useAccount(ai)
  return (
    <SettingsGroup title={t('keyAi')} description={t('keyAiNotice')}>
      <div data-settings-row="" className="py-4">
        <div className="poe2 settings-inset">
          <div className="account">
            {installed === false || notice === 'outdated' ? (
              <ConnectorStep ai={ai} />
            ) : (
              <KeyPanel ai={ai} />
            )}
          </div>
        </div>
      </div>
    </SettingsGroup>
  )
}
