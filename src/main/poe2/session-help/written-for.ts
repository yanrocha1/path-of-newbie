import type { BaseList } from './base-list'
import type { filterCleaner, HowToWrite } from './filter-cleaner'
import type { StepOf } from './filter-steps-file'
import type { HelpedPerson, pieceStatuses } from './piece-statuses'
import { levelOfFile, wantedPieces, type Wanted } from './wanted-pieces'

export type Written = {
  readonly key: string
  readonly buildKey: string
  readonly level: number | null
  readonly wanted: readonly Wanted[]
  readonly how: HowToWrite
}

/** What the filter has to have for this person now. */
export async function writtenFor(
  who: HelpedPerson,
  of: {
    readonly bases: BaseList
    readonly statuses: ReturnType<typeof pieceStatuses>
    readonly signal: AbortSignal
    readonly cleaner: ReturnType<typeof filterCleaner>
    readonly step: StepOf
  }
): Promise<Written> {
  const { bases, statuses, signal, cleaner, step } = of
  const first = wantedPieces({ ...who, bases, statuses: {} })
  const said = await statuses.of(
    who,
    first.map(({ slot }) => slot),
    signal
  )
  const band = who.level === null ? null : levelOfFile(who.level)
  const wanted = wantedPieces({ ...who, bases, statuses: said })
  return {
    key: JSON.stringify([who.buildKey, who.itemSetId, band]),
    buildKey: who.buildKey,
    level: who.level,
    wanted,
    how: cleaner.howToWrite(who, wanted, bases, step)
  }
}
