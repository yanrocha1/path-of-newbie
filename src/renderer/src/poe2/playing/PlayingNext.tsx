import { useRef } from 'react'
import { Titled } from '../system/Titled'
import { useMoveOnChange } from '../motion/use-motion'
import { NextSet } from './NextSet'
import { SetStops, stopsIn } from './SetStops'
import { isCountToAsk } from './count-to-ask'
import type { PlayingPart } from './playing-part'
import type { PointAhead } from './use-point-ahead'

/** More of them would be reading, not a glance; the Tree tab has them all. */
const MOST_LINES = 2

const ARRIVES = [
  { opacity: 0.1, transform: 'translateY(0.45em)' },
  { opacity: 1, transform: 'none' }
]

/** What to do now, as the title of the screen: the point, what it does, and "got it". */
export function PlayingNext(
  props: PlayingPart & {
    ahead: PointAhead
    ascendancy: string | null
    /** The one line that tells of something, when there is one. */
    notice?: React.ReactNode
  }
): React.JSX.Element {
  const { view, texts, act, ahead, ascendancy } = props
  const { t } = texts
  const { id, shown } = ahead
  const notice = props.notice ? <div className="pl-notice">{props.notice}</div> : null
  const path = view.tree
  const title = useRef<HTMLHeadingElement>(null)
  const effect = useRef<HTMLDivElement>(null)
  useMoveOnChange(title, id, ARRIVES, { duration: 280 })
  useMoveOnChange(effect, id, ARRIVES, { duration: 340 })
  if (!path) {
    return (
      <>
        <header className="pl-next">
          <div>
            <span className="eyebrow">{t(view.example ? 'example' : 'playing')}</span>
            <h1>{view.who}</h1>
          </div>
        </header>
        {notice ? <div className="pl-tells">{notice}</div> : null}
      </>
    )
  }
  const trial = path.ascendancy
  // Of the next point only, not of one the person looks at.
  const sets = id !== undefined && id === path.ahead[0] ? view.next?.sets : undefined
  const isAsking = !path.elsewhere && isCountToAsk(path)
  const isUnseen = isAsking && path.unseen === true
  const stop = isAsking ? null : stopsIn(path.setsNow)
  const stops = stop && path.setsNow
  const isTrial = trial !== null && ascendancy !== null
  return (
    <>
      <header className="pl-next">
        <div className="pl-said" aria-live="polite">
          <div>
            <span className="eyebrow">
              {t(path.begins ? 'playBeginning' : id === undefined ? 'playing' : 'playNextPoint')}
              {/* With nobody telling the app, the person sees what it is going by. While it asks where
                  they are, it goes by nothing. */}
              {view.stage && !view.following && !path.begins && !isAsking
                ? ` · ${t('playStageNow', { phase: view.stage })}`
                : null}
            </span>
            <h1 ref={title}>
              {id === undefined ? (
                t(
                  path.elsewhere
                    ? 'playOtherWay'
                    : isUnseen
                      ? 'playWho'
                      : isAsking
                        ? 'playHowMany'
                        : stop
                          ? stop !== 'stopped'
                            ? 'setCheckFirst'
                            : 'setBackFirst'
                          : 'playBuildWhole'
                )
              ) : (
                <button
                  type="button"
                  className="pl-title"
                  title={t('playShowInTree')}
                  onClick={ahead.look}
                >
                  <Titled>{shown?.name ?? '…'}</Titled>
                </button>
              )}
            </h1>
          </div>
          {shown && shown.stats.length > 0 ? (
            <div ref={effect} className="pl-effect">
              {/* The effects are the game's own words, in the game's language. */}
              {shown.stats.slice(0, MOST_LINES).map((line, index) => (
                <p key={index}>{line}</p>
              ))}
              <NextSet next={sets} texts={texts} />
            </div>
          ) : isAsking ? (
            <div className="pl-effect">
              <p>{isUnseen ? path.doubt : t('playHowManyWhy')}</p>
            </div>
          ) : null}
        </div>
        {isAsking && !isUnseen && !view.following ? (
          <button
            type="button"
            className="primary pl-starting"
            onClick={() => act({ name: 'playing-count', value: 0 })}
          >
            {t('playJustStarting')}
          </button>
        ) : null}
        {path.markable && id !== undefined ? (
          <button
            type="button"
            className="primary"
            onClick={() => act({ name: 'playing-take', id })}
          >
            {t('playTook')}
          </button>
        ) : null}
      </header>
      {isTrial || path.trialOpen || notice || stops ? (
        <div className="pl-tells">
          {isTrial ? (
            path.markable ? (
              <button
                type="button"
                className="pl-trial"
                title={t('pointMark')}
                onClick={() => act({ name: 'playing-take', id: trial })}
              >
                {t('playAscendancy', { name: ascendancy })}
              </button>
            ) : (
              <p className="pl-trial">{t('playAscendancy', { name: ascendancy })}</p>
            )
          ) : path.trialOpen ? (
            <p className="pl-trial">{t('playAscendancyOpen')}</p>
          ) : null}
          {stops ? <SetStops now={stops} ahead={ahead} texts={texts} /> : null}
          {notice}
        </div>
      ) : null}
    </>
  )
}
