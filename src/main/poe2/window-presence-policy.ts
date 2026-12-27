// poe2: Orca's `runtime:syncWindowGraph` also accepts terminal panes, process ids, folders and project
// catalogs. Main needs one call before it lists any conversation, so ours may only say "the window is here".

const REFUSED = 'Blocked by Path of Newbie IPC policy: the window may only report that it is here'
const EMPTY_LISTS: readonly string[] = ['tabs', 'leaves', 'mobileSessionTabs']
const GENERATION = /^[A-Za-z0-9:._-]{1,100}$/

export type WindowPresence = {
  rendererGeneration: string
  tabs: []
  leaves: []
  mobileSessionTabs: []
}

/** Rebuilds the one accepted request; anything beside the window's id and three empty lists throws. */
export function onlyWindowPresence(args: readonly unknown[]): WindowPresence {
  const [graph] = args
  if (args.length !== 1 || !graph || typeof graph !== 'object' || Array.isArray(graph)) {
    throw new Error(REFUSED)
  }
  const { rendererGeneration, ...rest } = graph as Record<string, unknown>
  if (typeof rendererGeneration !== 'string' || !GENERATION.test(rendererGeneration)) {
    throw new Error(REFUSED)
  }
  const complete = EMPTY_LISTS.every((name) => name in rest)
  const nothingElse = Object.entries(rest).every(
    ([name, value]) => EMPTY_LISTS.includes(name) && Array.isArray(value) && value.length === 0
  )
  if (!complete || !nothingElse) {
    throw new Error(REFUSED)
  }
  return { rendererGeneration, tabs: [], leaves: [], mobileSessionTabs: [] }
}
