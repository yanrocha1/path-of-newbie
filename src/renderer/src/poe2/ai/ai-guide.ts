import type { TextKey } from '../i18n/use-text'
import type { AiId } from './ai-registry'
import { GEMINI_GUIDE } from './gemini/gemini-entry'

export type AiGuideFacts = {
  /** What the person needs to have, only as the company's own page says it. */
  needs: TextKey
  cost: TextKey
  /** Where the connector comes from and its size. */
  downloadFrom: TextKey
  /** The official page of the connector: only a way out when the download fails. */
  installPage: string
  /** The app does not fetch this one: the page is the only way. */
  byHand?: true
  /** Whose page the sign-in opens. */
  company: string
  plansPage: string | null
  /** How to sign in, for whoever has only the account this AI asks for. */
  signIn: TextKey
  /** The account was taken and its plan does not cover this. */
  noPlan: TextKey
  /** What the company does with the conversations, when the person should know before choosing. */
  notice: TextKey | null
}

/** Official pages only: each link belongs to the company that owns the AI. */
export const AI_GUIDES: Record<AiId, AiGuideFacts> = {
  opencode: {
    needs: 'needsOpencode',
    cost: 'costFree',
    downloadFrom: 'downloadFromOpencode',
    installPage: 'https://opencode.ai/docs/',
    company: 'OpenCode',
    plansPage: null,
    signIn: 'signInSteps',
    noPlan: 'answerNoPlan',
    notice: 'aiNotice'
  },
  chatgpt: {
    needs: 'needsChatgpt',
    cost: 'costAccount',
    downloadFrom: 'downloadFromChatgpt',
    installPage: 'https://learn.chatgpt.com/docs/codex/cli',
    company: 'OpenAI',
    plansPage: 'https://chatgpt.com/pricing/',
    signIn: 'signInStepsChatgpt',
    noPlan: 'answerNoPlanChatgpt',
    notice: 'aiNoticeChatgpt'
  },
  claude: {
    needs: 'needsClaude',
    cost: 'costPlan',
    downloadFrom: 'downloadFromClaude',
    installPage: 'https://code.claude.com/docs/en/setup',
    company: 'Anthropic',
    plansPage: 'https://claude.com/pricing',
    signIn: 'signInSteps',
    noPlan: 'answerNoPlan',
    notice: null
  },
  gemini: GEMINI_GUIDE,
  key: {
    needs: 'needsKey',
    cost: 'costKey',
    downloadFrom: 'downloadFromOpencode',
    installPage: 'https://opencode.ai/docs/',
    company: 'OpenCode',
    plansPage: null,
    signIn: 'keyTestSays',
    noPlan: 'keyWrong',
    notice: 'keyAiNotice'
  }
}
