import { HighlightMark } from '../highlight/HighlightMark'
import { useHighlights } from '../highlight/highlight-store'
import { useText } from '../i18n/use-text'

/** Looks up a point's number in the conversation. */
export function useMapNumbers(map: 'tree' | 'atlas'): (id: string | undefined) => number | null {
  const targets = useHighlights((state) => state.targets)
  return (id) => {
    const index = id === undefined ? -1 : targets.indexOf(`${map}:${id}`)
    return index === -1 ? null : index + 1
  }
}

export type PlanPoint = { key: string; number: number | null; title: string; detail?: string }

export function PlanList({ points }: { points: readonly PlanPoint[] }): React.JSX.Element {
  return (
    <div className="plan">
      {points.map((point) => (
        <div key={point.key}>
          {point.number === null ? <i /> : <HighlightMark number={point.number} />}
          <div>
            {point.title}
            {point.detail ? <small>{point.detail}</small> : null}
          </div>
        </div>
      ))}
    </div>
  )
}

export function MapLegend(): React.JSX.Element {
  const { t } = useText()
  return (
    <div className="legend">
      <span className="on">{t('legendPlaced')}</span>
      <span className="next">{t('legendChat')}</span>
      <span className="planned">{t('legendGoal')}</span>
    </div>
  )
}
