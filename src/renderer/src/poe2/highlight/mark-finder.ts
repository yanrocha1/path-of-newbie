import {
  findBuildTarget,
  findMarkTarget,
  type MarkFinder
} from '../../../../shared/poe2/highlight-targets'
import { useMemo } from 'react'
import { useBuild } from '../build/current-build'
import { usePoe2Preferences } from '../preferences/preferences-store'

const findNothing: MarkFinder = () => null

/** Finds only pieces of whoever is on the screen; with nobody there is nothing to point at. */
export function useMarkFinder(): MarkFinder {
  const source = usePoe2Preferences((state) => state.character)
  const pieces = useBuild((state) => state.told?.pieces)
  return useMemo(() => {
    if (source === 'example') {
      return findMarkTarget
    }
    return source === 'build' && pieces ? findBuildTarget(pieces) : findNothing
  }, [source, pieces])
}
