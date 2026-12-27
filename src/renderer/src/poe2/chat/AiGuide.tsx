import type { AiEntry } from '../ai/ai-registry'
import { AI_GUIDES } from '../ai/ai-guide'
import type { AccountNotice } from './account-notice'
import { useText, type TextKey } from '../i18n/use-text'
import { Icon, type IconName } from '../shell/Icon'
import { AccountStep } from './AccountStep'
import { ConnectorStep } from './ConnectorStep'
import { useNoticedProgress, type Account } from './use-account'

/** A sign-in under way or gone wrong, even over an account the app still believes to be in. */
const SIGNING_IN: ReadonlySet<AccountNotice> = new Set([
  'connecting',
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

type Step = { name: TextKey; icon: IconName; done: boolean; body: React.JSX.Element | null }

/** Beside the chat, for who skipped it in the first run: what is still missing, one button at a time. */
export function AiGuide({ ai, account }: { ai: AiEntry; account: Account }): React.JSX.Element {
  const { t } = useText()
  const outdated = account.notice === 'outdated'
  const hasConnector = account.installed === true && !outdated
  const ready = hasConnector && account.signedIn && !SIGNING_IN.has(account.notice)
  useNoticedProgress(ai, !ready && !outdated)
  const steps: Step[] = [
    {
      name: 'guideConnector',
      icon: 'download',
      done: hasConnector,
      body:
        account.installed === null ? (
          <p>{t('lookingForConnector')}</p>
        ) : (
          <>
            {outdated || AI_GUIDES[ai.id].byHand ? null : <p>{t('noAppNeeded')}</p>}
            <ConnectorStep ai={ai} onReplaced={outdated ? account.checkAgain : undefined} />
          </>
        )
    },
    ...(ai.account === 'free'
      ? []
      : [
          {
            name: 'guideAccount' as const,
            icon: 'locked' as const,
            done: ready,
            body: <AccountStep ai={ai} account={account} />
          }
        ]),
    { name: 'guideChat', icon: 'chat', done: ready, body: null }
  ]
  const current = steps.findIndex((step) => !step.done)
  return (
    <ol className="guide" aria-label={t('aiGuideTitle', { ai: ai.name })}>
      {steps.map((step, index) => (
        <li key={step.name} aria-current={index === current ? 'step' : undefined}>
          <span className="guide-icon">
            <Icon name={step.done ? 'accept' : step.icon} size={24} />
          </span>
          <div>
            <h3>
              {t(step.name, { ai: ai.name })}
              {step.done ? <small>{t('stepDone')}</small> : null}
            </h3>
            {index === current ? step.body : null}
          </div>
        </li>
      ))}
    </ol>
  )
}
