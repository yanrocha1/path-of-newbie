import { useEffect, useMemo } from 'react'
import { atlasWithin } from '../../../../shared/poe2/atlas'
import { useBuild } from '../build/current-build'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { MASTERS } from '../../../../shared/poe2/atlas-masters/atlas-masters'
import { useAtlasData } from './atlas-data'
import { useAtlasPlace } from './atlas-place'
import { settleAtlas, useAtlasId } from './atlas-store'
import { AtlasTrees } from './AtlasTrees'
import { AtlasRoom } from './main/AtlasRoom'
import { MastersRoom } from './masters/MastersRoom'

/** Each tree of the person's Atlas file. Hidden names are taken out here, before any drawing. */
export function AtlasTab(): React.JSX.Element {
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
  if (chosen === MASTERS) {
    return (
      <MastersRoom key={id}>
        <AtlasTrees trees={trees} shown={MASTERS} />
      </MastersRoom>
    )
  }
  return (
    // Keyed: a point chosen or a draft begun means nothing in another tree or for another build.
    <AtlasRoom key={`${tree.id} ${id}`} tree={tree} file={atlas}>
      <AtlasTrees trees={trees} shown={tree.id} />
    </AtlasRoom>
  )
}
