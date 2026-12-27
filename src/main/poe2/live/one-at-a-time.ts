/** Runs each step only after the one before it ended, well or badly. */
export function oneAtATime(): <T>(step: () => Promise<T>) => Promise<T> {
  let work: Promise<unknown> = Promise.resolve()
  return (step) => {
    const next = work.then(step)
    work = next.catch(() => {})
    return next
  }
}
