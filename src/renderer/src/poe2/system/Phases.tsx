import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import './common.css'
import './path.css'

export type Phase = {
  /** The levels in words, and how many they are: how long it is in the ruler. */
  levels: string
  length: number
  /** What it is; of a missing one, that it is missing. */
  name: string
  /** The file it came from, at the end. */
  from?: string
  missing?: boolean
  /** What brings the missing one. */
  action?: React.ReactNode
}

/** The phases of a build from the first level to the last: a ruler, and a line for each. */
export function Phases(props: { label: string; phases: readonly Phase[] }): React.JSX.Element {
  const { t } = useText()
  return (
    <div className="po-phases">
      <span aria-hidden="true">
        {props.phases.map(({ levels, length, missing }) => (
          <i key={levels} style={{ flexGrow: length }} data-missing={missing || undefined} />
        ))}
      </span>
      <ol aria-label={props.label}>
        {props.phases.map(({ levels, name, from, missing, action }) => (
          <li key={levels} data-missing={missing || undefined}>
            <b>{levels}</b>
            <span>{name}</span>
            {missing ? (
              (action ?? <span className="po-said">{t('sysPhaseMissing')}</span>)
            ) : (
              <>
                <small>{from}</small>
                <Icon name="accept" inherit />
              </>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}
