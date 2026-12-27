import { PathMark } from '../paths/PathMark'
import { useMemo } from 'react'
import { PhaseStrip, phaseName, usePhases } from '../build/PhaseStrip'
import { useTipPiece } from '../game-tip/use-tip-anchor'
import { useText } from '../i18n/use-text'
import { useLiveConsent } from '../live/LiveConsent'
import { useLive } from '../live/live-store'
import { useDialog } from '../shell/dialog'
import { Ember } from '../shell/Ember'
import type { MainPoints } from '../tree/main-points'
import { TreeAndNotes } from '../tree/TreeAndNotes'
import type { TreeSummary } from '../tree/tree-summary'
import { costOfIds } from '../../../../shared/poe2/live/set-path'
import { hasSets, placedIn } from '../../../../shared/poe2/live/weapon-sets'
import { markedIds } from '../tree/tree-scene'
import { useTreeView } from '../tree/tree-view'
import { useShownTree, type TreeJewels } from '../tree/use-shown-tree'
import { useLive as usePlayed } from '../playing/live-character'
import { usePath } from '../playing/path-of-build'
import { takenKnown } from '../playing/tree-of-path'
import { LiveTitle, LiveTreeAndNotes } from './LiveTree'
import { useTreeClicks } from './use-tree-clicks'
import { ScreenTitle } from './screen-parts'

/** How many jewels the tree holds, and the way to what they are when the file tells it. */
function useJewels({ count, known }: TreeJewels): {
  title: string
  open: (() => void) | undefined
} {
  const { t } = useText()
  const { open } = useDialog()
  return {
    title: t(count === 1 ? 'oneJewel' : 'jewels', { n: count }),
    open:
      known.length > 0
        ? () =>
            open({
              title: t('jewelsTitle'),
              body: known.map((jewel, index) => (
                <p key={index}>
                  <b>{jewel.name}</b>
                  {jewel.lines.map((line) => ` · ${line}`).join('')}
                </p>
              ))
            })
        : undefined
  }
}

/** The number of points, and beside it, quietly, what else the tree holds. */
function PhaseNotes(props: {
  summary: TreeSummary
  /** How many of its points somebody has by the end of the stage, as every other screen counts them. */
  fits: number
  jewels: TreeJewels
  main: MainPoints | null
  /** The stage the new points are counted from. */
  since: string | null
  /** How many of them the person marked; null while the drawing does not say. */
  has: number | null
}): React.JSX.Element {
  const { t } = useText()
  const { summary, fits, main, since, has } = props
  const { attributes } = summary
  const jewels = useJewels(props.jewels)
  const title = t(fits === 1 ? 'pointsMarkedOne' : 'pointsMarked')
  // What a number is made of is only for who asks.
  const tip = useTipPiece(
    useMemo(() => {
      const lines = [
        ...(summary.ascendancy > 0 ? [t('ascendancyPoints', { n: summary.ascendancy })] : []),
        ...(summary.missing > 0 ? [t('pointsNotDrawn', { n: summary.missing })] : [])
      ]
      return lines.length > 0 ? { kind: 'words', title, lines } : null
    }, [summary, title, t])
  )
  const attributeWords = t('attributePoints', { n: attributes.all })
  const unsaid = attributes.all - attributes.int - attributes.dex - attributes.str
  const attributeTip = useTipPiece(
    useMemo(
      () => ({
        kind: 'words',
        title: attributeWords,
        lines: [
          t('attributeSplit', attributes),
          ...(unsaid > 0 ? [t('plannerAttributes', { n: unsaid })] : [])
        ]
      }),
      [attributeWords, attributes, unsaid, t]
    )
  )
  return (
    <div className="count">
      <span {...tip}>
        <strong>{has ?? fits}</strong>{' '}
        {has === null ? title : t('pointsOfStage', { n: Math.max(fits, has) })}
      </span>
      <small>
        {fits < summary.points ? <span>{t('pointsDrawn', { n: summary.points })}</span> : null}
        <span>
          {attributes.all > 0 ? <span {...attributeTip}>{attributeWords}</span> : null}
          {props.jewels.count > 0 ? (
            jewels.open ? (
              <button type="button" onClick={jewels.open}>
                {jewels.title}
              </button>
            ) : (
              <span>{jewels.title}</span>
            )
          ) : null}
        </span>
        {main && since && main.newCount > 0 ? (
          <span>
            {main.marksNew ? <i className="new-dot" /> : null}
            {t(main.newCount === 1 ? 'pointsNewOne' : 'pointsNew', {
              n: main.newCount,
              phase: since
            })}
          </span>
        ) : null}
      </small>
    </div>
  )
}

function TreeViews({ mine }: { mine: boolean }): React.JSX.Element {
  const { t } = useText()
  return (
    <div className="choices" role="group" aria-label={t('liveView')}>
      {([true, false] as const).map((isMine) => (
        <button
          key={String(isMine)}
          type="button"
          aria-pressed={isMine === mine}
          onClick={() => useTreeView.setState({ mine: isMine })}
        >
          {t(isMine ? 'liveMine' : 'liveTarget')}
        </button>
      ))}
    </div>
  )
}

/** Before the person let the app read the game: the way to it. After: which tree to see. */
function LiveControl({ mine }: { mine: boolean }): React.JSX.Element | null {
  const { t } = useText()
  const state = useLive((all) => all.state)
  const consent = useLiveConsent()
  if (!state) {
    return null
  }
  return state.on ? (
    <TreeViews mine={mine} />
  ) : (
    <button type="button" className="secondary" onClick={consent}>
      {t('liveTitle')}
    </button>
  )
}

/** The stage of the build, drawn from the game's data. */
function TargetTree(): React.JSX.Element {
  const text = useText()
  const { t } = text
  const path = usePath()
  // Of who the game follows, their own tree is the one to click on.
  const isByHand = usePlayed(({ game }) => game === null)
  const isElsewhere = usePlayed(({ game }) => game?.elsewhere === true)
  const taken = usePlayed(({ byHand }) => (path && byHand[path.owner]?.taken) || null)
  const next = path?.points?.next[0]?.id
  const giveBack = path?.points?.giveBack
  const now = path?.stage?.selection.treeIndex
  const mine = useMemo(
    () => (isByHand && taken ? { taken, now, next, giveBack } : null),
    [isByHand, taken, now, next, giveBack]
  )
  const { spec, scene, summary, main, before, jewels, goal, tipOf } = useShownTree(
    mine,
    path && !isElsewhere ? takenKnown(path) : null
  )
  const { phases, shown } = usePhases()
  // A guide may mark the finished tree from its first stage on: that is where it goes, not what fits.
  const most = spec?.treeVersion === path?.data?.version && shown ? phases.indexOf(shown) : -1
  const isSameTree = spec !== null && spec.treeVersion === path?.spec?.treeVersion
  const clicks = useTreeClicks(
    isByHand && isSameTree ? path : null,
    mine || !spec ? null : [...markedIds(spec)]
  )
  return scene && summary ? (
    <TreeAndNotes
      scene={scene}
      main={main}
      tipOf={tipOf}
      view={spec ? `${path?.owner ?? ''} ${spec.index}` : undefined}
      states={
        mine
          ? { on: t('liveLegendHas'), next: t('treeNext'), later: t('liveLegend') }
          : {
              on: t('inBuild'),
              ...(goal
                ? { next: t('treeNext'), later: t('treeMissing', { phase: phaseName(text, goal) }) }
                : {})
            }
      }
      {...clicks}
      wordsOf={(point) => t(point.marked ? 'pointInPhase' : 'pointNotInPhase')}
      notes={() => (
        <PhaseNotes
          summary={summary}
          fits={Math.min(summary.points, path?.points?.wholeAt[most] ?? summary.points)}
          jewels={jewels}
          main={main}
          since={before && phaseName(text, before)}
          has={
            mine &&
            (hasSets(spec) && path?.data && spec
              ? costOfIds(
                  path.data,
                  mine.taken.filter((id) => markedIds(spec).has(id)),
                  [placedIn(path.data, spec)]
                )
              : summary.points -
                scene.planned.filter(({ node }) => node.ascendancy === undefined).length)
          }
        />
      )}
    />
  ) : (
    <div className="tree-and-notes">
      <div className="tree-wait" role="status">
        {scene === undefined && spec ? <Ember moving /> : t(spec ? 'treeUnreadable' : 'noTree')}
      </div>
    </div>
  )
}

/** The tree tab: the person's own as the game tells it, or the build they walk to. */
export function BuildTreeScreen(): React.JSX.Element {
  const { t } = useText()
  const isOn = useLive(({ state }) => state?.on ?? false)
  const mine = useTreeView((state) => state.mine) && isOn
  return (
    <div className="tree-screen">
      {mine ? (
        <LiveTitle beside={<PathMark />}>
          <LiveControl mine />
        </LiveTitle>
      ) : (
        <ScreenTitle name={t('tree')} beside={<PathMark />}>
          <LiveControl mine={false} />
        </ScreenTitle>
      )}
      <PhaseStrip />
      {mine ? <LiveTreeAndNotes /> : <TargetTree />}
    </div>
  )
}

/** With no build there is still the person's own tree, when the game tells it. */
export function LoneTreeScreen(): React.JSX.Element {
  return (
    <div className="tree-screen">
      <LiveTitle />
      <LiveTreeAndNotes />
    </div>
  )
}
