import { randomUUID } from 'node:crypto'
import {
  isKeepable,
  stepBy,
  type FilterAsked,
  type FilterState,
  type FilterStep,
  type Keepable
} from '../../../shared/poe2/session-help'
import { filterReceipt } from '../../../shared/poe2/session-help/filter-receipt'
import type { Turn } from '../access/once-per-request'
import type { SessionHelpDesk } from '../session-help/session-help-desk'
import { asData } from '../game-files/file-tools'
import type { FilterToolRunner } from './filter-tools-door'

export type FilterWish = {
  readonly change: 'cleaner' | 'looser' | 'before' | null
  readonly neverHide: readonly Keepable[]
  readonly mayHide: readonly Keepable[]
}

const STEPS: Readonly<Record<FilterStep, string>> = {
  0: 'all in sight, nothing hidden',
  1: 'campaign: hides normal gear the build does not use',
  2: 'end of the campaign: hides normal and magic gear the build does not use, and weak flasks',
  3: 'first maps: also hides rare gear of low bases that the build does not use',
  4: 'maps: also hides normal and magic rings, amulets and belts',
  5: 'high maps, the leanest: also hides nearly all rare gear the build does not use, and three small currencies'
}
const RELOAD =
  'Remind them to press reload in the game (Options > Game > Item Filter), or nothing changes there.'
const CHANGES = ['cleaner', 'looser', 'before'] as const
const WHY_NOT = {
  off: `The app's item filter is off. The player turns it on in "Ajustes" > "Filtro de itens" ("Settings" > "Item filter").`,
  nobody: 'The app does not know yet which character and build is played, so nothing was changed.',
  nothing: 'Nothing was changed: it already is like that, or there is nothing further that way.',
  'no-folder': "Nothing was changed: the game's folder was not found on this PC.",
  taken:
    "Nothing was changed: the app's filter file was changed by hand, and the app leaves it alone.",
  'base-gone': `Nothing was changed: the filter under the app's own is gone or did not open. The player picks another in "Ajustes" > "Filtro de itens" ("Settings" > "Item filter").`,
  failed: 'Nothing was changed: the file could not be written now.'
} as const

/** Null for anything that is not one of the few words of the tool. */
export function readFilterWish(args: unknown): FilterWish | null {
  if (typeof args !== 'object' || args === null) {
    return null
  }
  const { change = null, never_hide = [], may_hide = [] } = args as Record<string, unknown>
  const kinds = (raw: unknown): readonly Keepable[] | null =>
    raw === null ? [] : Array.isArray(raw) && raw.every(isKeepable) ? [...new Set(raw)] : null
  const [neverHide, mayHide] = [kinds(never_hide), kinds(may_hide)]
  const known = change === null ? null : CHANGES.find((one) => one === change)
  return known === undefined || !neverHide || !mayHide
    ? null
    : { change: known, neverHide, mayHide }
}

/** What the filter would be, from what it is. */
export function wishedFrom(
  { change, neverHide, mayHide }: FilterWish,
  { step, keep }: Pick<FilterState['cleaning'], 'step' | 'keep'>
): FilterAsked | 'before' {
  return change === 'before'
    ? 'before'
    : {
        step: stepBy(step ?? 0, change === 'cleaner' ? 1 : change === 'looser' ? -1 : 0),
        keep: [...new Set([...keep, ...neverHide])].filter((one) => !mayHide.includes(one))
      }
}

function howItIs({ on, cleaning: { step, keep } }: FilterState): string {
  if (!on) {
    return WHY_NOT.off
  }
  return [
    step === null ? WHY_NOT.nobody : `Now: step ${step} of 5, ${STEPS[step]}.`,
    ...(keep.length > 0 ? [`Never hidden, as the player said: ${keep.join(', ')}.`] : [])
  ].join(' ')
}

const IN_GAME_CLOSED =
  'Which filter the game itself uses: list_files says it, when the player lets the app read their files.'
const inGameSaid = (name: string | null): string =>
  name === null
    ? 'The game says no filter in use that is still in its folder.'
    : `The filter the game was left with: ${asData([name])} Only the player changes which one, in the game (Options > Game > Item Filter).`

export function filterTool(of: {
  readonly desk: Pick<SessionHelpDesk, 'get' | 'ask' | 'inGame'>
  /** Null when the person has to click. */
  readonly takeTurn: (sessionId: string) => Turn | null
  /** Whether this conversation may read the game's folder. */
  readonly mayRead: (sessionId: string) => boolean
}): FilterToolRunner {
  const { desk } = of
  return async (args, sessionId) => {
    const wish = readFilterWish(args ?? {})
    if (!wish) {
      return { text: 'Nothing was changed: use only the words this tool lists.', ok: false }
    }
    const isOnlyLooking =
      wish.change === null && wish.neverHide.length === 0 && wish.mayHide.length === 0
    if (isOnlyLooking) {
      const inGame = of.mayRead(sessionId) ? inGameSaid(await desk.inGame()) : IN_GAME_CLOSED
      return { text: `${howItIs((await desk.get()).filter)} ${inGame}`, ok: true }
    }
    const turn = of.takeTurn(sessionId)
    const id = randomUUID()
    let was: FilterAsked = { step: 0, keep: [] }
    const done = await desk
      .ask(
        ({ cleaning }) => {
          was = { step: cleaning.step ?? 0, keep: cleaning.keep }
          return wishedFrom(wish, cleaning)
        },
        turn ? id : null
      )
      .catch((error: unknown) => {
        turn?.giveBack()
        throw error
      })
    if (done !== 'done') {
      turn?.giveBack()
    }
    if (done === 'waiting') {
      return {
        text: 'NOT CHANGED YET. When your answer ends, the player sees a notice above the conversation that says what would change, with a button to accept. Say in one short sentence that it waits there for their yes.',
        ok: true
      }
    }
    if (done !== 'done') {
      return { text: `${WHY_NOT[done]} Say it in one short sentence.`, ok: false }
    }
    const { filter } = await desk.get()
    const now = { step: filter.cleaning.step ?? 0, keep: filter.cleaning.keep }
    return {
      text: `${filterReceipt(id, was, now)}\nDONE. ${howItIs(filter)} The player sees one line of it here, with a "Desfazer" ("Undo") button. Say in one sentence what changed. ${RELOAD}`,
      ok: true
    }
  }
}
