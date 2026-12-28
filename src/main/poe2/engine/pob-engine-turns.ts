/** A copied item goes before all that still waits, and the person's numbers on the screen before the rest. */
export type TurnOf = 'item' | 'numbers' | 'rest'
const ORDER: readonly TurnOf[] = ['item', 'numbers', 'rest']

/** One at a time, and those of the same kind in the order they came. */
export class EngineTurns {
  private readonly waiting: Record<TurnOf, (() => Promise<void>)[]> = {
    item: [],
    numbers: [],
    rest: []
  }
  private isBusy = false

  constructor(private readonly asked: () => void = () => {}) {}

  take<T>(task: () => Promise<T>, of: TurnOf = 'rest'): Promise<T> {
    this.asked()
    return new Promise<T>((resolve, reject) => {
      this.waiting[of].push(() => Promise.resolve().then(task).then(resolve, reject))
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
    const of = ORDER.find((kind) => this.waiting[kind].length > 0)
    return of && this.waiting[of].shift()
  }
}
