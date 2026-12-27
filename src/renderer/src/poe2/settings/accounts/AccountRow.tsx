import { useState } from 'react'
import { LogIn, Pencil, RefreshCw, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NAME_LIMIT } from '../../../../../shared/poe2/player'
import { changeAccount, switchNotice } from '../../accounts/accounts-store'
import { AiLogo } from '../../ai/AiLogo'
import type { AiEntry } from '../../ai/ai-registry'
import { useText } from '../../i18n/use-text'
import { usePoe2Preferences } from '../../preferences/preferences-store'
import { ConfirmButton } from '../rows'
import type { Poe2Account, Poe2LimitWindow } from '../../../../../shared/poe2/accounts'
import { LIMIT_NAMES, limitColor, returnsAt, shownLimits, usedOf } from './limit-words'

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
    <div className="min-w-0 flex-1 basis-52">
      <div className="flex justify-between gap-2 text-settings-detail">
        <span>{props.label}</span>
        <span className={used === null ? 'text-muted-foreground' : 'font-medium tabular-nums'}>
          {words}
        </span>
      </div>
      <div
        className="my-1.5 h-1.5 overflow-hidden rounded-full bg-secondary"
        role="img"
        aria-label={`${props.label}: ${words}`}
      >
        {used === null ? null : (
          <div
            className="h-full rounded-full"
            style={{ width: `${used}%`, background: limitColor(used) }}
          />
        )}
      </div>
      <span className="text-xs text-muted-foreground">
        {resetsAt === null
          ? t('limitNoReturn')
          : t('limitReturns', { when: returnsAt(resetsAt, language) })}
      </span>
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
      className="flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        props.onDone(name.trim() || null)
      }}
    >
      <Input
        autoFocus
        className="h-8 w-48 select-text"
        aria-label={t('accountName')}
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
      <Button type="submit" size="sm">
        {t('setSave')}
      </Button>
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
    <div data-settings-row="" className="py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-muted/40">
          <AiLogo ai={ai} size={18} />
        </span>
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
          <div className="min-w-0 flex-1 basis-40">
            <span className="block truncate text-sm font-medium">
              {account.name || t('accountNameless')}
            </span>
            <span className="block text-settings-detail text-muted-foreground">
              {account.old
                ? t('accountOld')
                : account.plan
                  ? t('accountPlan', { plan: account.plan })
                  : t('accountNoPlan')}
            </span>
          </div>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {account.active ? <Badge>{t('setInUse')}</Badge> : null}
          {account.needsSignIn ? (
            <Button size="sm" onClick={props.onSignIn}>
              <LogIn />
              {t('accountAgain')}
            </Button>
          ) : account.active ? null : (
            <Button
              variant="outline-strong"
              size="sm"
              onClick={() => run(changeAccount(id).then(() => setSwitched(true)))}
            >
              {t('accountUse')}
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('accountRename')}
            title={t('accountRename')}
            onClick={() => setNaming(true)}
          >
            <Pencil />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('limitRefresh')}
            title={t('limitRefresh')}
            disabled={reading || account.needsSignIn}
            onClick={() => run(api.refreshLimits(id))}
          >
            <RefreshCw className={reading ? 'animate-spin' : undefined} />
          </Button>
          <RemoveAccount
            asking={removing}
            onAsk={setRemoving}
            onConfirm={() => run(api.remove(id))}
          />
        </div>
      </div>
      {removing ? (
        <p role="status" className="mt-2 pl-11 text-settings-detail text-muted-foreground">
          {t(account.old ? 'accountRemoveOld' : 'accountRemoveWhat', { ai: ai.name })}
        </p>
      ) : null}
      {account.needsSignIn ? null : (
        <div className="mt-3 flex flex-wrap gap-x-8 gap-y-3 pl-11">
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
        <p className="mt-1.5 pl-11 text-xs text-muted-foreground">
          {t('limitsReadAt', { when: returnsAt(readAt, language) })}
        </p>
      )}
      {switched && account.active && !account.needsSignIn ? (
        <p role="status" className="mt-2 pl-11 text-settings-detail text-muted-foreground">
          {t(switchNotice(ai.id), { name: account.name })}
        </p>
      ) : null}
      {failed || state === 'failed' ? (
        <p role="status" className="mt-2 pl-11 text-settings-detail text-(--poe2-loss)">
          {t(failed ? 'accountFailed' : 'limitFailed')}
        </p>
      ) : null}
    </div>
  )
}

function RemoveAccount(props: {
  asking: boolean
  onAsk: (asking: boolean) => void
  onConfirm: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { asking, onAsk, onConfirm } = props
  return asking ? (
    <ConfirmButton
      asking
      label={t('accountRemove')}
      confirm={t('accountRemoveYes')}
      onConfirm={onConfirm}
      onCancel={() => onAsk(false)}
    />
  ) : (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={t('accountRemove')}
      title={t('accountRemove')}
      onClick={() => onAsk(true)}
    >
      <Trash2 />
    </Button>
  )
}
