import type { PlayingTree } from '../../../../shared/poe2/windows/playing'
import type { Poe2Texts } from '../i18n/texts'
import { isCountToAsk } from './count-to-ask'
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
  const until =
    phase === undefined
      ? t('playUntilWhole')
      : goal === stage
        ? t('playUntilFilled', { phase })
        : t('playUntilNext')
  return [t(left === 1 ? 'playLeftOne' : 'playLeft', { n: left }), until]
}

/** The points spent, over a line that shows how far the build is from its next stage. */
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
          <div className="pl-count">
            <span>
              {number}{' '}
              {texts.t(
                isGuessed ? 'playEstimated' : count === 1 ? 'playPointWord' : 'playPointsWord'
              )}
            </span>
            {until ? (
              <p className="pl-way">
                {missing ? <b>{missing}</b> : null} {until}
              </p>
            ) : null}
          </div>
          <div className="pl-bar" aria-hidden="true">
            <i style={{ width: `${done * 100}%` }} />
          </div>
          <div className="pl-more">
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
