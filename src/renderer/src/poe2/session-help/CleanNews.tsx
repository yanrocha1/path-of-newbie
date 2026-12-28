import type { FilterAsked, FilterCleaning, FilterStep } from '../../../../shared/poe2/session-help'
import { useText } from '../i18n/use-text'
import { Icon, type IconName } from '../shell/Icon'

import { kindList, stepName, whatGoes } from './clean-words'
import { askHelp } from './session-help-store'
import { useAfterAnswer } from './use-after-answer'

type Press = { readonly words: string; readonly press: () => void }

export function CleanCard(props: {
  icon: IconName
  title: string
  lines: readonly string[]
  main: Press
  other?: Press
  isQuestion?: boolean
  isBusy?: boolean
}): React.JSX.Element {
  const { icon, title, lines, main, other, isQuestion = false, isBusy = false } = props
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={title}>
        <Icon name={icon} size={32} />
        <div>
          <h2>{title}</h2>
          {lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
        <div className={other ? 'campaign-answers' : 'campaign-answers below'}>
          <button
            type="button"
            className={isQuestion ? 'primary' : 'secondary'}
            disabled={isBusy}
            onClick={main.press}
          >
            {main.words}
          </button>
          {other ? (
            <button type="button" className="quiet" onClick={other.press}>
              {other.words}
            </button>
          ) : null}
        </div>
      </section>
    </div>
  )
}

/** What would change, against how it is now. */
function useAskedLines(asked: FilterAsked, { step, keep }: FilterCleaning): readonly string[] {
  const text = useText()
  const { t } = text
  const more = asked.keep.filter((kind) => !keep.includes(kind))
  const less = keep.filter((kind) => !asked.keep.includes(kind))
  return [
    ...(step !== null && step !== asked.step
      ? [
          t('cleanAskedStep', { from: stepName(text, step), to: stepName(text, asked.step) }),
          whatGoes(text, asked.step)
        ]
      : []),
    ...(more.length > 0 ? [t('cleanAskedKeep', { kinds: kindList(text, more) })] : []),
    ...(less.length > 0 ? [t('cleanAskedMayHide', { kinds: kindList(text, less) })] : [])
  ]
}

function AskedByAi({ asked, now }: { asked: FilterAsked; now: FilterCleaning }): React.JSX.Element {
  const { t } = useText()
  const answer = (yes: boolean) => () => void askHelp((api) => api.clean({ asked: yes }))
  return (
    <CleanCard
      icon="filter"
      title={t('cleanAsked')}
      lines={useAskedLines(asked, now)}
      main={{ words: t('cleanAskedDo'), press: answer(true) }}
      other={{ words: t('filterLater'), press: answer(false) }}
      isQuestion
    />
  )
}

function TimeToClean({ step }: { step: FilterStep }): React.JSX.Element {
  const text = useText()
  const { t } = text
  return (
    <CleanCard
      icon="filter"
      title={t('cleanTitle')}
      lines={[whatGoes(text, step), t('cleanStays')]}
      main={{
        words: t('cleanDo'),
        press: () => void askHelp((api) => api.clean({ accept: step }))
      }}
      other={{
        words: t('filterLater'),
        press: () => void askHelp((api) => api.clean({ later: step }))
      }}
      isQuestion
    />
  )
}

/** For a while after the filter hides more, one press away. */
function WayBack(): React.JSX.Element {
  const { t } = useText()
  return (
    <CleanCard
      icon="filter"
      title={t('cleanFreshTitle')}
      lines={[t('cleanFreshText')]}
      main={{
        words: t('cleanFine'),
        press: () => void askHelp((api) => api.clean({ fine: true }))
      }}
      other={{
        words: t('cleanTooMuch'),
        press: () => void askHelp((api) => api.clean({ tooMuch: true }))
      }}
    />
  )
}

/** The questions of the cleaning, one at most. */
export function CleanNews({ now }: { now: FilterCleaning }): React.JSX.Element | null {
  const { asked, isFresh, suggested } = now
  const about = asked ? 'asked' : isFresh ? 'fresh' : suggested === null ? null : 'suggested'
  const isShown = useAfterAnswer(about)
  if (about === null || !isShown) {
    return null
  }
  if (asked) {
    return <AskedByAi asked={asked} now={now} />
  }
  return isFresh || suggested === null ? <WayBack /> : <TimeToClean step={suggested} />
}
