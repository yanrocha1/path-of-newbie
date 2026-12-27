import type { OwnSlot } from '../../../shared/poe2/live'
import type { VendorReminder } from '../../../shared/poe2/session-help'
import type { BaseList } from './base-list'
import type { HelpedPerson, pieceStatuses } from './piece-statuses'
import type { vendorLevels } from './session-help-file'
import { worthTheVendors } from './vendor-look'
import { wantedPieces, type PieceStatuses } from './wanted-pieces'

/** When a level is worth a look at the vendors. */
export function vendorReminders(of: {
  readonly levels: ReturnType<typeof vendorLevels>
  readonly bases: () => Promise<BaseList>
  readonly statusesOf: ReturnType<typeof pieceStatuses>['of']
}) {
  const { levels } = of
  let reminder: (VendorReminder & { readonly character: string }) | null = null
  /** The last level of each character since the app opened: only a new one is a level up. */
  const seenLevel = new Map<string, number>()

  async function look(who: HelpedPerson | null, isOn: boolean, signal: AbortSignal): Promise<void> {
    if (reminder && reminder.character !== who?.character) {
      reminder = null
    }
    if (!who || who.character === null || who.level === null) {
      return
    }
    const { character, level, worn } = who
    const before = seenLevel.get(character)
    seenLevel.set(character, level)
    const since = await levels.of(character)
    if (since === null || since > level) {
      await levels.keep(character, level)
      return
    }
    if (!isOn || before === undefined || level <= before) {
      return
    }
    const bases = await of.bases()
    const worth = (statuses: PieceStatuses): readonly OwnSlot[] =>
      worthTheVendors({
        wanted: wantedPieces({ ...who, bases, statuses }),
        worn,
        bases,
        since,
        level
      })
    const maybe = worth({})
    const slots = maybe.length > 0 ? worth(await of.statusesOf(who, maybe, signal)) : []
    if (slots.length > 0 && !signal.aborted) {
      reminder = { character, level, slots }
      await levels.keep(character, level)
    }
  }

  return {
    look,
    reminder: (): VendorReminder | null =>
      reminder && { level: reminder.level, slots: reminder.slots },
    seen: (): void => {
      reminder = null
    },
    forget: (): Promise<void> => {
      reminder = null
      seenLevel.clear()
      return levels.forget()
    }
  }
}
