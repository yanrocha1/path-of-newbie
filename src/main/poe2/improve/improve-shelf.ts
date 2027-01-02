import path from 'node:path'
import { rm } from 'node:fs/promises'
import type { ImproveAbout, ImproveStep, PieceReport } from '../../../shared/poe2/improve'
import { readText, writeWhole } from '../saved-data/held-files'

export const POE2_IMPROVE_FILE = 'poe2-improve.json'

export type KeptImprove = {
  /** 2: the one before told people to buy jewels for sockets it only had not seen. */
  readonly version: 2
  /** The fingerprint of the build it is for, and the pieces the person wore. */
  readonly base: string
  readonly pieces: string
  /** Which of their characters; null when the game did not tell. */
  readonly who: string | null
  /** The plan its steps are in; null when it had none. */
  readonly plan: string | null
  readonly stopped: boolean
  readonly steps: readonly ImproveStep[]
  readonly about: ImproveAbout
  /** What was said of each worn piece. */
  readonly board?: readonly PieceReport[]
}

function isKept(value: unknown): value is KeptImprove {
  const kept: Partial<Record<keyof KeptImprove, unknown>> =
    value && typeof value === 'object' ? value : {}
  return (
    kept.version === 2 &&
    typeof kept.base === 'string' &&
    typeof kept.pieces === 'string' &&
    (kept.who === null || typeof kept.who === 'string') &&
    (kept.plan === null || typeof kept.plan === 'string') &&
    typeof kept.stopped === 'boolean' &&
    Array.isArray(kept.steps) &&
    kept.steps.every((step) => typeof step?.kind === 'string') &&
    Boolean(kept.about) &&
    typeof kept.about === 'object' &&
    (kept.board === undefined || Array.isArray(kept.board))
  )
}

/** The last answer of each build, in the folder of that build. */
export const improveShelf = {
  /** `old`: what a version before this one found, which has to be looked for again. */
  read: async (folder: string): Promise<KeptImprove | 'old' | null> => {
    try {
      const saved: unknown = JSON.parse(await readText(path.join(folder, POE2_IMPROVE_FILE)))
      const isOld = (saved as { version?: unknown } | null)?.version === 1
      return isKept(saved) ? saved : isOld ? 'old' : null
    } catch {
      return null
    }
  },
  keep: (folder: string, kept: KeptImprove): Promise<void> =>
    writeWhole(path.join(folder, POE2_IMPROVE_FILE), JSON.stringify(kept)),
  clear: (folder: string): Promise<void> =>
    rm(path.join(folder, POE2_IMPROVE_FILE), { force: true })
}
