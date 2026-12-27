import type { PlanAhead } from '../../../../shared/poe2/live/next-point'
import { artName } from '../art/class-art'
import { chooseSets } from '../build/current-build'
import { phaseName, usePhases } from '../build/PhaseStrip'
import { phaseAtLevel } from '../../../../shared/poe2/build/phases'
import { useText } from '../i18n/use-text'
import { chooseGameFolder, useLive } from '../live/live-store'
import { folderMayHelp, liveWords } from '../live/live-words'
import { OwnCount } from '../live/OwnCount'
import { OwnNumbersPart } from '../live/OwnNumbersPart'
import { Ember } from '../shell/Ember'
import { nameOf } from '../tree/draw-names'
import type { LiveTree as Tree } from '../tree/live-tree'
import { TreeAndNotes } from '../tree/TreeAndNotes'
import type { TreePoint } from '../tree/tree-scene'
import { useLiveTree } from '../tree/use-live-tree'
import { useLive as usePlayed } from '../playing/live-character'
import { NextSet } from '../playing/NextSet'
import { usePath } from '../playing/path-of-build'
import { RuledTitle } from './Panel'
import { useTreeSockets } from './use-tree-sockets'
import { useTreeClicks } from './use-tree-clicks'
import '../styles/poe2-live.css'

/** Who the game says the person is playing, and since when. */
export function LiveTitle(props: {
  beside?: React.ReactNode
  children?: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  const state = useLive((all) => all.state)
  const level = state?.character?.level ?? null
  return (
    <header className="screen-title row">
      <div>
        <div className="title-line">
          <span className="eyebrow" role="status">
            {[
              state?.className ? artName(state.className) : t('liveMine'),
              level !== null && t('level', { n: level })
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          {props.beside}
        </div>
        <h1>{t('tree')}</h1>
      </div>
      {props.children}
    </header>
  )
}

/** At a point that lets one choose, what the build chose: the same name as in the Playing panel. */
const ATTRIBUTES = { str: 'strength', dex: 'dexterity', int: 'intelligence' } as const

function NextPoint(props: {
  next: NonNullable<Tree['next']>
  ahead: PlanAhead | null
  goTo: (point: TreePoint) => void
}): React.JSX.Element {
  const text = useText()
  const { t } = text
  const { shown } = usePhases()
  const { point, to, phase, step } = props.next
  const { left, nextLevel } = props.ahead ?? { left: 0, nextLevel: null }
  return (
    <>
      <RuledTitle>{t('liveNext')}</RuledTitle>
      <div aria-live="polite">
        <button type="button" className="next-point" onClick={() => props.goTo(point)}>
          {point.attribute ? t(ATTRIBUTES[point.attribute]) : nameOf(point)}
        </button>
        {point.node.stats.map((line, index) => (
          <p key={index}>{line}</p>
        ))}
        <NextSet
          next={
            step && {
              set: step.set,
              ...(step.also && { also: { name: nameOf(step.also.point), set: step.also.set } }),
              ...(step.isPaid && { isPaid: true })
            }
          }
          texts={text}
        />
        {/* One quiet line with all that is not the point itself. */}
        <p className="muted">
          {[
            to && to !== point && t('liveNextTo', { name: nameOf(to) }),
            phase &&
              phase.key !== shown?.key &&
              t('liveNextFor', { phase: phaseName(text, phase) }),
            left > 0 && t(left === 1 ? 'livePlanLeftOne' : 'livePlanLeft', { n: left }),
            nextLevel !== null && t('livePlanNext', { n: nextLevel })
          ]
            .filter(Boolean)
            .join(' ')}
        </p>
      </div>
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
    <p className="own-stage">
      {text.t('liveStage', { phase: phaseName(text, own) })}{' '}
      <button type="button" className="quiet" onClick={() => chooseSets(own.selection)}>
        {text.t('liveStageGo')}
      </button>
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

function LiveNotes(props: { tree: Tree; goTo: (point: TreePoint) => void }): React.JSX.Element {
  const { t } = useText()
  // The first points are the build's then, and their number may not even fit the level.
  const isCounted = useLive(({ state }) => state?.missing !== 'beginning')
  const { points, ascendancy, next, ahead, target } = props.tree
  const missing = useMissing(target?.missing ?? 0)
  return (
    <>
      <OwnCount read={isCounted ? points : null} ascendancy={isCounted ? ascendancy : undefined} />
      {next ? <NextPoint next={next} ahead={ahead} goTo={props.goTo} /> : null}
      <OwnNumbersPart />
      <RuledTitle>{t('liveTarget')}</RuledTitle>
      {!target ? (
        <p className="muted">{t('liveNoTarget')}</p>
      ) : target.isOtherClass ? (
        <p>{t('liveOtherClass')}</p>
      ) : (
        <p>
          {missing === 0
            ? t(target.missingInAscendancy > 0 ? 'liveOnlyAscendancy' : 'liveArrived')
            : t(missing === 1 ? 'liveMissingOne' : 'liveMissing', { n: missing })}
          {missing > 0 && target.missingInAscendancy > 0 ? (
            <small>{t('liveMissingAscendancy', { n: target.missingInAscendancy })}</small>
          ) : null}
          {target.outside > 0 ? (
            <small>
              {t(target.outside === 1 ? 'liveOutsideOne' : 'liveOutside', { n: target.outside })}
            </small>
          ) : null}
        </p>
      )}
      <StageOfLevel />
    </>
  )
}

/** The person's own tree with the way to the stage on the screen, or why it cannot be shown. */
export function LiveTreeAndNotes(): React.JSX.Element | null {
  const text = useText()
  const { t } = text
  const state = useLive((all) => all.state)
  const path = usePath()
  const tree = useLiveTree(path?.points?.giveBack)
  // The person on this screen is the one the build is of.
  const isTheirs = usePlayed(({ game }) => game !== null)
  const marks = useTreeClicks(isTheirs ? path : null)
  const sockets = useTreeSockets(tree?.scene ?? null, isTheirs ? path : null, marks)
  if (!state) {
    return null
  }
  if (!tree) {
    const isWaiting = tree === undefined || state.isReading
    return (
      <div className="tree-and-notes">
        <div className="tree-wait" role="status">
          {isWaiting ? (
            <Ember moving />
          ) : state.missing === 'beginning' ? (
            t('liveNoBeginningAlone')
          ) : (
            <>
              <p>{liveWords(text, state)}</p>
              {folderMayHelp(state) ? (
                <button type="button" className="secondary" onClick={() => void chooseGameFolder()}>
                  {t('liveChooseFolder')}
                </button>
              ) : null}
            </>
          )}
        </div>
      </div>
    )
  }
  return (
    <TreeAndNotes
      scene={tree.scene}
      view="live"
      {...sockets}
      tipOf={tree.tipOf}
      states={{
        on: t('liveLegendHas'),
        ...(tree.next ? { next: t('treeNext') } : {}),
        ...(tree.target ? { later: t('liveLegend') } : {})
      }}
      wordsOf={(point) => t(point.marked ? 'liveHas' : point.planned ? 'liveWants' : 'liveNeither')}
      notes={(goTo) => <LiveNotes tree={tree} goTo={goTo} />}
    />
  )
}
