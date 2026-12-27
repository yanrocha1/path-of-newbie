import geminiLogo from '../../assets/ia/gemini.svg'
import type { AiGuideFacts } from '../ai-guide'

/** Gemini, by Google's official Antigravity program. */
export const GEMINI_ENTRY = {
  id: 'gemini',
  agent: 'antigravity',
  name: 'Gemini',
  by: 'Antigravity',
  logo: geminiLogo,
  account: 'antigravity'
} as const

/** Whether there is a free plan is not said: no page read so far confirms it. */
export const GEMINI_GUIDE: AiGuideFacts = {
  needs: 'needsGemini',
  cost: 'costAccount',
  downloadFrom: 'downloadFromGemini',
  installPage: 'https://antigravity.google/docs/cli/install/',
  byHand: true,
  company: 'Google',
  plansPage: 'https://antigravity.google/docs/plans/',
  signIn: 'signInStepsGemini',
  noPlan: 'answerNoPlanGemini',
  notice: null
}
