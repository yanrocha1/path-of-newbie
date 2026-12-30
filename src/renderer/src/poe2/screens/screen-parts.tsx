import { useShownCharacter, type ShownCharacter } from '../build/shown-character'
import type { StatId } from '../../../../shared/poe2/highlight-targets'
import { useText } from '../i18n/use-text'
import type { SetupStep } from '../setup/SetupWizard'

export type ScreenProps = { onSetup: (step: SetupStep) => void }

/** Says whose data this is, and that it is an example while there is no real character. */
export function ScreenTitle(props: {
  name?: string
  /** A quiet action after whose data it is. */
  beside?: React.ReactNode
  children?: React.ReactNode
}): React.JSX.Element | null {
  const { t } = useText()
  const character = useShownCharacter()
  if (!character) {
    return null
  }
  const { name, level, example } = character
  const ascendancy = character.ascendancy || character.className
  return (
    <header className="screen-title row">
      <div>
        <div className="title-line">
          <span className="eyebrow">
            {/* One format for every tab. The name of the build often says the class again. */}
            {[ascendancy, level === null ? null : t('level', { n: level })]
              .filter(Boolean)
              .join(' · ') || (props.name ? name : null)}
          </span>
          {example ? <small className="example-tag">{t('example')}</small> : null}
          {props.beside}
        </div>
        <h1>{props.name ?? name}</h1>
      </div>
      {props.children}
    </header>
  )
}

const PERCENT: ReadonlySet<StatId> = new Set(['fire', 'cold', 'lightning', 'chaos'])

export function isPercentStat(stat: StatId): boolean {
  return PERCENT.has(stat)
}

/** The number of whoever it is given, or of the build at the stage on the screen. */
export function StatValue(props: {
  stat: StatId
  of?: Pick<ShownCharacter, 'stats' | 'calculating' | 'withoutItems' | 'facts'> | null
}): React.JSX.Element {
  const { stat } = props
  const { t, n } = useText()
  const shown = useShownCharacter()
  const character = props.of ?? shown
  const value = character?.stats[stat]
  const isImmune = stat === 'chaos' && character?.facts?.chaosImmune === true
  if (isImmune) {
    return <>{t('chaosImmune')}</>
  }
  const isBeyond = stat === 'damage' && character?.facts?.unknownDamage != null
  const unsaid = character?.withoutItems && PERCENT.has(stat)
  return value === undefined ? (
    <small className="unknown">
      {t(
        isBeyond
          ? 'damageCannot'
          : unsaid
            ? 'pieceUnsaid'
            : character?.calculating
              ? 'calculating'
              : 'notInformed'
      )}
    </small>
  ) : (
    <>{PERCENT.has(stat) ? `${value}%` : n(value)}</>
  )
}
