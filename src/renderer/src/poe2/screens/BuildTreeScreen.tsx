import { PathMark } from '../paths/PathMark'
import { useMemo } from 'react'
import { PhaseStrip, phaseName, usePhases } from '../build/PhaseStrip'
import { useTipPiece } from '../game-tip/use-tip-anchor'
import { useText } from '../i18n/use-text'
import { useLiveConsent } from '../live/LiveConsent'
import { useLive } from '../live/live-store'
import { useDialog } from '../shell/dialog'
import { MapRoom } from '../map-room/MapRoom'
import { Button } from '../system/Button'
import { Choice } from '../system/Choice'
import { Moment } from '../system/Rows'
import { ScreenTitle } from '../system/ScreenTitle'
import { nameOf } from '../tree/draw-names'
import type { MainPoints } from '../tree/main-points'
import { TreeRoom } from '../tree/TreeRoom'
import type { TreeSummary } from '../tree/tree-summary'
import { costOfIds } from '../../../../shared/poe2/live/set-path'
import { hasSets, placedIn } from '../../../../shared/poe2/live/weapon-sets'
import { markedIds } from '../tree/tree-scene'
import { useTreeView } from '../tree/tree-view'
import { useShownTree, type TreeJewels } from '../tree/use-shown-tree'
import { useLive as usePlayed } from '../playing/live-character'
import { usePath } from '../playing/path-of-build'
import { takenKnown } from '../playing/tree-of-path'
import { LiveTreeRoom, SetWords, thenOf, TreeCount } from './LiveTree'
import { useTreeClicks } from './use-tree-clicks'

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
              <Button kind="word" onClick={jewels.open}>
                {jewels.title}
              </Button>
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

/** Before the person let the app read the game: the way to it. After: which tree to see. */
function LiveControl({ mine }: { mine: boolean }): React.JSX.Element | null {
  const { t } = useText()
  const state = useLive((all) => all.state)
  const consent = useLiveConsent()
  if (!state) {
    return null
  }
  return state.on ? (
    <Choice
      label={t('liveView')}
      options={[
        { value: 'mine', name: t('treeYou') },
        { value: 'target', name: t('treeTarget') }
      ]}
      value={mine ? 'mine' : 'target'}
      onChange={(value) => useTreeView.setState({ mine: value === 'mine' })}
    />
  ) : (
    <Button onClick={consent}>{t('liveTitle')}</Button>
  )
}

/** The stage of the build, drawn from the game's data. */
function TargetTree({ control }: { control: React.ReactNode }): React.JSX.Element {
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
  if (!scene || !summary) {
    const isComing = scene === undefined && spec !== null
    return (
      <MapRoom
        words={
          <>
            <ScreenTitle above={t('treeTarget')} title={t('treeOwn')} ember={t('treeOwnTree')} />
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
              kind={isComing ? 'waiting' : spec ? 'failed' : 'empty'}
              title={t(isComing ? 'treeOpening' : spec ? 'treeUnreadable' : 'noTree')}
            />
          </div>
        }
      />
    )
  }
  const fits = Math.min(summary.points, path?.points?.wholeAt[most] ?? summary.points)
  const has =
    mine &&
    (hasSets(spec) && path?.data && spec
      ? costOfIds(
          path.data,
          mine.taken.filter((id) => markedIds(spec).has(id)),
          [placedIn(path.data, spec)]
        )
      : summary.points - scene.planned.filter(({ node }) => node.ascendancy === undefined).length)
  const nextPoint = mine ? (scene.byId.get(next ?? -1) ?? null) : null
  const step = path?.sets?.steps[0]
  const also = step?.put[1]
  const alsoPoint = also && scene.byId.get(also.id)
  const missing = has === null ? 0 : Math.max(0, fits - has)
  const notes = (
    <PhaseNotes
      summary={summary}
      fits={fits}
      jewels={jewels}
      main={main}
      since={before && phaseName(text, before)}
      has={has}
    />
  )
  return (
    <TreeRoom
      scene={scene}
      main={main}
      tipOf={tipOf}
      view={spec ? `${path?.owner ?? ''} ${spec.index}` : undefined}
      title={
        <>
          {missing > 0 && has !== null ? (
            <ScreenTitle
              above={t(has === 1 ? 'treeYoursOne' : 'treeYours', { n: has })}
              title={t(missing === 1 ? 'treeMissesOne' : 'treeMisses')}
              ember={String(missing)}
            >
              {shown ? <p>{t('treeForPhase', { phase: phaseName(text, shown) })}</p> : null}
            </ScreenTitle>
          ) : (
            <ScreenTitle
              above={t('treeTarget')}
              title={String(fits)}
              ember={t(fits === 1 ? 'pointsMarkedOne' : 'pointsMarked')}
            />
          )}
          <PhaseStrip />
        </>
      }
      control={
        <>
          {control}
          <PathMark />
        </>
      }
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
      keys={
        mine
          ? {
              on: t('treeKeyOwn'),
              later: t('treeKeyMissing'),
              ...(nextPoint ? { next: t('treeKeyNext') } : {})
            }
          : {
              on: t('inBuild'),
              ...(goal ? { later: t('treeMissing', { phase: phaseName(text, goal) }) } : {})
            }
      }
      {...clicks}
      wordsOf={(point) => t(point.marked ? 'pointInPhase' : 'pointNotInPhase')}
      next={
        nextPoint && {
          point: nextPoint,
          words: (
            <SetWords
              step={
                step && {
                  set: step.put[0]?.set ?? 0,
                  ...(alsoPoint &&
                    also.set !== 0 && { also: { name: nameOf(alsoPoint), set: also.set } }),
                  ...(step.points === 0 && { isPaid: true })
                }
              }
            />
          )
        }
      }
      then={thenOf(scene, nextPoint ?? undefined, path)}
      notes={notes}
      more={nextPoint ? notes : null}
      foot={has === null ? null : <TreeCount count={has} left={missing} path={path} />}
    />
  )
}

/** The tree tab: the person's own as the game tells it, or the build they walk to. */
export function BuildTreeScreen(): React.JSX.Element {
  const isOn = useLive(({ state }) => state?.on ?? false)
  const mine = useTreeView((state) => state.mine) && isOn
  const control = <LiveControl mine={mine} />
  return mine ? <LiveTreeRoom control={control} /> : <TargetTree control={control} />
}

/** With no build there is still the person's own tree, when the game tells it. */
export function LoneTreeScreen(): React.JSX.Element {
  return <LiveTreeRoom />
}
