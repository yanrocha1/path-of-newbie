import type { PlayingSetsNow } from '../../../../shared/poe2/windows/playing-sets'
import type { WeaponSet } from '../../../../shared/poe2/live/said-rooms'
import { Icon } from '../shell/Icon'
import { SetMark } from '../system/SetMark'
import type { PlayingPart } from './playing-part'
import { SetRoom } from './SetRoom'
import type { PointAhead } from './use-point-ahead'
import '../styles/poe2-sets.css'

/** Which colour is each set of weapons and how many points it has, in a corner of the map. Pressed,
 *  the map goes to its points; the pencil takes the number the person reads in the game. */
export function SetsKey(
  props: Pick<PlayingPart, 'act' | 'texts'> & {
    /** Missing while nobody told which points the person has. */
    now: PlayingSetsNow | undefined
    ahead: Pick<PointAhead, 'asking' | 'ask'>
    /** Which of them have points on the map. */
    onMap: readonly WeaponSet[]
    onSee: (set: WeaponSet) => void
  }
): React.JSX.Element {
  const { now, act, texts, ahead, onMap, onSee } = props
  const { t } = texts
  const { asking: open, ask } = ahead
  const shown = open && now?.[open - 1]
  const close = (): void => ask(null)
  return (
    <aside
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
        const points =
          one && t('setPoints', { n: one.lost && !one.said ? '?' : one.has, all: one.of })
        const fix = t(one?.said === 'unsure' ? 'setLookAgain' : 'setFix')
        return (
          <p key={set}>
            <button
              type="button"
              className="pl-set-see"
              disabled={!onMap.includes(set)}
              title={t('setSee')}
              onClick={() => onSee(set)}
            >
              <SetMark set={set} size="small" />
              <span>
                <strong>{name}</strong>
                {points ? (
                  <span>
                    {points}
                    {one.said === 'unsure' ? ' ?' : null}
                  </span>
                ) : null}
              </span>
            </button>
            {one ? (
              <button
                type="button"
                className="pl-set-fix"
                aria-expanded={open === set}
                aria-label={`${name}. ${fix}`}
                title={fix}
                onClick={() => ask(open === set ? null : set)}
              >
                <Icon name="pencil" size={20} inherit />
              </button>
            ) : null}
          </p>
        )
      })}
      {open && shown ? (
        <SetRoom key={open} set={open} now={shown} act={act} texts={texts} onClose={close} />
      ) : null}
    </aside>
  )
}
