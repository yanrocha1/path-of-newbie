import { useEffect, useState } from 'react'
import type { Poe2MyReport } from '../../../../shared/poe2/report'
import { useText, type Localized } from '../i18n/use-text'
import { Block } from '../system/Block'
import { Button } from '../system/Button'
import { Moment, Rows } from '../system/Rows'
import { useMyReports } from './my-reports-store'
import { REPORT_STATES, REPORT_TEXT, REPORT_WAITS } from './report-words'

function MyReport(props: {
  report: Poe2MyReport
  isNew: boolean
  onNotice: (notice: Localized | null) => void
}): React.JSX.Element {
  const { l, day } = useText()
  const { report, isNew, onNotice } = props
  const { number, at, start, state, wait, fixed, answer } = report
  const [isLeaving, setLeaving] = useState(false)
  const said = [
    `${l(REPORT_STATES[state])}${state === 'fixed' ? ` ${fixed}` : ''}`,
    ...(wait ? [l(REPORT_WAITS[wait])] : [])
  ].join(': ')
  const giveUp = (): void => {
    setLeaving(true)
    void window.api.poe2Report
      .cancel(number)
      .catch(() => false)
      .then((isOut) => {
        onNotice(isOut ? null : REPORT_TEXT.tooLate)
        setLeaving(false)
      })
  }
  return (
    <li className="po-row">
      <div>
        <span className="po-row-words">
          <b>{start || l(REPORT_TEXT.onlyPhoto)}</b>
          <span data-state={state}>
            {day(new Date(at).toISOString())} · {said}
          </span>
          {answer ? <q>{answer}</q> : null}
        </span>
        {isNew ? <em>{l(REPORT_TEXT.isNew)}</em> : null}
        {state === 'queued' ? (
          <Button kind="word" waiting={isLeaving} onClick={giveUp}>
            {l(REPORT_TEXT.giveUp)}
          </Button>
        ) : null}
      </div>
    </li>
  )
}

/** What was sent from this PC and what became of it. Opening it asks for news. */
export function MyReports(props: {
  onBack: () => void
  onNotice: (notice: Localized | null) => void
}): React.JSX.Element {
  const { l } = useText()
  const { onBack, onNotice } = props
  const reports = useMyReports((all) => all.reports)
  // Read once, it is no longer new for the app; here it stays marked until the person leaves.
  const [news, setNews] = useState<ReadonlySet<string>>(
    () => new Set(reports.filter(({ isNew }) => isNew).map(({ number }) => number))
  )
  useEffect(() => {
    void window.api.poe2Report.look().then(
      (looked) =>
        setNews(
          (before) =>
            new Set([...before, ...looked.filter(({ isNew }) => isNew).map(({ number }) => number)])
        ),
      (error: unknown) => console.error('[poe2] no news of the reports', error)
    )
  }, [])
  const back = (
    <Button kind="plain" onClick={onBack}>
      {l(REPORT_TEXT.back)}
    </Button>
  )
  if (reports.length === 0) {
    return (
      <Moment
        kind="empty"
        title={l(REPORT_TEXT.mineEmpty)}
        text={l(REPORT_TEXT.mineEmptyText)}
        action={back}
      />
    )
  }
  return (
    <>
      <Block title={l(REPORT_TEXT.mine)} className="my-reports">
        <Rows label={l(REPORT_TEXT.mineText)}>
          {reports.map((report) => (
            <MyReport
              key={report.number}
              report={report}
              isNew={news.has(report.number)}
              onNotice={onNotice}
            />
          ))}
        </Rows>
      </Block>
      <footer>{back}</footer>
    </>
  )
}
