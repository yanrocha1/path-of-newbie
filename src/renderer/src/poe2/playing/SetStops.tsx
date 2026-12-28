import React from 'react'
import type { WeaponSet } from '../../../../shared/poe2/live/said-rooms'
import type { PlayingSetNow, PlayingSetsNow } from '../../../../shared/poe2/windows/playing-sets'
import type { Poe2Texts } from '../i18n/texts'
import { SetMark } from '../system/SetMark'
import type { PointAhead } from './use-point-ahead'

const SETS = [1, 2] as const

const isStopped = ({ free = 0 }: PlayingSetNow): boolean => free > 0

/** `check`: only the number of the game may tell whether something is in the way. */
export const stopsIn = (now: PlayingSetsNow | undefined): 'lost' | 'stopped' | 'check' | null =>
  now?.some(({ lost }) => lost)
    ? 'lost'
    : now?.some(isStopped)
      ? 'stopped'
      : now?.some(({ check }) => check)
        ? 'check'
        : null

/** Why a set of weapons does not go on and what to do for it, in a line each; while the person looks at
 *  the points to give back, only how to. */
export function SetStops(props: {
  now: PlayingSetsNow
  ahead: Pick<PointAhead, 'back' | 'look' | 'lookBack' | 'ask'>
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
          <SetMark set={back.set} size="small" />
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
  if (stopsIn(now) === 'lost') {
    return (
      <div className="set-stops">
        <p>
          <span>
            {t('setLost')}
            {SETS.filter((set) => !now[set - 1]!.said).map((set) => (
              <React.Fragment key={set}>
                {' '}
                <button type="button" onClick={() => ahead.ask(set)}>
                  {t('setShort', { n: set })}
                </button>
              </React.Fragment>
            ))}
          </span>
        </p>
      </div>
    )
  }
  const linesOf = (set: WeaponSet, now: PlayingSetNow): string => {
    const { back: which = [], free = 0, open, missing, returning = 0, unnamed = 0 } = now
    const n = unnamed > 0 ? free : which.length
    const isOne = n === 1
    const line =
      open > 0
        ? isOne
          ? 'setTightOne'
          : 'setTight'
        : unnamed > 0 || returning > 0
          ? isOne
            ? 'setFullSomeOne'
            : 'setFullSome'
          : isOne
            ? 'setFullOne'
            : 'setFull'
    const more =
      which.length === 0
        ? t('setNoWhich')
        : unnamed > 0 || returning === 0
          ? null
          : isOne
            ? t('setReturnsIt')
            : t(returning === 1 ? 'setReturnsOne' : 'setReturns', { n: returning })
    return [t(line, { set, n, open, all: missing }), more].filter(Boolean).join(' ')
  }
  const isAnyStopped = now.some(isStopped)
  const paid = SETS.filter((set) => (now[set - 1]?.paid ?? 0) > 0)
  const wait = paid.map((set) => t('setPaidIn', { set, n: now[set - 1]!.paid! })).join(t('setAnd'))
  return (
    <div className="set-stops">
      {SETS.map((set) => {
        const one = now[set - 1]!
        const isHere = isStopped(one)
        return isHere || one.check ? (
          <p key={set}>
            <SetMark set={set} size="small" />
            <span>
              {isHere ? linesOf(set, one) : t('setCheck', { set })}{' '}
              {isHere && !one.back ? null : (
                <button
                  type="button"
                  onClick={() => (isHere ? ahead.lookBack(set) : ahead.ask(set))}
                >
                  {t(isHere ? 'setSeeWhich' : 'setTell')}
                </button>
              )}
            </span>
          </p>
        ) : null
      })}
      {isAnyStopped ? (
        <p className="set-wait">
          {[wait && t('setCanWait', { what: wait }), t('setCost')].filter(Boolean).join(' ')}
        </p>
      ) : null}
    </div>
  )
}
