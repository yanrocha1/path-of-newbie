import type { AiEntry } from '../ai/ai-registry'
import { KeyPanel } from '../api-keys/KeyPanel'
import { useAccountsOf } from '../accounts/accounts-store'
import { useText } from '../i18n/use-text'
import { SIGN_IN_PROBLEMS } from './account-notice'
import { Connecting } from './AccountStep'
import { SavedAccounts } from './accounts/SavedAccounts'
import { useNoticedProgress, type Account } from './use-account'

/** The sign-in above an open conversation: one line and its button, so the conversation can be read. */
export function AccountStrip(props: { ai: AiEntry; account: Account }): React.JSX.Element {
  const { t } = useText()
  const { ai, account } = props
  const accounts = useAccountsOf(ai)
  useNoticedProgress(ai, true)
  if (ai.account === 'key') {
    return (
      <div className="account-strip">
        <p role="status">{t('keyStrip')}</p>
        <KeyPanel ai={ai} />
      </div>
    )
  }
  if (account.notice === 'connecting' && ai.account !== 'free') {
    return (
      <div className="account-strip">
        <Connecting key={ai.id} ai={ai} provider={ai.account} account={account} compact />
      </div>
    )
  }
  const problem = SIGN_IN_PROBLEMS[account.notice]
  const old = accounts.some((entry) => entry.old)
  return (
    <div className="account-strip">
      <SavedAccounts ai={ai} lead="accountPickSaved" />
      <div className="strip-line">
        <p className={problem ? 'loss' : undefined} role={problem ? 'alert' : 'status'}>
          {t(problem ?? (old ? 'signInStripOwn' : 'signInStrip'), { ai: ai.name })}
        </p>
        <button type="button" className="primary" onClick={account.connect}>
          {t('openSignIn', { ai: ai.name })}
        </button>
      </div>
    </div>
  )
}
