import { useLayoutEffect, useState } from 'react'
import { toldLimit } from '../agent/just-thought'
import { availableAt, switchNotice, useAccountsOf, usedPercent } from '../accounts/accounts-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { AI_GUIDES } from '../ai/ai-guide'
import { aiById } from '../ai/ai-registry'
import { keyFailure } from '../api-keys/key-words'
import { KEY_PROVIDER_FACTS } from '../../../../shared/poe2/api-keys/providers'
import { useApiKeysRead } from '../api-keys/api-keys-store'
import { useText } from '../i18n/use-text'
import { ReportProblemButton } from '../report/ReportProblemButton'
import { returnsAt } from '../settings/accounts/limit-words'
import { SavedAccounts } from './accounts/SavedAccounts'
import { AiChoice } from './compose/AiChoice'
import { answerFailure, needsAiPage, needsNewChat, type AnswerFailure } from './answer-failure'
import { useChatActions } from './chat-actions'
import type { AnswerFailedProps } from './companion-surface'
import { useTellsLimit } from './limit-told'
import { useAccount } from './use-account'

const REFUSALS: readonly AnswerFailure[] = ['answerLimit', 'answerSignIn', 'answerNoPlan']

/** In place of the AI program's own error: what happened, what to do, and the original for support. */
export function AnswerFailed(props: AnswerFailedProps): React.JSX.Element {
  const { t } = useText()
  const language = usePoe2Preferences((state) => state.language)
  const ai = aiById(usePoe2Preferences((state) => state.ai))
  const failure = answerFailure(props.kind, props.words)
  useLayoutEffect(() => {
    if (failure === 'answerLimit') {
      toldLimit()
    }
  }, [failure])
  const signIn = useAccount(ai)
  const free = ai.account === 'free'
  // Without an account there is nothing to sign in to nor to pay: the free service itself said no.
  const freeRefused = free && REFUSALS.includes(failure)
  const hasKey = ai.account === 'key'
  const keyWords = hasKey ? keyFailure(props.words, failure) : null
  const keyOf = useApiKeysRead()?.active ?? null
  const again = failure === 'answerSignIn' && !free && !hasKey
  const { followUp, reading } = useChatActions()
  const accounts = useAccountsOf(ai)
  const active = accounts.find((account) => account.active)
  const [ranOut, setRanOut] = useState(active?.id)
  if (ranOut === undefined && active) {
    setRanOut(active.id)
  }
  // However they changed it, here or in a menu, this no longer speaks of the account in use.
  const movedOn = active !== undefined && ranOut !== undefined && active.id !== ranOut
  const [shownAt] = useState(() => Date.now())
  const planEnded = failure === 'answerLimit' && !free && !hasKey
  // Then nobody has to wait, nor change the AI.
  const goesOn = planEnded && movedOn && (usedPercent(active) ?? 0) < 100
  const back =
    failure === 'answerLimit'
      ? (props.resetsAt ?? availableAt(accounts.find(({ id }) => id === ranOut) ?? null))
      : null
  const waiting = planEnded && !movedOn && (back === null || back > shownAt)
  useTellsLimit(waiting)
  return (
    <div className="answer-failed" role="alert">
      <p>
        {t(
          keyWords
            ? keyWords
            : goesOn
              ? 'answerLimitOther'
              : freeRefused
                ? 'answerLimitFree'
                : failure === 'answerNoPlan'
                  ? AI_GUIDES[ai.id].noPlan
                  : failure,
          { ai: ai.name, company: keyOf ? KEY_PROVIDER_FACTS[keyOf].name : ai.name }
        )}
      </p>
      {back === null || goesOn ? null : (
        <p>{t('answerRenews', { when: returnsAt(back, language) })}</p>
      )}
      {goesOn ? (
        <p role="status">{t(switchNotice(ai.id), { name: active.name || t('accountNameless') })}</p>
      ) : null}
      {waiting ? <SavedAccounts ai={ai} lead="accountOtherSaved" talking /> : null}
      {freeRefused ? (
        <>
          <p>{t('chatIsOptional')}</p>
          <AiChoice ai={ai} others />
        </>
      ) : again ? (
        <button type="button" disabled={signIn.notice === 'connecting'} onClick={signIn.connect}>
          {t('accountAgain')}
        </button>
      ) : needsNewChat(failure) ? (
        reading ? null : (
          <button type="button" onClick={followUp}>
            {t('goOnWithSummary')}
          </button>
        )
      ) : (needsAiPage(failure) || keyWords) && !goesOn ? (
        <button type="button" onClick={props.onChooseAi}>
          {t(hasKey ? 'keyOpenPage' : failure === 'answerSignIn' ? 'openAiPage' : 'changeAi')}
        </button>
      ) : null}
      <ReportProblemButton className="" problem={props.words} />
      <details>
        <summary>{t('answerOriginal')}</summary>
        <p>{props.words}</p>
      </details>
    </div>
  )
}
