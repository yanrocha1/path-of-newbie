import { useState } from 'react'
import { Check, CircleAlert, LogIn, RefreshCw, TriangleAlert, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Progress } from '@/components/ui/progress'
import type { Poe2Account, Poe2LimitWindow } from '../../../../../shared/poe2/accounts'
import { changeAccount, switchNotice, useAccountsOf } from '../../accounts/accounts-store'
import { KeySpend } from '../../api-keys/KeySpend'
import { AiLogo } from '../../ai/AiLogo'
import type { AiEntry } from '../../ai/ai-registry'
import { useText, type TextKey } from '../../i18n/use-text'
import { usePoe2Preferences } from '../../preferences/preferences-store'
import { LIMIT_NAMES, returnsAt, shownLimits, usedOf } from '../../settings/accounts/limit-words'
import { useAccount } from '../use-account'
import { limitLevel, nearestLimit } from './nearest-limit'
import { readLimitsOf, useFreshLimits } from './use-fresh-limits'

function LimitRow(props: {
  label: string
  limit: Poe2LimitWindow | null
  /** The AI did not refuse to say: it could not be asked. */
  failed: boolean
}): React.JSX.Element {
  const { t } = useText()
  const language = usePoe2Preferences((state) => state.language)
  const used = usedOf(props.limit)
  const resetsAt = props.limit?.resetsAt ?? null
  return (
    <div className="limit-row" data-level={limitLevel(used)}>
      <span>{props.label}</span>
      <span>
        {used === null
          ? t(props.failed ? 'limitNotRead' : 'notInformed')
          : t('limitUsed', { n: used })}
        {used !== null && resetsAt !== null
          ? ` · ${t('limitRenews', { when: returnsAt(resetsAt, language) })}`
          : null}
      </span>
      {used === null ? null : (
        <Progress value={used} aria-label={props.label} className="col-span-2 h-1" />
      )}
    </div>
  )
}

function AccountRow(props: {
  account: Poe2Account
  /** Unset for an only account: there is nothing to choose. */
  onSelect?: () => void
  onSignIn: () => void
}): React.JSX.Element {
  const { t } = useText()
  const language = usePoe2Preferences((state) => state.language)
  const { account, onSelect } = props
  const { readAt, state } = account.limits
  const who = (
    <>
      <UserRound className="size-4" />
      <span>
        <b>{account.name || t('accountNameless')}</b>
        <small>
          {account.old
            ? t('accountOld')
            : account.needsSignIn
              ? t('accountSignInAgain')
              : (account.plan ?? t('planUnknown'))}
        </small>
      </span>
    </>
  )
  return (
    <div className="account-row">
      {onSelect ? (
        <button
          type="button"
          className="poe2-menu-row"
          aria-pressed={account.active}
          onClick={account.active ? undefined : onSelect}
        >
          {who}
          {account.active ? (
            <small className="in-use">
              <Check className="size-4" />
              {t('setInUse')}
            </small>
          ) : null}
        </button>
      ) : (
        <div className="poe2-menu-row is-only">{who}</div>
      )}
      {account.needsSignIn ? (
        <button type="button" className="poe2-menu-row is-action" onClick={props.onSignIn}>
          <LogIn className="size-4" />
          <span>{t('accountAgain')}</span>
        </button>
      ) : (
        <>
          {shownLimits(account.limits).map((name) => (
            <LimitRow
              key={name}
              label={t(LIMIT_NAMES[name])}
              limit={account.limits[name] ?? null}
              failed={state === 'failed'}
            />
          ))}
          {readAt === null ? null : (
            <small className="limit-read">
              {t('limitsReadAt', { when: returnsAt(readAt, language) })}
              {state === 'failed' ? ` · ${t('limitFailed')}` : null}
            </small>
          )}
        </>
      )}
    </div>
  )
}

const FRESH_MS = 60_000

/** The limits of every account, so the person compares them before choosing. A reading from the
 *  future only says that the clock was set back. */
function readLimits(accounts: readonly Poe2Account[], older = 0): void {
  for (const { id, needsSignIn, limits } of accounts) {
    if (!needsSignIn && Math.abs(Date.now() - (limits.readAt ?? 0)) >= older) {
      readLimitsOf(id)
    }
  }
}

/** What the button says in place of a number. */
function withoutNumber(active: Poe2Account | undefined, canChoose: boolean): TextKey {
  if (active ? active.needsSignIn : !canChoose) {
    return 'accountSignInAgain'
  }
  if (!active) {
    return 'accountChoose'
  }
  return active.limits.state === 'failed' ? 'limitNotReadShort' : 'limitNotInformed'
}

/** The account in use and how much of its plan is gone, one click from another account. */
export function AccountPicker(props: {
  ai: AiEntry
  /** The conversation on the screen, whose spend a key of one's own pays. */
  sessionId?: string | null
  /** Whether a conversation is open, which the change also reaches. */
  talking?: boolean
  /** Whether the AI is answering now: how much is left changes when it ends. */
  answering?: boolean
}): React.JSX.Element | null {
  const { t } = useText()
  const { ai, talking, answering = false } = props
  const accounts = useAccountsOf(ai)
  const signIn = useAccount(ai)
  const [open, setOpen] = useState(false)
  const [change, setChange] = useState<{ id: string; failed: boolean } | null>(null)
  const active = accounts.find((account) => account.active)
  useFreshLimits(active, answering)
  if (ai.account === 'free') {
    return (
      <span className="compose-limits" title={`${t('noAccount')}. ${t('limitNotInformed')}`}>
        <AiLogo ai={ai} named />
        {t('limitNotInformed')}
      </span>
    )
  }
  if (ai.account === 'key') {
    return <KeySpend sessionId={props.sessionId ?? null} answering={answering} />
  }
  if (accounts.length === 0) {
    // Signing in is what the conversation itself asks for then.
    return null
  }
  const several = accounts.length > 1
  // With none in use, an only account is a choice too.
  const canChoose = (account: Poe2Account): boolean =>
    (several || !active) && (account.active || !account.needsSignIn)
  const unknown = withoutNumber(active, accounts.some(canChoose))
  const nearest = active && !active.needsSignIn ? nearestLimit(active.limits) : null
  const level = limitLevel(nearest?.used ?? null)
  const Warning = level === 'alert' ? TriangleAlert : CircleAlert
  const hint = [
    ...(active?.name ? [active.name] : []),
    nearest
      ? `${t(LIMIT_NAMES[nearest.which])}: ${t('limitUsed', { n: nearest.used })}`
      : t(unknown),
    ...(level === 'usual' ? [] : [t(level === 'alert' ? 'limitAlmostOut' : 'limitGettingClose')])
  ].join(' \u00b7 ')
  const select = (id: string): void => {
    setChange(null)
    changeAccount(id).then(
      () => setChange({ id, failed: false }),
      (error: unknown) => {
        console.error('[poe2] the account did not change', error)
        setChange({ id, failed: true })
      }
    )
  }
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setChange(null)
        if (next) {
          readLimits(accounts, FRESH_MS)
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="compose-account"
          data-level={level}
          aria-label={`${ai.name}. ${hint}`}
          title={hint}
        >
          <AiLogo ai={ai} />
          {several && active ? <span className="account-in-use">{active.name}</span> : null}
          {nearest ? <b>{nearest.used}%</b> : <span>{t(unknown)}</span>}
          {nearest ? (
            <i
              className="limit-disc"
              style={{ '--used': `${nearest.used}%` } as React.CSSProperties}
            />
          ) : null}
          {level === 'usual' ? null : <Warning className="size-3.5" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="top"
        className="max-h-(--radix-popover-content-available-height) w-96 max-w-[calc(100vw-32px)] overflow-y-auto scrollbar-sleek p-1"
      >
        <header className="poe2-menu-title">
          <AiLogo ai={ai} />
          {several ? t('accountsOf', { ai: ai.name }) : t('planLimits')}
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t('refreshLimits')}
            title={t('refreshLimits')}
            onClick={() => readLimits(accounts)}
          >
            <RefreshCw className="size-3.5" />
          </Button>
        </header>
        {accounts.map((account) => (
          <AccountRow
            key={account.id}
            account={account}
            onSelect={canChoose(account) ? () => select(account.id) : undefined}
            onSignIn={() => {
              setOpen(false)
              signIn.connectTo(account.id)
            }}
          />
        ))}
        {change ? (
          <p className="poe2-menu-note is-news" role="status">
            {change.failed
              ? t('accountFailed')
              : t(talking ? switchNotice(ai.id) : 'accountSwitched', { name: active?.name ?? '' })}
          </p>
        ) : several ? (
          <p className="poe2-menu-note">{t('accountSwitchNote')}</p>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}
