import { useEffect, useState } from 'react'
import type { Poe2TreeVersion } from '../../../../shared/poe2/build'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'

type Read = Promise<Poe2CompactTree | null>
const reading = new Map<Poe2TreeVersion, Read>()

/** Asked for by the points and by their drawings at once: one copy of it is enough in a window. */
export function readTree(version: Poe2TreeVersion): Read {
  const read =
    reading.get(version) ??
    globalThis.poe2Glance.tree(version).finally(() => reading.delete(version))
  reading.set(version, read)
  return read
}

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
