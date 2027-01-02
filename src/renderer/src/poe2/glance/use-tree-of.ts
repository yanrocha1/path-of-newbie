import { useEffect, useState } from 'react'
import type { Poe2TreeVersion } from '../../../../shared/poe2/build'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'

export const readTree = (version: Poe2TreeVersion): Promise<Poe2CompactTree | null> =>
  globalThis.poe2Glance.tree(version)

/** Undefined while it is read, null when the app does not have it. */
export function useTreeOf(version: Poe2TreeVersion | null): Poe2CompactTree | null | undefined {
  const [read, setRead] = useState<{ version: string; tree: Poe2CompactTree | null } | null>(null)
  useEffect(() => {
    if (!version) {
      return
    }
    let gone = false
    const keep = (tree: Poe2CompactTree | null): void => {
      if (!gone) {
        setRead({ version, tree })
      }
    }
    readTree(version).then(keep, () => keep(null))
    return () => {
      gone = true
    }
  }, [version])
  return read?.version === version ? read?.tree : undefined
}
