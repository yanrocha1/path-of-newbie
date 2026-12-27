import { useText } from '../i18n/use-text'
import { aiLabel } from './ai-label'
import type { AiEntry } from './ai-registry'

/** The name, with the program or the companies it comes by in smaller letters underneath. */
export function AiName(props: {
  ai: AiEntry
  /** The text beside it already names the companies of a key. */
  explained?: boolean
}): React.JSX.Element {
  const { t } = useText()
  const { ai, explained = false } = props
  const name = aiLabel(ai, t)
  return 'by' in ai && !(explained && ai.account === 'key') ? (
    <span className="ai-name">
      {name}
      <i>{ai.by}</i>
    </span>
  ) : (
    <>{name}</>
  )
}
