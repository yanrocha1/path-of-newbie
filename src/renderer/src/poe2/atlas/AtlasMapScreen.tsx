import { useMemo, useRef, useState } from 'react'
import {
  isAtlasPoint,
  linkedPoints,
  planPartsWithin,
  planSteps,
  pointsUsed,
  stepsLeft,
  type AtlasPackage,
  type AtlasTree
} from '../../../../shared/poe2/atlas'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { RuledTitle } from '../screens/Panel'
import { ScreenTitle } from '../screens/screen-parts'
import { TreeMap, type TreeMapControls } from '../tree/TreeMap'
import { AtlasBuildPanel, useBuildRoute } from './AtlasBuildPanel'
import { AtlasChosenPoint } from './AtlasChosenPoint'
import { AtlasDraftPanel } from './AtlasDraftPanel'
import { AtlasOwnerRow } from './AtlasOwnerRow'
import { AtlasPlanPanel } from './AtlasPlanPanel'
import { RouteChoice } from './RouteChoice'
import { TreeRoute } from './TreeRoute'
import { AtlasSearch } from './AtlasSearch'
import { changeAtlas, editedPlan, useTreeProgress, type AtlasProgress } from './atlas-progress'
import { toldByGame } from './atlas-from-game'
import { useHeldByOther } from './game-in-atlas'
import { toggledDraft, type AtlasDraft } from './atlas-draft'
import { buildAtlasScene } from './atlas-scene'
import { pointNumbers } from './route-points'
import { useAtlasWords } from './use-atlas-words'
import { noteLossSeen, useAtlasStore } from './atlas-store'
import '../styles/poe2-panels.css'
import '../styles/poe2-atlas.css'

/** What the panel is for now: following a plan, drawing one, or asking about the build. */
type Making = { kind: 'draft'; draft: AtlasDraft } | { kind: 'build' } | null

function MyAtlas({ tree, placed }: { tree: AtlasTree; placed: readonly number[] }) {
  const { t } = useText()
  const saved = useAtlasStore((state) => state.saved)
  const isNewLoss = useAtlasStore((state) => state.hasDamaged && state.lossSeen !== true)
  return (
    <>
      <RuledTitle>{t('atlasPlaced')}</RuledTitle>
      <div className="count">
        <strong>{pointsUsed(tree, placed)}</strong>{' '}
        {tree.pointsUnknown ? t('atlasPlacedUnknown') : t('atlasOfPoints', { total: tree.points })}
      </div>
      {isNewLoss ? (
        <div role="alert">
          <p className="loss">{t('atlasDamaged')}</p>
          <button type="button" className="action" onClick={noteLossSeen}>
            {t('atlasDamagedSeen')}
          </button>
        </div>
      ) : null}
      {saved ? null : (
        <p className="loss" role="alert">
          {t('atlasNotSaved')}
        </p>
      )}
      {placed.length > 0 ? (
        <button
          type="button"
          className="quiet"
          onClick={() => changeAtlas(tree.id, { placed: [], options: {}, passed: [] })}
        >
          {t('atlasRestart')}
        </button>
      ) : null}
    </>
  )
}

/** One tree with the person's points and plan. Hidden names are not in `tree` at all. */
export function AtlasMapScreen(props: {
  tree: AtlasTree
  /** Only for its routes and stretches, whose texts are cut before they show. */
  atlas: AtlasPackage
  children?: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  const { pointTitle, effectLines } = useAtlasWords()
  const { tree, atlas } = props
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const state = useTreeProgress(tree.id)
  const { placed: marked, plan, options, passed } = state
  const held = useHeldByOther(tree.id)
  const map = useRef<TreeMapControls>(null)
  const [chosenId, setChosenId] = useState<number | null>(null)
  const [making, setMaking] = useState<Making>(null)

  // Another version of the game may not have every point that was marked.
  const placed = useMemo(() => marked.filter((id) => isAtlasPoint(tree, id)), [tree, marked])
  const parts = useMemo(() => planPartsWithin(plan, spoilers), [plan, spoilers])
  const steps = useMemo(
    () =>
      planSteps(plan)
        .map(({ point }) => point)
        .filter((id) => isAtlasPoint(tree, id)),
    [tree, plan]
  )
  const left = useMemo(
    () => stepsLeft(tree, planSteps(plan), { placed, options, told: toldByGame(state), held }),
    [tree, plan, placed, options, state, held]
  )
  const progress: AtlasProgress = { placed, plan, options, passed }

  const draft = making?.kind === 'draft' ? making.draft : null
  const draftSteps = draft?.steps
  const choosing = making?.kind === 'build'
  const built = useBuildRoute(tree, atlas.segments, progress, choosing)
  const buildPlan = built?.plan ?? null
  const numbers = useMemo(() => pointNumbers(tree, draftSteps ?? steps), [tree, draftSteps, steps])
  const scene = useMemo(() => {
    if (draftSteps) {
      return buildAtlasScene(tree, placed, draftSteps, 0)
    }
    if (choosing) {
      const made = planSteps(buildPlan).map(({ point }) => point)
      return buildAtlasScene(tree, placed, made, 0)
    }
    return buildAtlasScene(tree, placed, left, 1, numbers)
  }, [tree, placed, left, numbers, draftSteps, choosing, buildPlan])
  const chosen = chosenId === null ? undefined : scene.byId.get(chosenId)
  const openPoint = (id: number): void => {
    setChosenId(id)
    const point = scene.byId.get(id)
    if (point) {
      map.current?.center(point)
    }
  }
  const setDraft = (next: AtlasDraft): void => setMaking({ kind: 'draft', draft: next })
  const stop = (): void => setMaking(null)
  return (
    <div className="tree-screen">
      <ScreenTitle name={t('atlas')}>
        <AtlasOwnerRow />
      </ScreenTitle>
      {props.children}
      <div className="tree-and-notes">
        <div className="atlas-map">
          <TreeMap
            scene={scene}
            view={`atlas-${tree.id}`}
            chosen={chosen ?? null}
            onChoose={({ node }) => {
              setChosenId(node.id)
              if (draft) {
                setDraft(toggledDraft(tree, draft, node.id, placed))
              }
            }}
            controls={map}
            label={t('atlasMapLabel', { n: pointsUsed(tree, placed) })}
            tipOf={({ node }) => {
              const point = tree.nodes[String(node.id)]
              return point
                ? {
                    kind: 'words',
                    title: pointTitle(point, numbers.get(node.id)),
                    lines: [
                      ...effectLines(point),
                      ...(numbers.has(node.id)
                        ? [t('atlasInPlan', { n: numbers.get(node.id) ?? 0 })]
                        : [])
                    ],
                    ...(point.name ? { lang: tree.language } : {})
                  }
                : null
            }}
            states={{
              on: t('legendPlaced'),
              ...(making ? {} : { next: t('atlasLegendNext') }),
              later: t('atlasLegendPlan')
            }}
          />
          {making ? null : tree.kind === 'main' ? (
            <RouteChoice atlas={atlas} />
          ) : (
            <TreeRoute tree={tree} atlas={atlas} />
          )}
        </div>
        <section className="tree-notes atlas-notes">
          {draft ? (
            <AtlasDraftPanel
              tree={tree}
              draft={draft}
              planName={plan?.name}
              placed={placed}
              onChange={setDraft}
              onSave={(made) => {
                changeAtlas(tree.id, { plan: editedPlan(tree.id, plan, made, spoilers) })
                stop()
              }}
              onCancel={stop}
            />
          ) : choosing ? (
            <AtlasBuildPanel
              tree={tree}
              segments={atlas.segments}
              made={built}
              onUse={(made) => {
                changeAtlas(tree.id, { plan: made, passed: [] })
                stop()
              }}
              onCancel={stop}
            />
          ) : (
            <AtlasPlanPanel
              tree={tree}
              atlas={atlas}
              progress={progress}
              parts={parts}
              steps={steps}
              numbers={numbers}
              left={left}
              onOpen={openPoint}
              onDraft={() => setDraft({ name: null, steps: linkedPoints(tree, steps, placed) })}
              onBuild={() => setMaking({ kind: 'build' })}
            />
          )}
          <AtlasChosenPoint
            tree={tree}
            node={chosen?.node ? tree.nodes[String(chosen.node.id)] : undefined}
            parts={parts}
            numbers={numbers}
            making={making !== null}
          />
          {making ? null : <MyAtlas tree={tree} placed={placed} />}
          <AtlasSearch tree={tree} chosenId={chosenId} onOpen={openPoint} />
        </section>
      </div>
    </div>
  )
}
