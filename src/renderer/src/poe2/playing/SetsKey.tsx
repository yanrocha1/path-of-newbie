import type { WeaponSet } from '../../../../shared/poe2/live/said-rooms'
import type { PlayingSetsNow } from '../../../../shared/poe2/windows/playing-sets'
import type { PlayingPart } from './playing-part'
import { SetRoom } from './SetRoom'
import type { PointAhead } from './use-point-ahead'
import '../styles/poe2-sets.css'

export function SetMark({ set }: { set: WeaponSet }): React.JSX.Element {
  return (
    <span className="set-marks" aria-hidden="true">
      <i data-set={set}>{set}</i>
    </span>
  )
}

/** Which colour is each set of weapons and how many points it has, in one line beside the buttons of
 *  the map. Pressed, it takes the number the person reads in the game. */
export function SetsKey(
  props: Pick<PlayingPart, 'act' | 'texts'> & {
    place: React.Ref<HTMLElement>
    /** Missing while nobody told which points the person has. */
    now: PlayingSetsNow | undefined
    ahead: Pick<PointAhead, 'asking' | 'ask'>
  }
): React.JSX.Element {
  const { now, act, texts, ahead } = props
  const { t } = texts
  const { asking: open, ask } = ahead
  const shown = open && now?.[open - 1]
  const close = (): void => ask(null)
  return (
    <small
      ref={props.place}
      className="pl-sets"
      onKeyDown={(event) => event.key === 'Escape' && close()}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          close()
        }
      }}
    >
      {([1, 2] as const).map((set) => {
        const one = now?.[set - 1]
        const name = t('setShort', { n: set })
        if (!one) {
          return (
            <span key={set}>
              <SetMark set={set} />
              {name}
            </span>
          )
        }
        const points = t('setPoints', { n: one.lost && !one.said ? '?' : one.has, all: one.of })
        return (
          <button
            key={set}
            type="button"
            aria-expanded={open === set}
            aria-label={`${name}: ${points}. ${t('setFix')}`}
            title={t(one.said === 'unsure' ? 'setLookAgain' : 'setFix')}
            onClick={() => ask(open === set ? null : set)}
          >
            <SetMark set={set} />
            <span>
              {/* The name is of the chooser of the pieces, beside the map: here, only points. */}
              <b>{points}</b>
              <span className="set-unit"> {t('playPointsWord')}</span>
              {one.said === 'unsure' ? ' ?' : null}
            </span>
          </button>
        )
      })}
      {open && shown ? (
        <SetRoom key={open} set={open} now={shown} act={act} texts={texts} onClose={close} />
      ) : null}
    </small>
  )
}
