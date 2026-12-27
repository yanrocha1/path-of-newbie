/** The person says only how many points they have. More of them are the next ones of the way; fewer
 *  are the first ones of it, so that what is left still hangs together. */
export function withCount(
  count: number,
  way: {
    readonly taken: readonly number[]
    /** The points of the stage from the class's beginning on, and those still to take. */
    readonly fromStart: readonly number[]
    readonly next: readonly number[]
    readonly isAscendancy: (id: number) => boolean
  }
): readonly number[] {
  const { taken, fromStart, next, isAscendancy } = way
  const inner = taken.filter(isAscendancy)
  const own = taken.filter((id) => !isAscendancy(id))
  if (count >= own.length) {
    return [...own, ...next.slice(0, count - own.length), ...inner]
  }
  const has = new Set(own)
  const known = new Set(fromStart)
  const inOrder = [...fromStart.filter((id) => has.has(id)), ...own.filter((id) => !known.has(id))]
  return [...inOrder.slice(0, count), ...inner]
}
