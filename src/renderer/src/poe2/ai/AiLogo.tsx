import { KeyRound } from 'lucide-react'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { GeminiMark } from './gemini/GeminiMark'
import type { AiEntry } from './ai-registry'

/** The AI's logo in one colour, the text's own. Decorative unless it stands without the name. */
export function AiLogo(props: {
  ai: AiEntry
  size?: number
  /** Says the name where no text does. */
  named?: boolean
}): React.JSX.Element {
  const { ai, size = 16, named } = props
  return (
    <span
      className="ai-logo"
      data-ai={ai.id}
      {...(named
        ? { role: 'img', 'aria-label': ai.name, title: ai.name }
        : { 'aria-hidden': true })}
    >
      {ai.id === 'gemini' ? (
        <GeminiMark size={size} />
      ) : ai.account === 'key' ? (
        <KeyRound size={size} />
      ) : (
        <AgentIcon agent={ai.agent} size={size} monochrome />
      )}
    </span>
  )
}
