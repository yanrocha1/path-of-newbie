const MOST_KEPT = 100

type Change = { path?: unknown; kind?: { type?: unknown; move_path?: unknown } | null }

/** Codex tells which files a change touches before it asks, and the question itself does not say. */
export class CodexChanges {
  private readonly files = new Map<string, { all: string[]; erased: string[] }>()

  note(method: string, params: unknown): void {
    const { item }: { item?: { type?: unknown; id?: unknown; changes?: unknown } } = Object(params)
    if (method !== 'item/started' || item?.type !== 'fileChange' || typeof item.id !== 'string') {
      return
    }
    const changes: Change[] = Array.isArray(item.changes) ? item.changes : []
    const named = (paths: readonly unknown[]): string[] =>
      paths.filter((each) => typeof each === 'string')
    this.files.set(item.id, {
      all: named(changes.flatMap(({ path, kind }) => [path, kind?.move_path])),
      erased: named(changes.map(({ path, kind }) => (kind?.type === 'delete' ? path : null)))
    })
    for (const oldest of this.files.keys()) {
      if (this.files.size <= MOST_KEPT) {
        break
      }
      this.files.delete(oldest)
    }
  }

  of(params: unknown): { readonly all: readonly string[]; readonly erased: readonly string[] } {
    const { itemId: id }: { itemId?: unknown } = Object(params)
    return (typeof id === 'string' ? this.files.get(id) : undefined) ?? { all: [], erased: [] }
  }
}
