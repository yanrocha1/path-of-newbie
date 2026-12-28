import { useId } from 'react'
import { AiName } from '../ai/AiName'
import { AI_GUIDES } from '../ai/ai-guide'
import { AIS, type AiEntry } from '../ai/ai-registry'
import { useText } from '../i18n/use-text'
import { pickAi } from '../preferences/preferences-store'
import { SettingGroup, SettingOption } from '../system/Settings'

export function AiStep({ ai }: { ai: AiEntry }): React.JSX.Element {
  const { t } = useText()
  const group = useId()
  const { notice } = AI_GUIDES[ai.id]
  return (
    <>
      <SettingGroup>
        <div role="radiogroup" aria-label={t('trailAi')}>
          {AIS.map((entry) => (
            <SettingOption
              key={entry.id}
              group={group}
              picture={<img src={entry.logo} alt="" />}
              name={
                <>
                  <AiName ai={entry} explained />
                  <small>{t(AI_GUIDES[entry.id].cost)}</small>
                </>
              }
              text={t(AI_GUIDES[entry.id].needs)}
              checked={entry.id === ai.id}
              onPick={() => pickAi(entry.id)}
            />
          ))}
        </div>
      </SettingGroup>
      {notice ? <p className="fine-print">{t(notice)}</p> : null}
    </>
  )
}
