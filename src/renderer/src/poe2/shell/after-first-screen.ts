/** What waits for the first screen; null once it is up. */
let waiting: (() => void)[] | null = []

/** For what is good to have ready but that nobody sees yet: loading it any earlier only makes the
 *  person wait longer for the screen. */
export function afterFirstScreen(task: () => void): void {
  if (waiting) {
    waiting.push(task)
  } else {
    task()
  }
}

/** A busy page still gets it before the person has had time to ask for it. */
const AT_MOST_MS = 1000

export function firstScreenIsUp(): void {
  const tasks = waiting
  waiting = null
  if (tasks?.length) {
    const run = (): void => tasks.forEach((task) => task())
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(run, { timeout: AT_MOST_MS })
    } else {
      setTimeout(run)
    }
  }
}
