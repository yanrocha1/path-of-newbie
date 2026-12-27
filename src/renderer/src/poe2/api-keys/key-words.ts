import type { KeyTestResult, SaveKeyResult } from '../../../../shared/poe2/api-keys/api-keys'
import type { KeyProviderId } from '../../../../shared/poe2/api-keys/providers'
import type { AiEntry } from '../ai/ai-registry'
import type { TextKey } from '../i18n/use-text'

export const TEST_WORDS: Record<Exclude<KeyTestResult, 'works'>, TextKey> = {
  wrongKey: 'keyWrong',
  noCredit: 'keyNoCredit',
  limit: 'keyLimit',
  offline: 'keyOffline',
  slow: 'keySlow',
  busy: 'keyBusy',
  noModel: 'keyNoModel',
  failed: 'keyFailed'
}

export const SAVE_WORDS: Record<Extract<SaveKeyResult, { ok: false }>['reason'], TextKey> = {
  cannotLock: 'keyCannotLock',
  notAKey: 'keyNotAKey',
  failed: 'keyNotKept'
}

export const DATA_WORDS: Record<KeyProviderId, TextKey> = {
  deepseek: 'keyDataDeepseek',
  openrouter: 'keyDataOpenrouter',
  google: 'keyDataGoogle'
}

/** Only what a paid key changes in the meaning of a failed answer. First match wins. */
const FAILURES: readonly (readonly [RegExp, TextKey])[] = [
  [/no model was chosen|model.{0,40}not (?:found|exist|available)/i, 'keyChooseModel'],
  [/not signed in: the api key/i, 'keyMissing'],
  [/\b402\b|insufficient.{0,12}(?:balance|credit|funds)|payment required/i, 'keyNoCredit'],
  [
    /\b401\b|unauthorized|api.?key.{0,12}(?:not valid|invalid)|invalid.{0,12}api.?key|authentication fail/i,
    'keyWrong'
  ],
  [/\b429\b|rate.?limit|too many requests|quota/i, 'keyLimit']
]

/** `failure` is what the app itself knows, when the words say nothing. */
export const keyFailure = (words: string, failure?: string): TextKey | null =>
  FAILURES.find(([pattern]) => pattern.test(words))?.[1] ??
  (failure === 'answerSignIn' ? 'keyWrong' : failure === 'answerLimit' ? 'keyLimit' : null)

/** The account's step of the first run, for who brings a key in place of an account. */
export const keyStepWords = (step: string, ai: AiEntry): readonly [TextKey, TextKey] | null =>
  step === 'account' && ai.account === 'key' ? ['keySetup', 'keySetupNote'] : null

/** Without the provider's own name in front, which the person already chose. */
export const modelName = (label: string): string =>
  label.replace(/^(?:DeepSeek|OpenRouter|Google(?: AI Studio)?) ?\/ ?/i, '')
