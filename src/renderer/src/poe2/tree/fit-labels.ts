/** Rows of each group where the page rolls anyway: enough to know it, not a wall. */
const FREE_ROWS = 3

export type LabelSizes = {
  /** The room there is; no height means that the page rolls. */
  width: number
  height: number | null
  /** The name of a group, with the space under it. */
  title: number
  row: number
  gap: number
  between: number
  /** The button that opens the rest. */
  more: number
}

/** The widths of a group: of its name, and of each of its labels. */
export type LabelGroup = { name: number; labels: readonly number[] }

export type LabelFit = {
  /** How many of the group show. */
  shown: number
  /** It shares its line with the group beside it. */
  paired: boolean
}

/** How many labels go in so many rows, with room for the button when some stay out. */
function labelsIn(
  labels: readonly number[],
  rows: number,
  { width, gap, more }: LabelSizes
): number {
  const fits = (items: readonly number[]): boolean => {
    let row = 1
    let used = 0
    for (const item of items) {
      const next = used === 0 ? item : used + gap + item
      row += next > width && used > 0 ? 1 : 0
      used = next > width ? item : next
    }
    return row <= rows
  }
  if (fits(labels)) {
    return labels.length
  }
  let shown = labels.length - 1
  while (shown > 1 && !fits([...labels.slice(0, shown), more])) {
    shown -= 1
  }
  return shown
}

/** Shares the height of the column: a row for each group, then one more at a time from the first
 *  group on. Neighbours of one label share a line when that lets others show more; when not even a
 *  row each fits, any two that are narrow enough do. */
export function fitLabels(groups: readonly LabelGroup[], sizes: LabelSizes): readonly LabelFit[] {
  const { width, height, title, row, gap, between, more } = sizes
  if (height === null) {
    return groups.map(({ labels }) => ({
      shown: labelsIn(labels, FREE_ROWS, sizes),
      paired: false
    }))
  }
  const states = groups.map((group) => ({ ...group, rows: 1, paired: false }))
  const shownIn = ({ labels, rows, paired }: (typeof states)[number]): number =>
    paired ? 1 : labelsIn(labels, rows, sizes)
  const hides = (group: (typeof states)[number]): boolean => shownIn(group) < group.labels.length
  const narrowest = ({ name, labels }: LabelGroup): number =>
    // Two in a line have their button beside the name, where there is room for it.
    Math.max(name + (labels.length > 1 ? gap + more : 0), labels[0] ?? 0)
  let used = groups.length * (title + row + between) - between
  const pair = (isWanted: (group: LabelGroup) => boolean): void => {
    for (let at = states.length - 1; at > 0; at -= 1) {
      const [one, other] = [states[at - 1], states[at]]
      if (!one || !other || one.paired || other.paired || !isWanted(one) || !isWanted(other)) {
        continue
      }
      if (narrowest(one) + between + narrowest(other) <= width) {
        one.paired = true
        other.paired = true
        used -= title + row + between
      }
    }
  }
  if (used > height || states.some(hides)) {
    pair(({ labels }) => labels.length === 1)
  }
  pair(() => used > height)
  for (let grew = true; grew;) {
    grew = false
    for (const group of states) {
      if (!group.paired && hides(group) && used + row + gap <= height) {
        group.rows += 1
        used += row + gap
        grew = true
      }
    }
  }
  return states.map((group) => ({ shown: shownIn(group), paired: group.paired }))
}
