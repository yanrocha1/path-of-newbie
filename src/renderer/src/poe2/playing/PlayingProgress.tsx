import { useLayoutEffect, useRef, useState } from 'react'
import type { PlayingTree } from '../../../../shared/poe2/windows/playing'
import type { Poe2Texts } from '../i18n/texts'
import { isCountToAsk } from './count-to-ask'
import { moveOnce } from '../motion/motion'
import type { PlayingPart } from './playing-part'
import { PointsCount } from './PointsCount'

/** How many points are missing, and until what. */
function wayTo({ t }: Poe2Texts, tree: PlayingTree): readonly [string, string] {
  const { stages, stage, goal, left } = tree
  if (isCountToAsk(tree)) {
    return ['', t('playCountHere')]
  }
  // Of somebody still to come nothing is missing yet.
  if (tree.elsewhere || tree.begins) {
    return ['', '']
  }
  if (left === 0) {
    return ['', t('playAllTaken')]
  }
  const phase = goal === null ? undefined : stages[goal]?.name
  const points = t(left === 1 ? 'playPointWord' : 'playPointsWord')
  const until =
    phase === undefined
      ? t('playUntilWhole')
      : goal === stage
        ? t('playUntilFilled', { phase })
        : t('playUntilNext')
  return [t(left === 1 ? 'playLeftOne' : 'playLeft', { n: left }), `${points} ${until}`]
}

const RADIUS = 47
/** Of a hundred: the last piece begins under the rest, so that no seam shows between them. */
const SEAM = 0.4

function Arc({ from, to }: { from: number; to: number }): React.JSX.Element | null {
  return to > from ? (
    <circle
      className="done"
      cx="50"
      cy="50"
      r={RADIUS}
      pathLength={100}
      strokeDasharray={`${to - from} 100`}
      strokeDashoffset={-from}
    />
  ) : null
}

/** `done` goes from 0 to 1. What changed is a piece of its own, which turns out from under the rest
 *  until it is in its place. */
function Ring({ done }: { done: number }): React.JSX.Element {
  const [way, setWay] = useState({ from: done, to: done })
  if (way.to !== done) {
    setWay({ from: way.to, to: done })
  }
  const change = way.to - way.from
  const least = Math.min(way.from, way.to)
  // A piece longer than the rest would show at its other end: then the ring is simply drawn anew.
  const isPiece = change !== 0 && Math.abs(change) <= least
  const rest = (isPiece ? way.to - Math.abs(change) : way.to) * 100
  const piece = useRef<SVGSVGElement>(null)
  useLayoutEffect(() => {
    if (isPiece) {
      moveOnce(
        piece.current,
        [{ transform: `rotate(${-90 - change * 360}deg)` }, { transform: 'rotate(-90deg)' }],
        { duration: 520 }
      )
    }
  }, [way, isPiece, change])
  return (
    <>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={RADIUS} />
        <Arc from={0} to={rest} />
      </svg>
      <svg ref={piece} viewBox="0 0 100 100" aria-hidden="true">
        {isPiece ? <Arc from={Math.max(0, rest - SEAM)} to={way.to * 100} /> : null}
      </svg>
    </>
  )
}

/** Two of the three things worth knowing while playing: the points spent, in a ring that shows how
 *  far the build is from its next stage. */
export function PlayingProgress(
  props: PlayingPart & { time?: React.ReactNode }
): React.JSX.Element | null {
  const { texts, act } = props
  const { tree, unsaid } = props.view
  // With no level the way to follow the game is under the pieces, with the reason.
  const canFollow = props.view.canFollow && !unsaid?.level
  if (!tree) {
    return null
  }
  const { count, left, estimated, corrected } = tree
  const [missing, until] = wayTo(texts, tree)
  const done =
    tree.elsewhere || count + left === 0 || isCountToAsk(tree) ? 0 : count / (count + left)
  const isGuessed =
    estimated && !corrected && !isCountToAsk(tree) && !(props.view.level === null && count === 0)
  return (
    <PointsCount {...props} tree={tree}>
      {({ number, fix }) => (
        <>
          <div className="pl-ring">
            <Ring done={done} />
            {number}
            <small>
              {texts.t(
                isGuessed ? 'playEstimated' : count === 1 ? 'playPointWord' : 'playPointsWord'
              )}
            </small>
          </div>
          <div>
            {until ? (
              <p className="pl-way">
                {missing ? <b>{missing}</b> : null} {until}
              </p>
            ) : null}
            {fix}
            {props.time}
            {canFollow ? (
              <button
                type="button"
                className="action pl-follow"
                title={texts.t('playFollowWhat')}
                onClick={() => act({ name: 'playing-open', place: 'follow-game' })}
              >
                {texts.t('playFollow')}
              </button>
            ) : null}
          </div>
        </>
      )}
    </PointsCount>
  )
}
