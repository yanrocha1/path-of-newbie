import { artName } from '../art/class-art'
import { chooseSets } from '../build/current-build'
import { phaseName, PhaseStrip, usePhases } from '../build/PhaseStrip'
import { phaseAtLevel } from '../../../../shared/poe2/build/phases'
import type { SetNow } from '../../../../shared/poe2/live/sets-now'
import type { PlayingNextSet } from '../../../../shared/poe2/windows/playing-sets'
import { useText } from '../i18n/use-text'
import { chooseGameFolder, useLive } from '../live/live-store'
import { folderMayHelp, liveWords, shortDoubt } from '../live/live-words'
import { OwnCount } from '../live/OwnCount'
import { OwnNumbersPart } from '../live/OwnNumbersPart'
import { MapRoom } from '../map-room/MapRoom'
import { PathMark } from '../paths/PathMark'
import { Icon } from '../shell/Icon'
import { Button } from '../system/Button'
import { Progress } from '../system/Numbers'
import { ListRow, Moment, Rows } from '../system/Rows'
import { ScreenTitle } from '../system/ScreenTitle'
import { SetMark } from '../system/SetMark'
import { nameOf } from '../tree/draw-names'
import type { LiveTree as Tree } from '../tree/live-tree'
import type { StepTo } from '../tree/PointPart'
import { TreeRoom } from '../tree/TreeRoom'
import type { TreePoint, TreeScene } from '../tree/tree-scene'
import { useLiveTree } from '../tree/use-live-tree'
import { useLive as usePlayed } from '../playing/live-character'
import { setWords } from '../playing/next-set'
import { usePath, type Path } from '../playing/path-of-build'
import { useTreeSockets } from './use-tree-sockets'
import { useTreeClicks } from './use-tree-clicks'
import './tree-more.css'

const THEN = 3

/** Whose tree it is, how many points it has and how many are missing for the stage on the screen. */
function LiveTitle(props: {
  count: number | null
  tree: Tree | null
  isDoubted: boolean
}): React.JSX.Element {
  const text = useText()
  const { t } = text
  const { count, tree, isDoubted } = props
  const { phases, shown } = usePhases()
  const goal = usePath()?.points?.goal ?? null
  const state = useLive((all) => all.state)
  const target = tree?.target
  const missing = useMissing(target?.missing ?? 0)
  const level = state?.character?.level ?? null
  const above =
    count === null
      ? [
          state?.className ? artName(state.className) : t('liveMine'),
          level !== null && t('level', { n: level })
        ]
          .filter(Boolean)
          .join(' · ')
      : isDoubted
        ? t(count === 1 ? 'treeReadOne' : 'treeRead', { n: count })
        : t(count === 1 ? 'treeYoursOne' : 'treeYours', { n: count })
  if (!target || target.isOtherClass) {
    return (
      <ScreenTitle above={above} title={t('treeOwn')} ember={t('treeOwnTree')}>
        {tree ? <p>{t(target ? 'liveOtherClass' : 'liveNoTarget')}</p> : null}
      </ScreenTitle>
    )
  }
  if (isDoubted) {
    return (
      <ScreenTitle above={above} title={t('treeOwn')} ember={t('treeOwnTree')}>
        {missing > 0 && count !== null ? (
          <p>{t(missing === 1 ? 'treeReadMissesOne' : 'treeReadMisses', { n: missing })}</p>
        ) : null}
      </ScreenTitle>
    )
  }
  return missing > 0 ? (
    <ScreenTitle
      above={above}
      title={t(missing === 1 ? 'treeMissesOne' : 'treeMisses')}
      ember={String(missing)}
    >
      <p>
        {shown && phases.indexOf(shown) !== goal
          ? t('treeForPhase', { phase: phaseName(text, shown) })
          : t('treeForLevel')}
      </p>
    </ScreenTitle>
  ) : (
    <ScreenTitle above={above} title={t('treePhase')} ember={t('treePhaseDone')}>
      <p>{t(target.missingInAscendancy > 0 ? 'liveOnlyAscendancy' : 'liveArrived')}</p>
    </ScreenTitle>
  )
}

/** In which set of weapons it goes, or that it is of both. */
export function SetWords({ step }: { step: PlayingNextSet | undefined }): React.JSX.Element | null {
  const text = useText()
  return step ? (
    <p className="mr-said">
      {step.set === 0 ? (
        <Icon name="accept" inherit />
      ) : (
        [step.set, ...(step.also ? [step.also.set] : [])].map((set) => (
          <SetMark key={set} set={set} size="small" />
        ))
      )}
      <span>{step.set === 0 ? text.t('treeAnyWeapon') : setWords(text, step)}</span>
    </p>
  ) : null
}

function NextWords({ next }: { next: NonNullable<Tree['next']> }): React.JSX.Element {
  const text = useText()
  const { t } = text
  const { shown } = usePhases()
  const { point, to, phase, step } = next
  const way = [
    to && to !== point && t('liveNextTo', { name: nameOf(to) }),
    phase && phase.key !== shown?.key && t('liveNextFor', { phase: phaseName(text, phase) })
  ].filter(Boolean)
  return (
    <>
      <SetWords
        step={
          step && {
            set: step.set,
            ...(step.also && { also: { name: nameOf(step.also.point), set: step.also.set } }),
            ...(step.isPaid && { isPaid: true })
          }
        }
      />
      {way.length > 0 ? <p className="mr-quiet">{way.join(' ')}</p> : null}
    </>
  )
}

/** The stage on the screen may be far ahead of the person: this is the way to theirs. */
function StageOfLevel(): React.JSX.Element | null {
  const text = useText()
  const { phases, shown } = usePhases()
  const level = useLive(({ state }) => state?.character?.level ?? null)
  const own = level === null ? null : phaseAtLevel(phases, level)
  if (!own || own === shown) {
    return null
  }
  return (
    <p className="mr-quiet">
      {text.t('liveStage', { phase: phaseName(text, own) })}{' '}
      <Button kind="word" onClick={() => chooseSets(own.selection)}>
        {text.t('liveStageGo')}
      </Button>
    </p>
  )
}

/** How many points are left for the stage on the screen: as many as its levels give, as in Playing. */
function useMissing(inTree: number): number {
  const { phases, shown } = usePhases()
  const points = usePath()?.points
  const at = shown ? phases.indexOf(shown) : -1
  if (points?.goal == null || at < points.stage || at > points.goal) {
    return inTree
  }
  return at === points.goal ? points.left : 0
}

/** What is behind the three dots: the count and its correction, the numbers, the stages. */
function LiveMore(props: { tree: Tree; read: number | null }): React.JSX.Element {
  const { t } = useText()
  const { ascendancy, target, ahead } = props.tree
  const { left, nextLevel } = ahead ?? { left: 0, nextLevel: null }
  const lines = [
    left > 0 && t(left === 1 ? 'livePlanLeftOne' : 'livePlanLeft', { n: left }),
    nextLevel !== null && t('livePlanNext', { n: nextLevel }),
    target &&
      target.missingInAscendancy > 0 &&
      t('liveMissingAscendancy', { n: target.missingInAscendancy }),
    target &&
      target.outside > 0 &&
      t(target.outside === 1 ? 'liveOutsideOne' : 'liveOutside', { n: target.outside })
  ].filter(Boolean)
  return (
    <>
      <OwnCount read={props.read} ascendancy={props.read === null ? undefined : ascendancy} />
      {lines.length > 0 ? <p className="mr-quiet">{lines.join(' ')}</p> : null}
      <PathMark />
      <PhaseStrip />
      <StageOfLevel />
      <OwnNumbersPart />
    </>
  )
}

/** The named points that come after the next one, and in how many steps each. */
export function thenOf(
  scene: TreeScene,
  next: TreePoint | undefined,
  path: Path | null
): readonly StepTo[] {
  const order = path?.points?.next ?? []
  const from = order.findIndex(({ id }) => id === next?.node.id)
  return from === -1
    ? []
    : order
        .slice(from + 1)
        .flatMap(({ id }, at) => {
          const point = scene.byId.get(id)
          return point && point.node.kind !== 'small' ? [{ point, steps: at + 1 }] : []
        })
        .slice(0, THEN)
}

/** How full each set is; one with no place yet says nothing. */
const setsOf = (path: Path | null): readonly SetNow[] =>
  path?.setsNow?.isLost === false
    ? path.setsNow.sets.filter(({ has, of }) => has > 0 || of > 0)
    : []

/** At the foot of the column: how full each set is, and how much of the stage is done. */
export function TreeCount(props: {
  count: number
  left: number
  path: Path | null
  isFollowed?: boolean
  isDoubted?: boolean
}): React.JSX.Element {
  const { t } = useText()
  const { count, left, path } = props
  const sets = setsOf(path)
  return (
    <>
      {sets.length > 0 ? (
        <Rows label={t('liveView')}>
          {sets.map(({ set, has, of }) => (
            <ListRow
              key={set}
              picture={<SetMark set={set} />}
              title={t('setShort', { n: set })}
              aside={t('setPoints', { n: has, all: of })}
            />
          ))}
        </Rows>
      ) : null}
      <Progress
        done={t('setPoints', { n: count, all: count + left })}
        missing={t(
          props.isDoubted
            ? 'treeReadPart'
            : props.isFollowed
              ? 'treeMarksItself'
              : 'treeMarkedByHand'
        )}
        value={count}
        of={count + left}
      />
    </>
  )
}

/** The person's own tree with the way to the stage on the screen, or why it cannot be shown. */
export function LiveTreeRoom({ control }: { control?: React.ReactNode }): React.JSX.Element | null {
  const text = useText()
  const { t } = text
  const state = useLive((all) => all.state)
  const path = usePath()
  const tree = useLiveTree(path?.points?.giveBack)
  // The person on this screen is the one the build is of.
  const isTheirs = usePlayed(({ game }) => game !== null)
  const marks = useTreeClicks(isTheirs ? path : null)
  const sockets = useTreeSockets(tree?.scene ?? null, isTheirs ? path : null, marks)
  const missing = useMissing(tree?.target?.missing ?? 0)
  if (!state) {
    return null
  }
  // The first points are the build's then, and their number may not even fit the level.
  const read = tree && state.missing !== 'beginning' ? tree.points : null
  const count = state.character?.said ?? read
  const doubt = tree ? shortDoubt(text, state) : null
  const title = <LiveTitle count={count} tree={tree ?? null} isDoubted={doubt !== null} />
  if (!tree) {
    const isWaiting = tree === undefined || state.isReading
    return (
      <MapRoom
        words={
          <>
            {title}
            <PhaseStrip />
            <div className="mr-line">
              {control}
              <PathMark />
            </div>
          </>
        }
        map={
          <div className="mr-moment">
            <Moment
              kind={isWaiting ? 'waiting' : 'empty'}
              title={
                isWaiting
                  ? t('liveReading')
                  : state.missing === 'beginning'
                    ? t('liveNoBeginningAlone')
                    : (liveWords(text, state) ?? '')
              }
              action={
                !isWaiting && state.missing !== 'beginning' && folderMayHelp(state) ? (
                  <Button onClick={() => void chooseGameFolder()}>{t('liveChooseFolder')}</Button>
                ) : undefined
              }
            />
          </div>
        }
      />
    )
  }
  const { next, target } = tree
  const sets = isTheirs ? setsOf(path) : undefined
  return (
    <TreeRoom
      scene={tree.scene}
      view="live"
      title={title}
      doubt={doubt}
      control={control}
      {...sockets}
      tipOf={tree.tipOf}
      states={{
        on: t('liveLegendHas'),
        ...(next ? { next: t('treeNext') } : {}),
        ...(target ? { later: t('liveLegend') } : {})
      }}
      keys={{
        on: t('treeKeyOwn'),
        ...(next ? { next: t('treeKeyNext') } : {}),
        ...(target ? { later: t('treeKeyMissing') } : {})
      }}
      wordsOf={(point) => t(point.marked ? 'liveHas' : point.planned ? 'liveWants' : 'liveNeither')}
      sets={sets}
      next={next && { point: next.point, words: <NextWords next={next} /> }}
      then={thenOf(tree.scene, next?.point, path)}
      notes={next ? null : <p>{t(target ? 'treePressPoint' : 'liveNoTarget')}</p>}
      foot={
        count !== null && target && !target.isOtherClass ? (
          <TreeCount
            count={count}
            left={missing}
            path={isTheirs ? path : null}
            isFollowed
            isDoubted={doubt !== null}
          />
        ) : null
      }
      more={<LiveMore tree={tree} read={read} />}
    />
  )
}
