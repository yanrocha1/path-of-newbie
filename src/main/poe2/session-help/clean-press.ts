import type { ByAi, CleaningChange } from '../../../shared/poe2/session-help'
import type { CleanMove } from './clean-moves'
import type { filterCleaner } from './filter-cleaner'
import type { HelpedPerson } from './piece-statuses'
import type { HelpChoices } from './session-help-file'

type Of = {
  readonly cleaner: ReturnType<typeof filterCleaner>
  readonly person: () => Promise<HelpedPerson | null>
  readonly choose: (change: Partial<HelpChoices>) => Promise<void>
  /** Moves the step and writes the file. */
  readonly change: (move: CleanMove, byAi?: ByAi | null) => Promise<unknown>
}

/** What the person pressed about how much the filter hides. */
export async function pressClean(
  { cleaner, person, choose, change }: Of,
  what: CleaningChange
): Promise<void> {
  if ('accept' in what || 'asked' in what || 'undo' in what) {
    // Another character may be in play since the question came up.
    cleaner.see(await person())
  }
  const waiting = cleaner.waiting()
  if ('suggests' in what || 'byItself' in what) {
    await choose(what)
  } else if ('later' in what) {
    await cleaner.later(what.later)
  } else if ('fine' in what) {
    await cleaner.fine()
  } else if ('accept' in what) {
    const due = cleaner.due()
    if (due !== null && what.accept <= due) {
      await change({ to: 'step', step: what.accept })
    }
  } else if ('step' in what) {
    await change({ to: 'step', step: what.step })
  } else if ('tooMuch' in what) {
    await change({ to: 'looser' })
  } else if ('undo' in what) {
    const { byAi } = cleaner.entry()
    if (byAi?.id === what.undo && !byAi.isUndone) {
      await change({ to: 'before' }, { ...byAi, isUndone: true })
    }
  } else if ('mayHide' in what) {
    const { step, keep } = cleaner.entry()
    await change({ to: 'keep', step, keep: keep.filter((one) => one !== what.mayHide) })
  } else {
    cleaner.wait(null)
    if (what.asked && waiting) {
      await change({ to: 'keep', ...waiting })
    }
  }
}
