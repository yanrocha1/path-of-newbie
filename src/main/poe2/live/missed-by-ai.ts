import type { LiveMemory } from './live-memory'

/** An answer needed the person's character and the AI may not know it. Over once it may. */
export function missedByAi(tell: () => void) {
  let isMissed = false
  return {
    miss: (): void => {
      isMissed = true
      tell()
    },
    part: (memory: LiveMemory | null): { aiMissed?: true } => {
      isMissed &&= memory === null || memory.ai === false
      return isMissed ? { aiMissed: true } : {}
    }
  }
}
