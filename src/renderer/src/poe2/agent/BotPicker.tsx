import { useId } from 'react'
import type { AgentFaceId } from '../../../../shared/poe2/player'
import { useText } from '../i18n/use-text'
import { Bot } from '../system/Bot'
import { FACES } from './bot-look'
import './bot-picker.css'

/** The eight bots; each moves under the mouse and the keyboard. */
export function BotPicker(props: {
  value: AgentFaceId
  onPick: (face: AgentFaceId) => void
}): React.JSX.Element {
  const { t } = useText()
  const group = useId()
  return (
    <div role="radiogroup" aria-label={t('agentFace')} className="bot-picker">
      {FACES.map(({ id, look }) => (
        <label key={id}>
          <input
            type="radio"
            name={group}
            checked={id === props.value}
            onChange={() => props.onPick(id)}
          />
          <Bot look={look} />
        </label>
      ))}
    </div>
  )
}
