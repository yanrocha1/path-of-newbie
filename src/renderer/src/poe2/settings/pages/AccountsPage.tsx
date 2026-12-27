import { useId, useState } from 'react'
import { UserRoundPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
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
import { RadioRow } from '../rows'

function AiPicker(): React.JSX.Element {
  const { t } = useText()
  const inUse = usePoe2Preferences((state) => (state.aiLater ? null : state.ai))
  const group = useId()
  return (
    <SettingsGroup title={t('aiInUse')} description={t('aiInUseText')}>
      <div role="radiogroup" aria-label={t('aiInUse')}>
        {AIS.map((ai) => (
          <RadioRow
            key={ai.id}
            group={group}
            label={<AiName ai={ai} explained />}
            text={t(AI_GUIDES[ai.id].needs)}
            picture={
              <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-background/60">
                <AiLogo ai={ai} size={18} />
              </span>
            }
            checked={ai.id === inUse}
            onPick={() => pickAi(ai.id)}
          />
        ))}
      </div>
    </SettingsGroup>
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
    <SettingsGroup
      title={t('accountsOf', { ai: ai.name })}
      action={
        // Its program keeps one account only.
        ai.account === 'antigravity' && accounts.length > 0 ? null : (
          <Button
            variant="outline-strong"
            size="sm"
            disabled={connecting}
            onClick={() => connectTo(null)}
          >
            <UserRoundPlus />
            {t('accountAdd')}
          </Button>
        )
      }
    >
      {connecting ? (
        <div data-settings-row="" className="py-4">
          <div className="poe2 settings-inset">
            <div className="account">
              <AccountStep ai={ai} account={signIn} />
            </div>
          </div>
        </div>
      ) : SIGN_IN_PROBLEMS.has(signIn.notice) ? (
        <p data-settings-row="" role="alert" className="py-3 text-sm text-destructive">
          {t(signIn.notice, { ai: ai.name })}
        </p>
      ) : asked && signIn.notice === 'notInstalled' ? (
        <div data-settings-row="" className="py-4">
          <div className="poe2 settings-inset">
            <div className="account">
              <p role="alert">{t('notInstalled', { ai: ai.name })}</p>
              <ConnectorStep ai={ai} />
            </div>
          </div>
        </div>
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
        <p data-settings-row="" className="py-3 text-sm text-muted-foreground">
          {t('accountsNone', { ai: ai.name })}
        </p>
      ) : null}
    </SettingsGroup>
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
      <p className="-mt-3 text-settings-detail text-muted-foreground">{t('accountsNote')}</p>
    </>
  )
}
