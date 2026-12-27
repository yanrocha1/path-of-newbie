import { useState } from 'react'
import type { GlanceChat } from '../../../../shared/poe2/windows/glance'
import {
  mayHaveArrived,
  QUESTION_LIMIT,
  type ShownQuestion
} from '../../../../shared/poe2/windows/question'
import type { AiProblem, QuestionOutcome } from '../../../../shared/poe2/windows/windows-state'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import { Icon } from '../shell/Icon'
import { isAiProblem, sayProblem } from './ai-problem'
import { act, Action, Notice, OpenApp, OpenOrigin, sayFrom } from './MiniNotice'

/** `other-chat` needs no line of its own: where the question was written is said instead, and once
 *  that conversation is back on the screen nothing is wrong any more. */
const PROBLEMS: Record<Exclude<QuestionOutcome, 'sent' | 'other-chat' | AiProblem>, TextKey> = {
  'no-chat': 'winNoChat',
  busy: 'winAskBusy',
  failed: 'winAskFailed',
  unsure: 'winAskUnsure'
}

/** Why it did not go, and where it was written when that is not what is on the screen. */
function whatToSay(texts: Poe2Texts, { state, cut, elsewhere }: ShownQuestion): string | null {
  if (state === 'sending' || state === 'unsure') {
    return elsewhere
      ? sayFrom(texts, state === 'sending' ? 'going' : 'unsure', elsewhere)
      : state === 'unsure'
        ? texts.t(PROBLEMS.unsure)
        : null
  }
  // That one cannot go on says nothing of the conversation on the screen.
  const elsewhereOver = state === 'ai-over' && elsewhere !== null
  const why = elsewhereOver
    ? null
    : isAiProblem(state)
      ? sayProblem(texts, cut ? 'winAnswerCut' : 'winNotAnswered', state)
      : state && state !== 'sent' && state !== 'other-chat'
        ? texts.t(PROBLEMS[state])
        : null
  const from = elsewhere && sayFrom(texts, 'written', elsewhere)
  return [why, from].filter(Boolean).join(' ') || null
}

/** The words here are the ones being typed; main keeps them, and says what became of the question
 *  even to a window opened after it left. */
export function MiniQuestion(props: {
  question: ShownQuestion
  chat: GlanceChat
  texts: Poe2Texts
}): React.JSX.Element {
  const { texts, question, chat } = props
  const { t } = texts
  const { id, state, elsewhere } = question
  const [typed, setTyped] = useState({ id, text: question.text })
  if (typed.id !== id) {
    // It arrived, or the person decided to ask again: another question from here on.
    setTyped({ id, text: question.text })
  }
  const { text } = typed
  const [tooSoon, setTooSoon] = useState(false)
  const answering = chat.status === 'answering'
  const locked = mayHaveArrived(state)
  // Sending it here again is useless; another conversation, or other words from scratch, may do.
  const over = state === 'ai-over' && !elsewhere
  // One written somewhere else leaves only by its own button, which says where it goes.
  const ask = (here: boolean): void => {
    if (!text.trim() || locked || over || (elsewhere && !here)) {
      return
    }
    // Also while a new conversation is being made: only the sending waits.
    if (answering || !chat.id) {
      setTooSoon(true)
      return
    }
    const asked = { id, text, chat: chat.id }
    void globalThis.poe2Glance.ask(here ? { ...asked, here } : asked)
  }
  const send = (): void => ask(false)
  const write = (next: string): void => {
    setTyped({ id, text: next })
    setTooSoon(false)
    act({ name: 'draft', id, text: next })
  }
  const words = tooSoon && answering ? t(PROBLEMS.busy) : whatToSay(texts, question)
  const mayTryAgain =
    !elsewhere && !answering && !over && (state === 'failed' || isAiProblem(state))
  // The account it was written with may be the one to come back.
  const needsSignIn = state === 'ai-sign-in' && (!elsewhere || elsewhere.is === 'account')
  const going = state === 'sending'
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        send()
      }}
    >
      {words ? (
        <Notice kind={going ? 'going' : 'problem'} role={going ? 'status' : 'alert'} words={words}>
          {needsSignIn || over ? <OpenApp texts={texts} /> : null}
          {mayTryAgain ? <Action label={t('winTryAgain')} onPress={send} /> : null}
          {elsewhere?.is === 'open' ? <OpenOrigin id={id} texts={texts} /> : null}
          {elsewhere && !locked ? (
            <Action label={t('winAskHere')} onPress={() => ask(true)} />
          ) : null}
          {state === 'unsure' ? (
            <>
              {elsewhere?.is === 'open' ? null : <OpenApp texts={texts} />}
              <Action label={t('winAskArrived')} onPress={() => act({ name: 'arrived', id })} />
              <Action label={t('winAskAgain')} onPress={() => act({ name: 'ask-again', id })} />
            </>
          ) : null}
        </Notice>
      ) : null}
      <div className="field">
        <textarea
          rows={1}
          value={text}
          maxLength={QUESTION_LIMIT}
          readOnly={locked}
          aria-label={t('winAsk')}
          placeholder={t('winAsk')}
          onChange={(event) => write(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              send()
            }
          }}
        />
        <button
          type="submit"
          aria-label={t(state === 'sending' ? 'winSending' : 'winSend')}
          disabled={locked || over || answering || elsewhere !== null || !text.trim()}
        >
          <Icon name="send" size={19} />
        </button>
      </div>
      <small className="escape">{t('winEscape')}</small>
    </form>
  )
}

/** Nothing can be asked in this conversation, so there is no field to type in vain. A question kept
 *  from another one is still told of. */
export function CannotAsk(props: {
  ended: boolean
  question: ShownQuestion
  texts: Poe2Texts
}): React.JSX.Element {
  const { ended, question, texts } = props
  const { id, text, elsewhere } = question
  const kept = elsewhere ? sayFrom(texts, 'kept', elsewhere) : text ? texts.t('winKept') : null
  return (
    <Notice
      kind="cannot-ask"
      role="status"
      words={[kept, texts.t(ended ? 'winEnded' : 'winNoChat')].filter(Boolean).join(' ')}
    >
      {elsewhere?.is === 'open' ? <OpenOrigin id={id} texts={texts} /> : null}
      <OpenApp texts={texts} />
    </Notice>
  )
}
