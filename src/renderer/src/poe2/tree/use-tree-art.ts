import { useEffect, useState } from 'react'
import type { Poe2TreeVersion } from '../../../../shared/poe2/build'
import { ART_VERSION, artForOlderTree, loadTreeArt, type TreeArt } from '../art/game-art/tree-art'
import { treeOf } from './use-tree-data'

type ReadTree = typeof treeOf

async function artOf(version: Poe2TreeVersion, read: ReadTree): Promise<TreeArt | null> {
  const art = await loadTreeArt()
  if (version === ART_VERSION) {
    return art
  }
  const [older, now] = await Promise.all([read(version), read(ART_VERSION)])
  return older && now ? artForOlderTree(art, older, now) : null
}

/** The drawings for one version's points; null while they are read, and the tree shows without.
 *  `readTree`: where another window than the app's gets the points; always the same function. */
export function useTreeArt(
  version: Poe2TreeVersion | null,
  readTree: ReadTree = treeOf
): TreeArt | null {
  const [read, setRead] = useState<{ version: string; art: TreeArt | null } | null>(null)
  useEffect(() => {
    let active = true
    if (version) {
      artOf(version, readTree).then(
        (art) => active && setRead({ version, art }),
        (error: unknown) => console.error("[poe2] the tree's drawings were not read", error)
      )
    }
    return () => {
      active = false
    }
  }, [version, readTree])
  return read && read.version === version ? read.art : null
}
