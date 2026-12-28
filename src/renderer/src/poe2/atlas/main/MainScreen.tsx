import { useMemo, useRef, useState } from 'react'
import { linkedPoints, planSteps, type AtlasPackage } from '../../../../../shared/poe2/atlas'
import type { AtlasTree } from '../../../../../shared/poe2/atlas'
import { useText } from '../../i18n/use-text'
import { usePoe2Preferences } from '../../preferences/preferences-store'
import { AtlasBuildPanel, useBuildRoute } from '../AtlasBuildPanel'
import { AtlasChosenPoint } from '../AtlasChosenPoint'
import { AtlasDraftPanel } from '../AtlasDraftPanel'
import { toggledDraft, type AtlasDraft } from '../atlas-draft'
import { changeAtlas, editedPlan } from '../atlas-progress'
import { MainGuide } from './MainGuide'
import { MainMap, type MainMapControls } from './MainMap'
import { useEscape } from './use-escape'
import { useMainAtlas } from './use-main-atlas'
import { useRouteMenu } from './use-route-menu'

type Making = { kind: 'draft'; draft: AtlasDraft } | { kind: 'build' } | null

/** The whole main tree in one map, and beside it what to do next. */
export function MainScreen({ tree, file }: { tree: AtlasTree; file: AtlasPackage }) {
  const { t } = useText()
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const map = useRef<MainMapControls>(null)
  const [openId, setOpenId] = useState<number | null>(null)
  const [making, setMaking] = useState<Making>(null)
  const atlas = useMainAtlas(tree)
  const { plan, placed, options, parts, steps, next, done } = atlas
  const [had, setHad] = useState(placed)
  if (had !== placed) {
    setHad(placed)
    // Marked by the person or by the game: what comes now is the next one.
    if (openId !== null && placed.includes(openId) && !had.includes(openId)) {
      setOpenId(null)
    }
  }
  const isAsking = making?.kind === 'build'
  const built = useBuildRoute(tree, file.segments, { placed, options }, isAsking)
  const draft = making?.kind === 'draft' ? making.draft : null
  const drawn = useMemo(
    () =>
      draft?.steps ??
      (isAsking ? planSteps(built?.plan ?? null).map(({ point }) => point) : undefined),
    [draft?.steps, isAsking, built?.plan]
  )
  const { scene, numbers } = useMainAtlas(tree, drawn)
  const stop = (): void => setMaking(null)
  // The next point has its card without being opened.
  const show = (id: number): void => setOpenId(id === next?.id && !making ? null : id)
  const openPoint = (id: number): void => {
    show(id)
    map.current?.center(id)
  }
  useEscape(making !== null, stop)
  useEscape(openId !== null, () => setOpenId(null))
  const setDraft = (made: AtlasDraft): void => setMaking({ kind: 'draft', draft: made })
  const save = (made: typeof plan, more?: { passed: readonly number[] }): void => {
    changeAtlas(tree.id, { plan: made, ...more })
    stop()
  }
  const { entries, copied } = useRouteMenu({
    atlas,
    file,
    onDraw: () => {
      const ids = steps.map(({ point }) => point)
      setOpenId(null)
      setDraft({ name: null, steps: linkedPoints(tree, ids, placed) })
    },
    onBuild: () => setMaking({ kind: 'build' }),
    onOpen: openPoint
  })
  return (
    <div className="main-body">
      <MainMap
        scene={scene}
        nextId={next?.id}
        openId={openId}
        onPress={(id) => {
          if (id === openId && !making) {
            setOpenId(null)
          } else {
            show(id)
          }
          if (draft) {
            setDraft(toggledDraft(tree, draft, id, placed))
          }
        }}
        onNext={() => setOpenId(null)}
        label={t('atlasMapLabel', { n: done })}
        controls={map}
      />
      <MainGuide
        atlas={atlas}
        openId={openId}
        onClose={() => setOpenId(null)}
        onOpen={openPoint}
        entries={entries}
        copied={copied}
        making={
          making === null ? null : (
            <div className="tree-notes atlas-notes">
              {draft ? (
                <AtlasDraftPanel
                  tree={tree}
                  draft={draft}
                  planName={plan?.name}
                  placed={placed}
                  onChange={setDraft}
                  onSave={(made) => save(editedPlan(tree.id, plan, made, spoilers))}
                  onCancel={stop}
                />
              ) : (
                <AtlasBuildPanel
                  tree={tree}
                  segments={file.segments}
                  made={built}
                  onUse={(made) => save(made, { passed: [] })}
                  onCancel={stop}
                />
              )}
              <AtlasChosenPoint
                tree={tree}
                node={tree.nodes[String(openId)]}
                parts={parts}
                numbers={numbers}
                making
              />
            </div>
          )
        }
      />
    </div>
  )
}
