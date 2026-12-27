import { useMemo } from 'react'
import { useBuild } from '../build/current-build'
import { atlasOwner } from './atlas-owner'
import { useAtlasId, useAtlasStore, useOtherNames } from './atlas-store'
import { alikeAtlases, othersAlike, own, resolveAtlas } from './atlas-whose'

/** The Atlases the build on the screen may be the owner of, while only the person can say. */
export function useAtlasTwins(): readonly string[] {
  const build = useBuild((state) => state.build)
  const store = useAtlasStore()
  const others = useOtherNames()
  return useMemo(
    () => resolveAtlas(store, build && atlasOwner(build), others).twins,
    [store, build, others]
  )
}

/** Whether the build on the screen went on with this Atlas only for being alike. */
export function useIsAtlasGuessed(): boolean {
  const build = useBuild((state) => state.build)
  return useAtlasStore((state) => {
    const [name] = build ? atlasOwner(build).exact : []
    return name !== undefined && own(state.guessed, name) !== undefined
  })
}

/** The others alike, for when the one it went on with is not the right one. */
export function useOthersAlike(): readonly string[] {
  const build = useBuild((state) => state.build)
  const id = useAtlasId()
  const store = useAtlasStore()
  return useMemo(() => {
    const owner = build && atlasOwner(build)
    return owner ? othersAlike(store, owner, id) : []
  }, [store, build, id])
}

/** What an empty Atlas is offered instead: this build's file can only have another name. */
export function useAlikeAtlases(): readonly string[] {
  const build = useBuild((state) => state.build)
  const store = useAtlasStore()
  const others = useOtherNames()
  return useMemo(
    () => alikeAtlases(store, build && atlasOwner(build), others),
    [store, build, others]
  )
}
