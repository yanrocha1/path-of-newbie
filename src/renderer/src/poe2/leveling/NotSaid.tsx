import type { LevelingAct, LevelingUnknown } from '../../../../shared/poe2/leveling'
import type { TextKey } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import { useLeveling } from './leveling-store'

const UNKNOWN = {
  gems: 'levelGems',
  pieces: 'levelPieces',
  points: 'levelTree'
} as const satisfies Record<LevelingUnknown, TextKey>

/** What nobody told of the act, and why: a guide that begins later, or does not say when. */
export function NotSaid(props: {
  act: LevelingAct
  className: string
  /** In the list the reason is said once, in the first act that needs it. */
  isListed?: boolean
}): React.JSX.Element | null {
  const { act, className } = props
  const { t } = useText()
  const begins = useLeveling(({ plan }) => plan?.begins ?? null)
  const first = useLeveling(({ plan }) => plan?.acts.find(({ unknown }) => unknown.length > 0)?.id)
  if (act.unknown.length === 0) {
    return null
  }
  const why =
    props.isListed && act.id !== first
      ? null
      : begins === null
        ? t('levelGuideNoLevel')
        : begins > act.from
          ? t('levelGuideBegins', { n: begins })
          : null
  const names = act.unknown.map((one) => t(UNKNOWN[one]).toLowerCase()).join(', ')
  return (
    <p className={className}>
      {[why, t('levelNotSaid', { names })].filter((one) => one !== null).join(' ')}
    </p>
  )
}
