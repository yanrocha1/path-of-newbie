import type { AiEntry } from '../ai/ai-registry'
import { AI_GUIDES } from '../ai/ai-guide'
import { availableAt, useActiveAccount } from '../accounts/accounts-store'
import { useProgramDownload } from '../ai/use-program-download'
import { useText, type TextKey } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { openOutside } from '../screens/open-outside'
import { returnsAt } from '../settings/accounts/limit-words'
import type { AccountNotice } from './account-notice'
import { AccountStrip } from './AccountStrip'
import { AiGuide } from './AiGuide'
import { SavedAccounts } from './accounts/SavedAccounts'
import { useLimitTold } from './limit-told'
import { useAccount } from './use-account'

const TITLES: Partial<Record<AccountNotice, TextKey>> = {
  outdated: 'outdatedTitle',
  tooNew: 'tooNewTitle',
  wontStart: 'wontStartTitle',
  offline: 'offlineTitle'
}

/** Still on the way to the first answer, so the step by step says it better than one line. */
const GUIDED: ReadonlySet<AccountNotice> = new Set([
  'connecting',
  'notInstalled',
  'signInCancelled',
  'signInTimedOut',
  'signInFailed',
  'signInCodeRefused',
  'signInUnidentified',
  'signInVerify',
  'signInCountry',
  'signInIneligible',
  'signInNotApart',
  'signedOut',
  'signInExpired'
])

/** The plan ran out: when it comes back, how old that number is, and the ways on, by click. */
function LimitReached(props: {
  ai: AiEntry
  welcome?: boolean
  onChooseAi?: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { ai } = props
  const language = usePoe2Preferences((state) => state.language)
  const account = useActiveAccount(ai)
  const back = availableAt(account)
  const readAt = account?.limits.readAt ?? null
  return (
    <div className="account">
      <div role="status">
        <h2>{t('limitTitle')}</h2>
        <p>{t('limitReached', { ai: ai.name })}</p>
        <p>
          {back === null
            ? t('limitNoReturn')
            : t('limitReturns', { when: returnsAt(back, language) })}
          {readAt === null
            ? null
            : ` · ${t('limitsReadAt', { when: returnsAt(readAt, language) })}`}
        </p>
      </div>
      <SavedAccounts ai={ai} lead="accountOtherSaved" talking={!props.welcome} />
      {props.onChooseAi ? (
        <button type="button" className="secondary" onClick={props.onChooseAi}>
          {t('changeAi')}
        </button>
      ) : null}
    </div>
  )
}

/** The AI's account in one plain sentence with its next step, or the whole step by step. */
export function AccountConnect(props: {
  ai: AiEntry
  /** The first run and the preferences show it even when nothing is wrong. */
  always?: boolean
  /** Before the first message: keeps a started step by step open until it ends. */
  welcome?: boolean
  onChooseAi: () => void
}): React.JSX.Element | null {
  const { t } = useText()
  const { ai, always = false } = props
  const account = useAccount(ai)
  const { notice } = account
  const limitTold = useLimitTold((state) => state.answers > 0)
  const { usesOwnCopy } = useProgramDownload(ai)
  const ready = account.installed === true && account.signedIn
  const guiding = always || (props.welcome === true && account.begun)
  // The person's own copy wins over the app's, so a new download would not replace an old one of theirs.
  // Neither a download nor a sign-in helps a program that is there and does not run.
  const isStuck = notice === 'tooNew' || notice === 'wontStart'
  const guided =
    notice === 'outdated' ? usesOwnCopy : !isStuck && (GUIDED.has(notice) || (guiding && !ready))
  // With a conversation on the screen, only what is missing to go on: the rest is already known.
  if (guided && !always && !props.welcome && notice !== 'notInstalled' && notice !== 'outdated') {
    return <AccountStrip ai={ai} account={account} />
  }
  if (guided) {
    return (
      <div className="account">
        {props.welcome && !ready ? <p>{t('chatIsOptional')}</p> : null}
        <AiGuide ai={ai} account={account} />
      </div>
    )
  }
  if (notice === 'none') {
    return always ? (
      <div className="account">
        <p role="status">{t(ai.account === 'free' ? 'aiReadyFree' : 'aiReady', { ai: ai.name })}</p>
        {ai.account === 'free' || ai.account === 'key' ? null : (
          <button type="button" className="secondary" onClick={account.connect}>
            {t('reconnect')}
          </button>
        )}
      </div>
    ) : null
  }
  if (notice === 'limitReached') {
    // The answer that found the limit used up already says all of this.
    return limitTold && !always ? null : (
      <LimitReached
        ai={ai}
        welcome={props.welcome}
        onChooseAi={always ? undefined : props.onChooseAi}
      />
    )
  }
  const title = TITLES[notice]
  return (
    <div className="account">
      <div role="status">
        {title ? <h2>{t(title, { ai: ai.name })}</h2> : null}
        <p>{t(notice, { ai: ai.name })}</p>
      </div>
      <div className="buttons">
        {notice === 'outdated' ? (
          <button
            type="button"
            className="secondary"
            onClick={() => openOutside(AI_GUIDES[ai.id].installPage)}
          >
            {t('openInstallPage')}
          </button>
        ) : null}
        <button type="button" className="secondary" onClick={account.checkAgain}>
          {t(notice === 'outdated' ? 'alreadyUpdated' : 'checkAgain')}
        </button>
        {isStuck && !always ? (
          <button type="button" className="secondary" onClick={props.onChooseAi}>
            {t('changeAi')}
          </button>
        ) : null}
      </div>
    </div>
  )
}
