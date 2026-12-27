/** What is still being told, the last to happen first. Kept while another tab is open. */
let told: readonly string[] = []

/** Of the ones never seen before, the order they come in counts. */
export function newestFirst(happened: readonly string[]): readonly string[] {
  const fresh = happened.filter((one) => !told.includes(one))
  told = [...fresh, ...told.filter((one) => happened.includes(one))]
  return told
}
