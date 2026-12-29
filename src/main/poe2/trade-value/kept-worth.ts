import type { CopiedWorth } from '../../../shared/poe2/trade'

const MOST_KEPT = 60

/** What the site said a short while ago, only in memory: the same is not asked twice in a row. */
export function createKeptWorth(now: () => number) {
  const kept = new Map<string, { readonly worth: CopiedWorth; readonly until: number }>()
  return {
    keep(key: string, worth: CopiedWorth, ms: number): CopiedWorth {
      kept.delete(key)
      kept.set(key, { worth, until: now() + ms })
      for (const old of kept.keys()) {
        if (kept.size <= MOST_KEPT) {
          break
        }
        kept.delete(old)
      }
      return worth
    },
    /** The same answer, told better, for no longer than it was. */
    retold(key: string, worth: CopiedWorth): CopiedWorth {
      const found = kept.get(key)
      if (found) {
        kept.set(key, { ...found, worth })
      }
      return worth
    },
    known(key: string): CopiedWorth | null {
      const found = kept.get(key)
      return found && found.until > now() ? found.worth : null
    }
  }
}
