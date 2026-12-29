import { FACES } from '../agent/bot-look'
import { justMet } from '../agent/just-thought'
import { LivingFace } from '../agent/LivingFace'
import { useText } from '../i18n/use-text'
import { Bot } from '../system/Bot'
import { useChatActions } from './chat-actions'
import { useNextFace } from './next-face'

/** Who answers in the conversation about to begin. Only the looks: the AI is the same. */
export function FaceChoice(): React.JSX.Element {
  const { t } = useText()
  const { face } = useChatActions()
  return (
    <div className="face-choice">
      <LivingFace face={face} size={104} mood="rest" feels={justMet} />
      <div role="group" aria-label={t('agentFace')}>
        {FACES.map(({ id, look }) => (
          <button
            key={id}
            type="button"
            className="item square"
            aria-pressed={id === face}
            onClick={() => useNextFace.setState({ face: id })}
          >
            <Bot look={look} size={36} />
          </button>
        ))}
      </div>
    </div>
  )
}
