import { useEffect, useState } from 'react'
import type { Poe2SignInProvider } from '../../../../shared/poe2/sign-in'
import { AI_GUIDES } from '../ai/ai-guide'
import type { AiEntry } from '../ai/ai-registry'
import { KeyPanel } from '../api-keys/KeyPanel'
import { useAccountsOf } from '../accounts/accounts-store'
import { useText } from '../i18n/use-text'
import { openOutside } from '../screens/open-outside'
import { Ember } from '../shell/Ember'
import { Icon } from '../shell/Icon'
import { SIGN_IN_PROBLEMS } from './account-notice'
import { SavedAccounts } from './accounts/SavedAccounts'
import { useOnline, type Account } from './use-account'
import { useSignIn } from './use-sign-in'

/** The code goes to the official program and is forgotten here. */
function CodeField({ provider }: { provider: Poe2SignInProvider }): React.JSX.Element {
  const { t } = useText()
  const [code, setCode] = useState('')
  const [refused, setRefused] = useState(false)
  const send = async (): Promise<void> => {
    const accepted = await window.api.poe2SignIn.sendCode(provider, code)
    setRefused(!accepted)
    if (accepted) {
      setCode('')
    }
  }
  return (
    <form
      className="code-field"
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
    >
      <label>
        {t('codePaste')}
        <input
          type="text"
          autoComplete="off"
          spellCheck={false}
          autoFocus
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
      </label>
      <button type="submit" className="primary" disabled={!code.trim()}>
        {t('codeSend')}
      </button>
      {refused ? (
        <p className="loss" role="alert">
          {t('codeOdd')}
        </p>
      ) : null}
    </form>
  )
}

/** The person's turn in the browser: what is happening and the ways out of it. */
export function Connecting(props: {
  ai: AiEntry
  provider: Poe2SignInProvider
  account: Account
  /** Above a conversation: the words without the picture. */
  compact?: boolean
}): React.JSX.Element {
  const { ai, provider, account, compact } = props
  const { t } = useText()
  const signIn = useSignIn(provider)
  const [copied, setCopied] = useState(false)
  const [opened, setOpened] = useState(false)
  if (signIn && !opened) {
    setOpened(true)
  }
  useEffect(() => {
    if (copied) {
      const timer = setTimeout(() => setCopied(false), 2_500)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [copied])
  const cancel = (
    <button type="button" className="quiet" onClick={account.cancel}>
      {t('cancel')}
    </button>
  )
  const waiting = (words: string): React.JSX.Element => (
    <div className="waiting" role="status">
      {compact ? null : <Ember moving size={56} />}
      <p>{words}</p>
    </div>
  )
  if (!signIn || signIn.code === 'sent') {
    return (
      <>
        {waiting(t(signIn ? 'codeChecking' : opened ? 'signInFinishing' : 'signInOpening'))}
        {cancel}
      </>
    )
  }
  return (
    <>
      {signIn.code === 'needed' ? (
        <>
          <p>{t(provider === 'antigravity' ? 'codeHowGemini' : 'codeHow')}</p>
          <CodeField provider={provider} />
        </>
      ) : (
        waiting(t('signInOpened', { company: AI_GUIDES[ai.id].company }))
      )}
      <div className="buttons">
        <button
          type="button"
          className="secondary"
          onClick={() => void window.api.poe2SignIn.openAgain(provider)}
        >
          <Icon name="openOutside" size={17} />
          {t('openAgain')}
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => void window.api.poe2SignIn.copyLink(provider).then(() => setCopied(true))}
        >
          <Icon name={copied ? 'accept' : 'copy'} size={17} />
          {t(copied ? 'linkCopied' : 'copyLink')}
        </button>
        {cancel}
      </div>
      {signIn.code === 'offered' ? (
        <button
          type="button"
          className="action"
          onClick={() => void window.api.poe2SignIn.useCode(provider)}
        >
          {t('codeInstead')}
        </button>
      ) : null}
    </>
  )
}

/** Signs in on the company's own page, in the person's browser. */
export function AccountStep(props: { ai: AiEntry; account: Account }): React.JSX.Element {
  const { t } = useText()
  const { ai, account } = props
  const online = useOnline()
  const accounts = useAccountsOf(ai)
  const { company, plansPage, signIn } = AI_GUIDES[ai.id]
  if (ai.account === 'key') {
    return <KeyPanel ai={ai} />
  }
  if (account.notice === 'connecting' && ai.account !== 'free') {
    // One screen per AI: what was opened or copied for one says nothing about the other.
    return <Connecting key={ai.id} ai={ai} provider={ai.account} account={account} />
  }
  const problem = online ? SIGN_IN_PROBLEMS[account.notice] : 'offline'
  return (
    <>
      {problem ? (
        <p className="loss" role="alert">
          {t(problem, { ai: ai.name })}
        </p>
      ) : null}
      <SavedAccounts ai={ai} lead="accountPickSaved" />
      {accounts.some((entry) => entry.old) ? (
        <p>{t('signInOwnNow', { ai: ai.name })}</p>
      ) : accounts.length === 0 ? (
        <p>{t('signInOwn', { ai: ai.name })}</p>
      ) : null}
      <p>{t(signIn, { company })}</p>
      <button type="button" className="primary" disabled={!online} onClick={account.connect}>
        {t('openSignIn', { ai: ai.name })}
      </button>
      {plansPage ? (
        <button type="button" className="action" onClick={() => openOutside(plansPage)}>
          <Icon name="openOutside" size={17} />
          {t('seePlans')}
        </button>
      ) : null}
    </>
  )
}
