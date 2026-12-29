/** Rows of each group: enough to know it, not a wall. */
const ROWS = 3

/** How many labels go in so many rows, with room for the button when some stay out. */
export function labelsIn(
  labels: readonly number[],
  { width, gap, more }: { width: number; gap: number; more: number }
): number {
  const fits = (items: readonly number[]): boolean => {
    let row = 1
    let used = 0
    for (const item of items) {
      const next = used === 0 ? item : used + gap + item
      row += next > width && used > 0 ? 1 : 0
      used = next > width ? item : next
    }
    return row <= ROWS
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
