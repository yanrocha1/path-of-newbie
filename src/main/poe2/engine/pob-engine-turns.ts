/** One at a time, in the order they came: only a copied item goes before all that still waits. */
export class EngineTurns {
  private readonly first: (() => Promise<void>)[] = []
  private readonly rest: (() => Promise<void>)[] = []
  private isBusy = false

  constructor(private readonly asked: () => void = () => {}) {}

  take<T>(task: () => Promise<T>, isFirst: boolean): Promise<T> {
    this.asked()
    return new Promise<T>((resolve, reject) => {
      const waiting = isFirst ? this.first : this.rest
      waiting.push(() => Promise.resolve().then(task).then(resolve, reject))
      void this.run()
    })
  }

  private async run(): Promise<void> {
    if (this.isBusy) {
      return
    }
    this.isBusy = true
    for (let next = this.next(); next; next = this.next()) {
      await next()
    }
    this.isBusy = false
  }

  private next(): (() => Promise<void>) | undefined {
    return this.first.shift() ?? this.rest.shift()
  }
}
