import type { Poe2Build } from '../../../shared/poe2/build'

/** Who is told of the builds, and in what order. */
export class BuildListeners {
  private readonly change = new Set<(build: Poe2Build | null) => void>()
  private readonly kept = new Set<() => void>()
  private readonly used = new Set<(id: string, isBrought: boolean) => void>()

  /** `first` hears of each change before the others. */
  constructor(private readonly first?: (build: Poe2Build | null) => void) {}

  subscribe(listener: (build: Poe2Build | null) => void): () => void {
    this.change.add(listener)
    return () => {
      this.change.delete(listener)
    }
  }

  subscribeKept(listener: () => void): void {
    this.kept.add(listener)
  }

  subscribeUsed(listener: (id: string, isBrought: boolean) => void): void {
    this.used.add(listener)
  }

  tellKept(): void {
    this.kept.forEach((listener) => listener())
  }

  tellUsed(id: string, isBrought: boolean): void {
    this.used.forEach((listener) => listener(id, isBrought))
  }

  tellChanged(build: Poe2Build | null): void {
    this.first?.(build)
    for (const listener of this.change) {
      try {
        listener(build)
      } catch (error) {
        console.error('[poe2] build change listener failed', error)
      }
    }
  }
}
