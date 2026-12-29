import type { AiEntry } from '../ai/ai-registry'
import { ConnectorStep } from '../chat/ConnectorStep'
import { useAccount } from '../chat/use-account'
import { useText } from '../i18n/use-text'
import { KeyPanel } from './KeyPanel'
import { SettingGroup, SettingNote } from '../system/Settings'

/** The person's own keys, in the settings. Their models come from OpenCode, so it comes first. */
export function KeySettings({ ai }: { ai: AiEntry }): React.JSX.Element {
  const { t } = useText()
  const { installed, notice } = useAccount(ai)
  return (
    <SettingGroup title={t('keyAi')} about={t('keyAiNotice')}>
      <SettingNote>
        <div className="account">
          {installed === false || notice === 'outdated' ? (
            <ConnectorStep ai={ai} />
          ) : (
            <KeyPanel ai={ai} />
          )}
        </div>
      </SettingNote>
    </SettingGroup>
  )
}
