import { contentKey } from '../build/same-build'
import type { ReadBuild } from '../build/build-files'
import type { Poe2BuildStore } from '../build/build-store'

/** The kept build that is this very file: it has its own marks, and a second one would only confuse. */
export async function keptAs(
  store: Pick<Poe2BuildStore, 'listKept' | 'openKept'>,
  { xml }: ReadBuild
): Promise<string | null> {
  const key = contentKey(xml)
  for (const { id } of await store.listKept()) {
    const saved = await store.openKept(id)
    if (saved?.xml && contentKey(saved.xml) === key) {
      return id
    }
  }
  return null
}
