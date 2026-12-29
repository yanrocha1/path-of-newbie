import { useCallback } from 'react'
import { endedAs } from '../agent/just-thought'
import { LivingFace } from '../agent/LivingFace'
import { useAgent } from '../agent/use-agent'
import { AiLogo } from '../ai/AiLogo'
import { aiById } from '../ai/ai-registry'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useChatActions } from './chat-actions'
import type { AnswerLineProps } from './companion-surface'

/** Above each answer, from the first moment to the end: who answers, which AI, and how it goes. */
export function AnswerLine(props: AnswerLineProps & { isThinking?: boolean }): React.JSX.Element {
  const { children, isThinking = false, finishedFrom = null, failedFrom = null } = props
  // The open conversation is always one of the chosen AI's.
  const ai = aiById(usePoe2Preferences((state) => state.ai))
  const { name } = useAgent()
  const { face } = useChatActions()
  const feels = useCallback(
    () => endedAs({ well: finishedFrom, badly: failedFrom }),
    [finishedFrom, failedFrom]
  )
  return (
    <span className="poe2-answer-line">
      <LivingFace
        face={face}
        size={34}
        mood={isThinking ? 'think' : undefined}
        feels={feels}
        className="answer-face"
      />
      <b>{name}</b>
      <AiLogo ai={ai} size={14} named />
      <span>{children}</span>
    </span>
  )
}
