import { useBuild } from '../build/current-build'
import { useKeptBuilds } from '../build/kept-builds'
import { useShellPlace } from '../shell/shell-place'
import { EMPTY, useBring, type Talk } from './bring-state'
import type { DraftPart } from './parts-draft'

/** The talk without what was of the builds that are gone; null when nothing else was in it. */
function without(talk: Talk, gone: ReadonlySet<string>): Talk | null {
  const behind = talk.behind && without(talk.behind, gone)
  const isHere = ({ from }: DraftPart): boolean => from === null || !gone.has(from)
  const { into, changed, tray } = talk
  if (into !== null && gone.has(into)) {
    return tray.length === 0
      ? behind
      : {
          ...talk,
          into: null,
          drop: [],
          draft: [],
          groups: [],
          changed: null,
          wait: 'guide',
          behind
        }
  }
  const draft = talk.draft.filter(isHere)
  return {
    ...talk,
    draft,
    drop: talk.drop.filter((id) => !gone.has(id)),
    // The question may have been about one of those.
    wait: draft.length < talk.draft.length ? 'order' : talk.wait,
    changed:
      changed && !(changed.of !== null && gone.has(changed.of))
        ? { ...changed, draft: changed.draft.filter(isHere) }
        : null,
    behind
  }
}

/** A build the person erased has no phases to change. */
export const watchGone = (): (() => void) =>
  useKeptBuilds.subscribe(({ kept }, { kept: before }) => {
    const gone = new Set(
      before.map(({ id }) => id).filter((id) => !kept.some((one) => one.id === id))
    )
    // Joining builds takes the ones that were joined out of the list by itself.
    if (gone.size > 0 && useBring.getState().open && !useBuild.getState().reading) {
      const { written: _w, asking: _a, askedAlone: _l, ...talk } = useBring.getState()
      const { bringing } = useShellPlace.getState()
      useBring.setState(without(talk, gone) ?? { ...EMPTY, open: bringing })
    }
  })
