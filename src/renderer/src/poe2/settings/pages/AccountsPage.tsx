import { useId, useState } from 'react'
import { AI_GUIDES } from '../../ai/ai-guide'
import { AiName } from '../../ai/AiName'
import { AiLogo } from '../../ai/AiLogo'
import { AIS, type AiEntry } from '../../ai/ai-registry'
import { useAccountsOf, useAccountsState } from '../../accounts/accounts-store'
import type { AccountNotice } from '../../chat/account-notice'
import { AccountStep } from '../../chat/AccountStep'
import { ConnectorStep } from '../../chat/ConnectorStep'
import { useAccount } from '../../chat/use-account'
import { useText } from '../../i18n/use-text'
import { pickAi, usePoe2Preferences } from '../../preferences/preferences-store'
import { KeySettings } from '../../api-keys/KeySettings'
import { AccountRow } from '../accounts/AccountRow'
import { Button } from '../../system/Button'
import { SettingGroup, SettingNote, SettingOption } from '../../system/Settings'

function AiPicker(): React.JSX.Element {
  const { t } = useText()
  const inUse = usePoe2Preferences((state) => (state.aiLater ? null : state.ai))
  const group = useId()
  return (
    <SettingGroup title={t('aiInUse')} about={t('aiInUseText')}>
      <div role="radiogroup" aria-label={t('aiInUse')}>
        {AIS.map((ai) => (
          <SettingOption
            key={ai.id}
            group={group}
            name={<AiName ai={ai} explained />}
            text={t(AI_GUIDES[ai.id].needs)}
            picture={<AiLogo ai={ai} size={18} />}
            checked={ai.id === inUse}
            onPick={() => pickAi(ai.id)}
          />
        ))}
      </div>
    </SettingGroup>
  )
}

const SIGN_IN_PROBLEMS: ReadonlySet<AccountNotice> = new Set([
  'signInCancelled',
  'signInTimedOut',
  'signInCodeRefused',
  'signInUnidentified',
  'signInVerify',
  'signInCountry',
  'signInIneligible',
  'signInNotApart',
  'signInFailed'
])

function AccountsOf({ ai }: { ai: AiEntry }): React.JSX.Element {
  const { t } = useText()
  const read = useAccountsState(({ state }) => state !== null)
  const accounts = useAccountsOf(ai)
  const signIn = useAccount(ai)
  const connecting = signIn.notice === 'connecting'
  /** They asked to sign in here, so what is missing for it is said here. */
  const [asked, setAsked] = useState(false)
  const connectTo = (id: string | null): void => {
    setAsked(true)
    signIn.connectTo(id)
  }
  return (
    <SettingGroup
      title={t('accountsOf', { ai: ai.name })}
      action={
        // Its program keeps one account only.
        ai.account === 'antigravity' && accounts.length > 0 ? null : (
          <Button symbol="new" disabled={connecting} onClick={() => connectTo(null)}>
            {t('accountAdd')}
          </Button>
        )
      }
    >
      {connecting ? (
        <SettingNote>
          <div className="account">
            <AccountStep ai={ai} account={signIn} />
          </div>
        </SettingNote>
      ) : SIGN_IN_PROBLEMS.has(signIn.notice) ? (
        <SettingNote role="alert">{t(signIn.notice, { ai: ai.name })}</SettingNote>
      ) : asked && signIn.notice === 'notInstalled' ? (
        <SettingNote>
          <div className="account">
            <p role="alert">{t('notInstalled', { ai: ai.name })}</p>
            <ConnectorStep ai={ai} />
          </div>
        </SettingNote>
      ) : null}
      {accounts.map((account) => (
        <AccountRow
          key={account.id}
          account={account}
          ai={ai}
          onSignIn={() => connectTo(account.id)}
        />
      ))}
      {read && accounts.length === 0 ? (
        <SettingNote>{t('accountsNone', { ai: ai.name })}</SettingNote>
      ) : null}
    </SettingGroup>
  )
}

export function AccountsPage(): React.JSX.Element {
  const { t } = useText()
  return (
    <>
      <AiPicker />
      {AIS.map((entry) =>
        entry.account === 'free' ? null : entry.account === 'key' ? (
          <KeySettings key={entry.id} ai={entry} />
        ) : (
          <AccountsOf key={entry.id} ai={entry} />
        )
      )}
      <p className="settings-foot">{t('accountsNote')}</p>
    </>
  )
}
