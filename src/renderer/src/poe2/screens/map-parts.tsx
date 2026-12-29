import { HighlightMark } from '../highlight/HighlightMark'
import { useHighlights } from '../highlight/highlight-store'
import { useText } from '../i18n/use-text'
import { ListRow, Rows } from '../system/Rows'

/** Looks up a point's number in the conversation. */
export function useMapNumbers(map: 'tree' | 'atlas'): (id: string | undefined) => number | null {
  const targets = useHighlights((state) => state.targets)
  return (id) => {
    const index = id === undefined ? -1 : targets.indexOf(`${map}:${id}`)
    return index === -1 ? null : index + 1
  }
}

export type PlanPoint = { key: string; number: number | null; title: string; detail?: string }

export function PlanList(props: {
  title: string
  points: readonly PlanPoint[]
}): React.JSX.Element {
  return (
    <section className="mr-part">
      <h3>{props.title}</h3>
      <Rows label={props.title}>
        {props.points.map(({ key, number, title, detail }) => (
          <ListRow
            key={key}
            picture={
              number === null ? <i className="mr-missing" /> : <HighlightMark number={number} />
            }
            title={title}
            text={detail}
          />
        ))}
      </Rows>
    </section>
  )
}

export function MapLegend(): React.JSX.Element {
  const { t } = useText()
  return (
    <ul className="mr-key">
      <li>
        <i data-is="on" />
        {t('legendPlaced')}
      </li>
      <li>
        <i data-is="next" />
        {t('legendChat')}
      </li>
      <li>
        <i data-is="later" />
        {t('legendGoal')}
      </li>
    </ul>
  )
}
