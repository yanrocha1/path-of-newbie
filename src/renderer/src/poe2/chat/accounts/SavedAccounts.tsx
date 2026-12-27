import { useState } from 'react'
import {
  changeAccount,
  switchNotice,
  useAccountsOf,
  usedPercent
} from '../../accounts/accounts-store'
import type { AiEntry } from '../../ai/ai-registry'
import { useText, type TextKey } from '../../i18n/use-text'
import { nearestLimit } from './nearest-limit'

/** The other accounts already saved here. Nothing changes without the person's click. */
export function SavedAccounts(props: {
  ai: AiEntry
  /** Said above them, only while there is one to offer. */
  lead: TextKey
  /** Whether a conversation is open, which the change also reaches. */
  talking?: boolean
}): React.JSX.Element | null {
  const { t } = useText()
  const { ai } = props
  const accounts = useAccountsOf(ai)
  const [change, setChange] = useState<'none' | 'done' | 'failed'>('none')
  const active = accounts.find((account) => account.active)
  const others = accounts.filter(
    (account) =>
      !account.active &&
      !account.needsSignIn &&
      // Where the plan ran out, one that also did is no way on.
      (props.lead !== 'accountOtherSaved' || (usedPercent(account) ?? 0) < 100)
  )
  if (change === 'done') {
    return (
      <p role="status">
        {t(props.talking ? switchNotice(ai.id) : 'accountSwitched', { name: active?.name ?? '' })}
      </p>
    )
  }
  if (others.length === 0) {
    return null
  }
  const select = (id: string): void => {
    setChange('none')
    changeAccount(id).then(
      () => {
        setChange('done')
      },
      (error: unknown) => {
        console.error('[poe2] the account did not change', error)
        setChange('failed')
      }
    )
  }
  return (
    <div className="saved-accounts">
      <p>{t(props.lead)}</p>
      <div className="buttons">
        {others.map((account) => {
          const nearest = nearestLimit(account.limits)
          return (
            <button
              key={account.id}
              type="button"
              className="secondary"
              onClick={() => select(account.id)}
            >
              {t('accountUseThis', { name: account.name || t('accountNameless') })}
              {nearest ? ` · ${t('limitUsed', { n: nearest.used })}` : null}
            </button>
          )
        })}
      </div>
      {change === 'failed' ? <p role="alert">{t('accountFailed')}</p> : null}
    </div>
  )
}
