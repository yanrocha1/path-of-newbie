import { useMemo, useRef, useState } from 'react'
import { linkedPoints, planSteps, type AtlasPackage } from '../../../../../shared/poe2/atlas'
import type { AtlasTree } from '../../../../../shared/poe2/atlas'
import { useText } from '../../i18n/use-text'
import { MapRoom } from '../../map-room/MapRoom'
import { usePoe2Preferences } from '../../preferences/preferences-store'
import { IconButton } from '../../system/Button'
import { Progress } from '../../system/Numbers'
import { ScreenTitle } from '../../system/ScreenTitle'
import { emberOf } from '../../system/Titled'
import { AtlasBuildPanel, useBuildRoute } from '../AtlasBuildPanel'
import { AtlasChosenPoint } from '../AtlasChosenPoint'
import { AtlasPainting } from '../AtlasPainting'
import { AtlasDraftPanel } from '../AtlasDraftPanel'
import { toggledDraft, type AtlasDraft } from '../atlas-draft'
import { changeAtlas, editedPlan, undoAtlas } from '../atlas-progress'
import { pointsSaid, treeName } from '../route-words'
import { useAtlasWords } from '../use-atlas-words'
import { AskedOption } from './AskedOption'
import { AtlasMore } from './AtlasMore'
import { AtlasSide } from './AtlasSide'
import { MainMap, type MainMapControls } from './MainMap'
import { isWholeTree } from './mark-point'
import { useEscape } from '../../map-room/use-escape'
import { useMainAtlas, type MainAtlas } from './use-main-atlas'
import { useRouteMenu } from './use-route-menu'

type Making = { kind: 'draft'; draft: AtlasDraft } | { kind: 'build' } | null

/** Over the map: the next point, or how far this tree is when it has none. */
function RoomTitle(props: { atlas: MainAtlas; name: string; making: Making }): React.JSX.Element {
  const { t } = useText()
  const { pointTitle } = useAtlasWords()
  const { atlas, name, making } = props
  const { tree, next, numbers, total, done, plan } = atlas
  const number = numbers.get(next?.id ?? -1)
  const [above, title] = making
    ? [name, t(making.kind === 'draft' ? 'atlasDraftTitle' : 'atlasFromBuild')]
    : next
      ? [
          number === undefined ? t('liveNext') : t('atlasPointOf', { n: number, total }),
          pointTitle(next, number)
        ]
      : plan || isWholeTree(atlas)
        ? [name, t(isWholeTree(atlas) ? 'atlasMainDone' : 'atlasMainRouteDone')]
        : [pointsSaid(t, tree, done), name]
  const [first, last] = emberOf(title)
  return (
    <div lang={next?.name && !making ? tree.language : undefined}>
      <ScreenTitle above={above} title={first} ember={last ?? undefined} long overPicture />
    </div>
  )
}

/** One tree of the Atlas: its map is the screen, and beside it is what to do next. */
export function AtlasRoom(props: {
  tree: AtlasTree
  file: AtlasPackage
  /** The strip under the map: the other trees. */
  children?: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  const { tree, file } = props
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const map = useRef<MainMapControls>(null)
  const [openId, setOpenId] = useState<number | null>(null)
  const [making, setMaking] = useState<Making>(null)
  const [isMore, setMore] = useState(false)
  const atlas = useMainAtlas(tree)
  const { plan, placed, options, steps, next, done } = atlas
  const [before, setBefore] = useState(placed)
  if (before !== placed) {
    setBefore(placed)
    // Marked by the person or by the game: what comes now is the next one.
    if (openId !== null && placed.includes(openId) && !before.includes(openId)) {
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
  const name = treeName(t, file.trees, tree)
  // Where the file does not tell how many the tree has, the route of the main one does.
  const isByRoute = tree.pointsUnknown === true && tree.kind === 'main' && atlas.total > 0
  const of = isByRoute ? atlas.total : tree.pointsUnknown ? null : tree.points
  const had = isByRoute ? [...numbers.keys()].filter((id) => placed.includes(id)).length : done
  const stop = (): void => setMaking(null)
  // The next point has its place without being opened.
  const show = (id: number): void => setOpenId(id === next?.id && !making ? null : id)
  const openPoint = (id: number): void => {
    setMore(false)
    show(id)
    map.current?.center(id)
  }
  const goNext = (): void => {
    setMore(false)
    setOpenId(null)
    map.current?.center(next?.id ?? -1)
  }
  useEscape(making !== null, stop)
  useEscape(openId !== null, () => setOpenId(null))
  useEscape(isMore, () => setMore(false))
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
    onOpen: openPoint,
    onNext: goNext
  })
  return (
    <MapRoom
      tallFoot
      picture={<AtlasPainting />}
      words={
        <>
          <RoomTitle atlas={atlas} name={name} making={making} />
          {making ? null : (
            <div className="mr-line">
              <IconButton
                raised
                symbol="dots"
                name={t('atlasMore')}
                aria-expanded={isMore}
                onClick={() => setMore(!isMore)}
              />
              {atlas.canUndo ? (
                <IconButton
                  raised
                  symbol="undo"
                  name={t('undo')}
                  onClick={() => undoAtlas(tree.id)}
                />
              ) : null}
            </div>
          )}
        </>
      }
      map={
        <MainMap
          tree={tree}
          scene={scene}
          numbers={numbers}
          nextId={next?.id}
          openId={openId}
          onPress={(id) => {
            setMore(false)
            if (id === openId && !making) {
              setOpenId(null)
            } else {
              show(id)
            }
            if (draft) {
              setDraft(toggledDraft(tree, draft, id, placed))
            }
          }}
          onNext={goNext}
          label={t('atlasMapLabel', { n: done })}
          controls={map}
        />
      }
      side={
        <AtlasSide
          atlas={atlas}
          file={file}
          openId={openId}
          onNext={goNext}
          onOpen={openPoint}
          onSpot={(id) => map.current?.spot(id)}
          onMore={() => setMore(true)}
          copied={copied}
          more={
            isMore ? (
              <AtlasMore
                atlas={atlas}
                file={file}
                entries={entries}
                onDone={() => setMore(false)}
              />
            ) : null
          }
          making={
            making === null ? null : (
              <>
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
                  number={numbers.get(openId ?? -1)}
                />
              </>
            )
          }
        />
      }
      sideFoot={
        making ? null : (
          <>
            <AskedOption atlas={atlas} onOpen={openPoint} />
            {of === null ? (
              <p className="ar-had">
                <b>{pointsSaid(t, tree, done)}</b>
                <span>{name}</span>
              </p>
            ) : (
              <Progress
                done={t('atlasCount', { n: had, total: of })}
                missing={tree.kind === 'main' ? t('atlasMainTreeFull') : name}
                value={had}
                of={of}
              />
            )}
          </>
        )
      }
      foot={props.children}
    />
  )
}
