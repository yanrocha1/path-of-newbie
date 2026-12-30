import { useId } from 'react'
import { FACES } from '../agent/bot-look'
import { justMet } from '../agent/just-thought'
import { LivingFace } from '../agent/LivingFace'
import { useAgent } from '../agent/use-agent'
import { useText } from '../i18n/use-text'
import { updatePreferences } from '../preferences/preferences-store'
import { Bot } from '../system/Bot'

/** The looks of the one bot, the same choice as in the settings. */
export function FaceChoice(): React.JSX.Element {
  const { t } = useText()
  const { face } = useAgent()
  const reach = useId()
  return (
    <div className="face-choice">
      <LivingFace face={face} size={104} mood="rest" feels={justMet} />
      <div role="group" aria-label={t('agentFace')} aria-describedby={reach}>
        {FACES.map(({ id, look }) => (
          <button
            key={id}
            type="button"
            className="item square"
            aria-pressed={id === face}
            onClick={() => updatePreferences({ agentFace: id })}
          >
            <Bot look={look} size={36} />
          </button>
        ))}
      </div>
      <p id={reach}>{t('agentFaceText')}</p>
    </div>
  )
}
