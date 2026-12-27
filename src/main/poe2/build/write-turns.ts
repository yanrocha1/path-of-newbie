/** One write at a time, in the order they were asked for. One that fails does not stop the next. */
export class WriteTurns {
  private last: Promise<unknown> = Promise.resolve()

  constructor(private readonly before: () => Promise<void> = async () => {}) {}

  next<T>(task: () => Promise<T>): Promise<T> {
    const mine = this.last
      .catch(() => undefined)
      .then(this.before)
      .then(task)
    this.last = mine
    return mine
  }
}
