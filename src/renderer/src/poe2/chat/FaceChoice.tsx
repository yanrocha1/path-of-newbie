import { AgentFace, FACES } from '../agent/AgentFace'
import { justMet } from '../agent/just-thought'
import { LivingFace } from '../agent/LivingFace'
import { useText } from '../i18n/use-text'
import { useChatActions } from './chat-actions'
import { useNextFace } from './next-face'

/** Who answers in the conversation about to begin. Only the looks: the AI is the same. */
export function FaceChoice(): React.JSX.Element {
  const { t } = useText()
  const { face } = useChatActions()
  return (
    <div className="face-choice">
      <LivingFace face={face} size={72} mood="rest" feels={justMet} />
      <div role="group" aria-label={t('agentFace')}>
        {FACES.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            className="item square"
            aria-pressed={id === face}
            aria-label={t(name)}
            title={t(name)}
            onClick={() => useNextFace.setState({ face: id })}
          >
            <AgentFace face={id} size={26} />
          </button>
        ))}
      </div>
    </div>
  )
}
