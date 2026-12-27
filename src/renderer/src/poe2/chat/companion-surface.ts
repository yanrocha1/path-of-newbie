import {
  createContext,
  useContext,
  type ComponentType,
  type ReactNode,
  type RefObject
} from 'react'
import type {
  NativeChatComposerHandle,
  NativeChatComposerProps
} from '@/components/native-chat/composer/native-chat-composer-types'
import type { AccessCardProps } from '../access/AccessCard'
import type { AtlasOfferProps } from '../proposal/AtlasOffer'
import type { SwapOfferProps } from '../swap/SwapOffer'
import type { AgentSessionFailureKind } from '../../../../shared/agent-session/failures/agent-session-failure'
import type { NativeChatStructuredComposerTransport } from '@/components/native-chat/composer/submit/native-chat-structured-composer-transport'

export type CompanionComposerProps = {
  ref: RefObject<NativeChatComposerHandle | null>
  agent: NativeChatComposerProps['agent']
  scopeKey: string
  transport: NativeChatStructuredComposerTransport
  notices: NativeChatComposerProps['notices']
  unavailableHint?: string
} & Partial<Pick<NativeChatComposerProps, 'isWorking' | 'isStopping' | 'onStop'>>

export type AnswerFailedProps = {
  kind: AgentSessionFailureKind | undefined
  /** The program's own words, in English. */
  words: string
  /** When a used-up plan renews, if the company said so. */
  resetsAt: number | undefined
  onChooseAi: () => void
}

export type ThinkingProps = {
  /** When this answer began; null before the AI took the message. */
  startedAt: number | null
}

export type AnswerLineProps = {
  children: ReactNode
  /** When an answer that ended well began; null for the others. */
  finishedFrom?: number | null
  /** When an answer that failed began; null for the others. */
  failedFrom?: number | null
}

/** Set where Orca's conversation shows inside this app. It then uses our field and leaves out
 *  everything technical: commands, forks, pane buttons, terminal, folders and permissions. */
export const CompanionSurface = createContext<{
  Composer: ComponentType<CompanionComposerProps>
  AnswerFailed: ComponentType<Omit<AnswerFailedProps, 'onChooseAi'>>
  Thinking: ComponentType<ThinkingProps>
  /** Around the time an answer took, so its line keeps the same start. */
  AnswerLine: ComponentType<AnswerLineProps>
  /** What the AI asks before it acts, in the place of the field. */
  AccessCard: ComponentType<AccessCardProps>
  /** The line that request leaves once it is answered. */
  AccessRecord: ComponentType<Pick<AccessCardProps, 'body'>>
  /** Under an answer that asks the person to pick a build. */
  BuildOffer: ComponentType
  /** Under an answer that suggests a swap. */
  SwapOffer: ComponentType<SwapOfferProps>
  /** Under an answer that suggests Atlas steps. */
  AtlasOffer: ComponentType<AtlasOfferProps>
} | null>(null)

export function useInsideCompanion(): boolean {
  return useContext(CompanionSurface) !== null
}
