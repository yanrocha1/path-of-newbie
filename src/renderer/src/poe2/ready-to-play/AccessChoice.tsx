import { ShieldCheck } from 'lucide-react'
import { AGENT_CHAT_PERMISSION_MODES } from '../../../../shared/agent-launch/permissions/agent-chat-permission-values'
import type { AiAccessMode } from '../../../../shared/poe2/ai-access'
import { ACCESS_WORDS } from '../access/access-modes'
import { useAiAccessRead } from '../access/ai-access-store'
import { useAccessChoice } from '../access/use-access-choice'
import { aiById } from '../ai/ai-registry'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Pick } from '../system/Pick'
import { SettingGroup, SettingRow } from '../system/Settings'

/** How new conversations begin. Apart from the rest: nothing here comes chosen for the person but what
 *  they already have. */
export function AccessChoice(props: {
  /** Picked and not kept yet; null shows what is kept. */
  picked?: AiAccessMode | null
  onPick: (mode: AiAccessMode) => void | Promise<unknown>
}): React.JSX.Element | null {
  const { t } = useText()
  const access = useAiAccessRead()
  const { ai, aiLater } = usePoe2Preferences()
  const choose = useAccessChoice(props.onPick)
  if (!access || aiLater) {
    return null
  }
  if (aiById(ai).account === 'free') {
    return <p className="fine-print">{t('freeOnlyTalks')}</p>
  }
  const mode = props.picked ?? access.newChatMode
  return (
    <SettingGroup>
      <SettingRow symbol={ShieldCheck} name={t('accessTitle')} text={t(ACCESS_WORDS[mode].text)}>
        <Pick
          label={t('accessTitle')}
          value={mode}
          options={AGENT_CHAT_PERMISSION_MODES.map((each) => ({
            value: each,
            name: t(ACCESS_WORDS[each].name)
          }))}
          onChange={(each) => choose(each)}
        />
      </SettingRow>
    </SettingGroup>
  )
}
