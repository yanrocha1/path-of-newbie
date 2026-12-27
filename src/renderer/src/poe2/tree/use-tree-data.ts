import { useEffect, useState } from 'react'
import type { Poe2TreeVersion } from '../../../../shared/poe2/build'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'

const kept = new Map<Poe2TreeVersion, Promise<Poe2CompactTree | null>>()

/** Read once per version. */
export function treeOf(version: Poe2TreeVersion): Promise<Poe2CompactTree | null> {
  const known = kept.get(version)
  if (known) {
    return known
  }
  const asked = window.api.poe2Engine.getTreeData(version).catch((error: unknown) => {
    console.error('[poe2] the tree was not read', error)
    return null
  })
  kept.set(version, asked)
  void asked.then((tree) => {
    if (!tree) {
      // Asked again the next time the screen opens.
      kept.delete(version)
    }
  })
  return asked
}

/** The game's points for one version: undefined while they are read, null when they cannot be. */
export function useTreeData(version: Poe2TreeVersion | null): Poe2CompactTree | null | undefined {
  const [read, setRead] = useState<{ version: string; tree: Poe2CompactTree | null } | null>(null)
  useEffect(() => {
    let active = true
    if (version) {
      void treeOf(version).then((tree) => active && setRead({ version, tree }))
    }
    return () => {
      active = false
    }
  }, [version])
  return version === null ? null : read?.version === version ? read.tree : undefined
}
