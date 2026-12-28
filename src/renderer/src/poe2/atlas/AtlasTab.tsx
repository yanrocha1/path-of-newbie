import { useEffect, useMemo } from 'react'
import {
  atlasWithin,
  isAtlasPoint,
  planSteps,
  pointsUsed,
  type AtlasTree
} from '../../../../shared/poe2/atlas'
import { GameArtImage, useGameArt } from '../art/game-art/GameArtImage'
import { hasGameArt } from '../art/game-art/game-art'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Icon } from '../shell/Icon'
import { AtlasGameQuestion } from './AtlasGameQuestion'
import { AtlasMapScreen } from './AtlasMapScreen'
import { MainAtlasScreen } from './main/MainAtlasScreen'
import { AtlasAlikeOffer, AtlasTwinQuestion } from './AtlasOwnerRow'
import { useAtlasData } from './atlas-data'
import { useBuild } from '../build/current-build'
import { useHeldByOther } from './game-in-atlas'
import { showTree, useAtlasPlace } from './atlas-place'
import { useTreeProgress } from './atlas-progress'
import { pointsLeft } from './route-points'
import { treeName } from './route-words'
import { settleAtlas, useAtlasId } from './atlas-store'
import { isAtlasInDoubt } from './atlas-whose'

function TreeChoice(props: {
  tree: AtlasTree
  name: string
  isShown: boolean
  onChoose: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { tree, name, isShown, onChoose } = props
  const emblem = { kind: 'emblem', name: tree.icon ?? '' } as const
  useGameArt()
  const { placed, plan } = useTreeProgress(tree.id)
  const held = useHeldByOther(tree.id)
  const used = pointsUsed(
    tree,
    placed.filter((id) => isAtlasPoint(tree, id))
  )
  const left = pointsLeft(
    tree,
    planSteps(plan).map(({ point }) => point),
    [...placed, ...held]
  )
  return (
    <button type="button" aria-pressed={isShown} onClick={onChoose}>
      <span className="emblem">
        {hasGameArt(emblem) ? (
          <GameArtImage layers={[{ art: emblem }]} size={44} />
        ) : (
          <Icon name="atlas" size={26} />
        )}
      </span>
      <span>
        {name}
        {left > 0 ? (
          <small>{t(left === 1 ? 'atlasLeftOne' : 'atlasLeft', { n: left })}</small>
        ) : used > 0 ? (
          <small>{t(used === 1 ? 'pointCountOne' : 'pointCount', { n: used })}</small>
        ) : null}
      </span>
    </button>
  )
}

/** Each tree of the person's Atlas file. Hidden names are taken out here, before any drawing. */
export function AtlasTab(): React.JSX.Element {
  const { t } = useText()
  const atlas = useAtlasData((state) => state.atlas)
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const trees = useMemo(() => (atlas ? atlasWithin(atlas, spoilers) : []), [atlas, spoilers])
  const id = useAtlasId()
  // The first build to open the tab keeps what it found there.
  const build = useBuild((state) => state.build)
  useEffect(settleAtlas, [id, build])
  const chosen = useAtlasPlace((state) => state.tree)
  const tree = trees.find(({ id }) => id === chosen) ?? trees[0]
  if (!atlas || !tree) {
    return <div className="panel-empty" />
  }
  if (isAtlasInDoubt(id)) {
    return (
      <div className="screen">
        <AtlasTwinQuestion />
      </div>
    )
  }
  const above = (
    <>
      {trees.length > 1 ? (
        <div className="atlas-trees" role="group" aria-label={t('atlasTrees')}>
          {trees.map((one) => (
            <TreeChoice
              key={one.id}
              tree={one}
              name={treeName(t, trees, one)}
              isShown={one.id === tree.id}
              onChoose={() => showTree(one.id)}
            />
          ))}
        </div>
      ) : null}
      <AtlasAlikeOffer />
    </>
  )
  // Keyed: a point chosen or a draft begun means nothing in another tree or for another build.
  const key = `${tree.id} ${id}`
  return tree.kind === 'main' ? (
    <MainAtlasScreen key={key} tree={tree} atlas={atlas}>
      {above}
    </MainAtlasScreen>
  ) : (
    <AtlasMapScreen key={key} tree={tree} atlas={atlas}>
      {above}
      <AtlasGameQuestion />
    </AtlasMapScreen>
  )
}
