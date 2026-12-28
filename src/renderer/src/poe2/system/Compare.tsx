import { useText } from '../i18n/use-text'
import { Icon, type IconName } from '../shell/Icon'
import { Change, type Turn } from './Numbers'
import './common.css'
import './numbers.css'

export type CompareLine = {
  name: string
  symbol?: IconName
  before: string
  after: string
  turn: Turn
}

/** What changes, line by line: the name, how it is and how it would be. `stacked`, for a column
 *  with two pieces on top, puts each number under its piece. */
export function CompareLines(props: {
  label: string
  lines: readonly CompareLine[]
  stacked?: boolean
}): React.JSX.Element {
  const { t } = useText()
  return (
    <table className="po-compare" data-stacked={props.stacked || undefined}>
      <caption className="po-said">{props.label}</caption>
      <thead className="po-said">
        <tr>
          <td />
          <th scope="col">{t('sysNow')}</th>
          <th scope="col">{t('sysThen')}</th>
        </tr>
      </thead>
      <tbody>
        {props.lines.map(({ name, symbol, before, after, turn }) => (
          <tr key={name}>
            <th scope="row">
              {symbol && !props.stacked ? <Icon name={symbol} /> : null}
              {name}
            </th>
            <td>{before}</td>
            <td>
              <Change turn={turn}>{after}</Change>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** The chosen piece, worn and of the goal, over one leather: where each is from, its name, and the
 *  lines under them. Goes in a `Leather`, with `PieceFrame size="tall"` for the pictures. */
export function SideBySide(props: {
  label: string
  before: { from: string; name: string; picture: React.ReactNode }
  after: { from: string; name: string; picture: React.ReactNode }
  lines: readonly CompareLine[]
}): React.JSX.Element {
  const { label, before, after, lines } = props
  return (
    <div className="po-side-by-side">
      {[before, after].map(({ from, name, picture }) => (
        <figure key={from}>
          {picture}
          <figcaption>
            {from}
            <b>{name}</b>
          </figcaption>
        </figure>
      ))}
      <CompareLines label={label} lines={lines} stacked />
    </div>
  )
}
