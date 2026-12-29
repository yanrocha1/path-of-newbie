import { useState } from 'react'
import { NAME_LIMIT } from '../../../../../shared/poe2/player'
import { changeAccount, switchNotice } from '../../accounts/accounts-store'
import { AiLogo } from '../../ai/AiLogo'
import type { AiEntry } from '../../ai/ai-registry'
import { useText } from '../../i18n/use-text'
import { SettingRow } from '../../system/Settings'
import { usePoe2Preferences } from '../../preferences/preferences-store'
import type { Poe2Account, Poe2LimitWindow } from '../../../../../shared/poe2/accounts'
import { LIMIT_NAMES, limitColor, returnsAt, shownLimits, usedOf } from './limit-words'
import { Button, IconButton } from '../../system/Button'
import { Field } from '../../system/Field'
import { InUse } from '../InUse'
import { ConfirmButton } from '../ConfirmButton'

function LimitBar(props: {
  label: string
  window: Poe2LimitWindow | null
  failed: boolean
}): React.JSX.Element {
  const { t } = useText()
  const language = usePoe2Preferences((state) => state.language)
  const used = usedOf(props.window)
  const words =
    used === null ? t(props.failed ? 'limitNotRead' : 'limitUnknown') : t('limitUsed', { n: used })
  const resetsAt = props.window?.resetsAt ?? null
  return (
    <div className="account-limit">
      <p>
        {props.label}
        <b data-unknown={used === null || undefined}>{words}</b>
      </p>
      <div role="img" aria-label={`${props.label}: ${words}`}>
        {used === null ? null : <i style={{ width: `${used}%`, background: limitColor(used) }} />}
      </div>
      <p>
        {resetsAt === null
          ? t('limitNoReturn')
          : t('limitReturns', { when: returnsAt(resetsAt, language) })}
      </p>
    </div>
  )
}

function NameField(props: {
  name: string
  onDone: (name: string | null | undefined) => void
}): React.JSX.Element {
  const { t } = useText()
  const [name, setName] = useState(props.name)
  return (
    <form
      className="settings-write"
      onSubmit={(event) => {
        event.preventDefault()
        props.onDone(name.trim() || null)
      }}
    >
      <Field
        autoFocus
        label={t('accountName')}
        labelHidden
        maxLength={NAME_LIMIT}
        value={name}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            // Leaves the name as it was, without closing the window.
            event.preventDefault()
            props.onDone(undefined)
          }
        }}
      />
      <Button type="submit">{t('setSave')}</Button>
    </form>
  )
}

/** One account: who it is, whether it is the one in use, and how much of it is left. */
export function AccountRow(props: {
  account: Poe2Account
  ai: AiEntry
  onSignIn: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { account, ai } = props
  const language = usePoe2Preferences((state) => state.language)
  const api = window.api.poe2Accounts
  const [naming, setNaming] = useState(false)
  const [failed, setFailed] = useState(false)
  const [switched, setSwitched] = useState(false)
  const [removing, setRemoving] = useState(false)
  const { readAt, state } = account.limits
  const reading = state === 'reading'
  const run = (work: Promise<void>): void => {
    setFailed(false)
    void work.catch((error: unknown) => {
      console.error('[poe2] the account was not changed', error)
      setFailed(true)
    })
  }
  const { id } = account
  return (
    <SettingRow
      picture={<AiLogo ai={ai} size={18} />}
      name={account.name || t('accountNameless')}
      text={
        account.old
          ? t('accountOld')
          : account.plan
            ? t('accountPlan', { plan: account.plan })
            : t('accountNoPlan')
      }
      below={
        <>
          {removing ? (
            <p role="status">
              {t(account.old ? 'accountRemoveOld' : 'accountRemoveWhat', { ai: ai.name })}
            </p>
          ) : null}
          {account.needsSignIn ? null : (
            <div className="account-limits">
              {shownLimits(account.limits).map((name) => (
                <LimitBar
                  key={name}
                  label={t(LIMIT_NAMES[name])}
                  window={account.limits[name] ?? null}
                  failed={state === 'failed'}
                />
              ))}
            </div>
          )}
          {account.needsSignIn || readAt === null ? null : (
            <p>{t('limitsReadAt', { when: returnsAt(readAt, language) })}</p>
          )}
          {switched && account.active && !account.needsSignIn ? (
            <p role="status">{t(switchNotice(ai.id), { name: account.name })}</p>
          ) : null}
          {failed || state === 'failed' ? (
            <p role="status" data-problem="">
              {t(failed ? 'accountFailed' : 'limitFailed')}
            </p>
          ) : null}
        </>
      }
    >
      {naming ? (
        <NameField
          name={account.name === account.email ? '' : account.name}
          onDone={(name) => {
            setNaming(false)
            if (name !== undefined) {
              run(api.rename(id, name))
            }
          }}
        />
      ) : (
        <>
          {account.active ? <InUse /> : null}
          {account.needsSignIn ? (
            <Button onClick={props.onSignIn}>{t('accountAgain')}</Button>
          ) : account.active ? null : (
            <Button onClick={() => run(changeAccount(id).then(() => setSwitched(true)))}>
              {t('accountUse')}
            </Button>
          )}
          {removing ? (
            <ConfirmButton
              asking
              label={t('accountRemove')}
              confirm={t('accountRemoveYes')}
              onConfirm={() => run(api.remove(id))}
              onCancel={() => setRemoving(false)}
            />
          ) : (
            <span className="settings-tools">
              <IconButton symbol="note" name={t('accountRename')} onClick={() => setNaming(true)} />
              <IconButton
                symbol="sync"
                name={t('limitRefresh')}
                waiting={reading}
                disabled={account.needsSignIn}
                onClick={() => run(api.refreshLimits(id))}
              />
              <IconButton
                symbol="trash"
                name={t('accountRemove')}
                onClick={() => setRemoving(true)}
              />
            </span>
          )}
        </>
      )}
    </SettingRow>
  )
}
