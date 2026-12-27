import { useEffect, useId, useRef, useState } from 'react'
import type { AgentJournalApprovalItem } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import { accessAsked, type AccessKind } from '../../../../shared/poe2/access-asked'
import { useText, type TextKey } from '../i18n/use-text'
import { sayCommand } from './command-words'
import '../styles/poe2-access.css'

export type AccessCardProps = {
  body: AgentJournalApprovalItem
  /** The answer is on its way. */
  busy: boolean
  onChoose: (optionId: string) => void
  /** Stops the whole answer. */
  onStop: () => void
  shouldFocus: boolean
}

const TITLES: Record<AccessKind, TextKey> = {
  read: 'accessWantsRead',
  search: 'accessWantsSearch',
  edit: 'accessWantsEdit',
  run: 'accessWantsRun',
  web: 'accessWantsWeb',
  other: 'accessWantsOther'
}
const HINTS: Partial<Record<AccessKind, TextKey>> = {
  read: 'gameFilesSentTo',
  search: 'gameFilesSentTo'
}

/** What the AI asks before it acts, in the place of the field: it waits here and nowhere else. */
export function AccessCard(props: AccessCardProps): React.JSX.Element {
  const texts = useText()
  const { t } = texts
  const saidId = useId()
  const { body, busy, onChoose, onStop, shouldFocus } = props
  const { kind, target, change, from, isCut } = accessAsked(body)
  const [isOpen, setIsOpen] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // The card and not a button: an Enter meant for the message must not allow anything.
    if (shouldFocus) {
      card.current?.focus({ preventScroll: true })
    }
  }, [shouldFocus])
  const allow = body.options.find(({ intent }) => intent === 'allow_once')
  const deny = body.options.find(({ intent }) => intent === 'reject_once')
  const isCommand = kind === 'run' || kind === 'other'
  const said = kind === 'run' && !isCut ? sayCommand(target, texts) : null
  const hint = said?.isReading ? 'gameFilesSentTo' : HINTS[kind]
  return (
    <div
      ref={card}
      className="access-card"
      role="group"
      aria-label={t(TITLES[kind])}
      aria-describedby={isCommand ? saidId : undefined}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          onStop()
        }
      }}
    >
      <p className="access-wants" role="status">
        {t(TITLES[kind])}
      </p>
      <div className="access-said">
        {isCommand ? (
          <p id={saidId} className="access-does">
            {said?.does ?? t('commandUnknown')} <span>{t('commandDoubt')}</span>
          </p>
        ) : null}
        {target ? (
          <pre className={isCommand ? 'access-target is-command' : 'access-target'}>{target}</pre>
        ) : null}
        {from ? <p className="note">{t('accessFrom', { folder: from })}</p> : null}
        {isCut ? <p className="note">{t('accessCut')}</p> : null}
        {change ? (
          <>
            <button
              type="button"
              className="access-more"
              aria-expanded={isOpen}
              onClick={() => setIsOpen(!isOpen)}
            >
              {t(isOpen ? 'accessHideChange' : 'accessShowChange')}
            </button>
            {isOpen ? <pre className="access-target is-change">{change}</pre> : null}
          </>
        ) : null}
        {hint ? <p className="note">{t(hint)}</p> : null}
      </div>
      <div className="access-buttons">
        {deny ? (
          <button type="button" disabled={busy} onClick={() => onChoose(deny.id)}>
            {t('accessDeny')}
          </button>
        ) : (
          <button type="button" onClick={onStop}>
            {t('stop')}
          </button>
        )}
        {allow ? (
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => onChoose(allow.id)}
          >
            {t('accessAllow')}
          </button>
        ) : null}
      </div>
    </div>
  )
}

const DID: Record<AccessKind, TextKey> = {
  read: 'accessDidRead',
  search: 'accessDidSearch',
  edit: 'accessDidEdit',
  run: 'accessDidRun',
  web: 'accessDidWeb',
  other: 'accessDidOther'
}

/** The quiet line a card leaves behind. */
export function AccessRecord({ body }: { body: AgentJournalApprovalItem }): React.JSX.Element {
  const { t } = useText()
  const { kind, target } = accessAsked(body)
  const picked = body.options.find(({ id }) => id === body.resolution.selectedOptionId)
  const answer: TextKey = picked?.intent?.startsWith('allow')
    ? 'accessYouAllowed'
    : picked
      ? 'accessYouDenied'
      : 'accessClosed'
  return (
    <p className="access-record">
      {t(answer)} {t(DID[kind])} <code>{target}</code>
    </p>
  )
}
