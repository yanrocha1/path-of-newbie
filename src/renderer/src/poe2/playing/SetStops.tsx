import type { WeaponSet } from '../../../../shared/poe2/live/said-rooms'
import type { PlayingSetNow, PlayingSetsNow } from '../../../../shared/poe2/windows/playing-sets'
import type { Poe2Texts } from '../i18n/texts'
import { SetMark } from './SetsKey'
import type { PointAhead } from './use-point-ahead'

const SETS = [1, 2] as const

const isStopped = ({ back = [] }: PlayingSetNow): boolean => back.length > 0

export const hasStops = (now: PlayingSetsNow | undefined): now is PlayingSetsNow =>
  now?.some(isStopped) ?? false

/** Why a set of weapons does not go on and what to do for it, in a line each; while the person looks at
 *  the points to give back, only how to. */
export function SetStops(props: {
  now: PlayingSetsNow
  ahead: Pick<PointAhead, 'back' | 'look' | 'lookBack'>
  texts: Pick<Poe2Texts, 't'>
}): React.JSX.Element {
  const { now, ahead, texts } = props
  const { t } = texts
  const { back } = ahead
  if (back) {
    const { unnamed = 0 } = now[back.set - 1]!
    return (
      <div className="set-stops">
        <p>
          <SetMark set={back.set} />
          <span>
            {t(unnamed > 0 ? 'setBackUnknown' : 'setBackOrder', { n: unnamed })}{' '}
            <button type="button" onClick={ahead.look}>
              {t('setBackDone')}
            </button>
          </span>
        </p>
        <p className="set-wait">{t('setCost')}</p>
      </div>
    )
  }
  const lineOf = (
    set: WeaponSet,
    { back: all = [], open, missing, unnamed = 0 }: PlayingSetNow
  ) => {
    const n = unnamed > 0 ? missing - open : all.length
    const line =
      unnamed > 0 ? (n === 1 ? 'setTightOne' : 'setTight') : n === 1 ? 'setFullOne' : 'setFull'
    return t(line, { set, n, open, all: missing })
  }
  const paid = SETS.filter((set) => (now[set - 1]?.paid ?? 0) > 0)
  const wait = paid.map((set) => t('setPaidIn', { set, n: now[set - 1]!.paid! })).join(t('setAnd'))
  return (
    <div className="set-stops">
      {SETS.filter((set) => isStopped(now[set - 1]!)).map((set) => (
        <p key={set}>
          <SetMark set={set} />
          <span>
            {lineOf(set, now[set - 1]!)}{' '}
            <button type="button" onClick={() => ahead.lookBack(set)}>
              {t('setSeeWhich')}
            </button>
          </span>
        </p>
      ))}
      <p className="set-wait">
        {[wait && t('setCanWait', { what: wait }), t('setCost')].filter(Boolean).join(' ')}
      </p>
    </div>
  )
}
