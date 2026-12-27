import { rm } from 'node:fs/promises'
import path from 'node:path'
import { TODO_ABOUT, type FilterState } from '../../../shared/poe2/session-help'
import { isMissing, readText, writeWhole } from '../saved-data/held-files'

export const SESSION_HELP_FILE = 'poe2-session-help.json'
/** The level of each character at the last reminder. Out of the safety copies: it is of the person. */
export const VENDOR_LEVELS_FILE = 'poe2-vendor-levels.json'

export type HelpChoices = {
  readonly on: boolean
  /** Null until the person, or the game, says one. */
  readonly base: string | null
  readonly todo: FilterState['todo']
  readonly todoAbout: FilterState['todoAbout']
  readonly vendors: boolean
  /** The filter is off because the person turned it off. */
  readonly turnedOff: boolean
  /** The app may suggest to clean the filter as the person goes on. */
  readonly suggests: boolean
  /** And may do it without asking. */
  readonly byItself: boolean
}

export const FIRST_CHOICES: HelpChoices = {
  on: false,
  base: null,
  todo: null,
  todoAbout: 'build',
  vendors: true,
  turnedOff: false,
  suggests: true,
  byItself: false
}
/** Who turned something off does not have it on again for a damaged file. */
const DAMAGED: HelpChoices = { ...FIRST_CHOICES, vendors: false, suggests: false }

const object = (text: string): Record<string, unknown> => {
  const raw: unknown = JSON.parse(text)
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('not an object')
  }
  return raw as Record<string, unknown>
}

export function helpChoices(folder: string) {
  const file = path.join(folder, SESSION_HELP_FILE)
  return {
    async read(): Promise<HelpChoices> {
      try {
        const { on, base, todo, todoAbout, vendors, turnedOff, suggests, byItself } = object(
          await readText(file)
        )
        return {
          on: on === true,
          base: typeof base === 'string' ? base : null,
          todo: todo === 'choose' || todo === 'reload' ? todo : null,
          todoAbout: TODO_ABOUT.find((one) => one === todoAbout) ?? 'build',
          vendors: vendors === true,
          // Before 0.6.1 nobody was asked: it comes on with the filter.
          suggests: suggests !== false,
          byItself: byItself === true,
          // Before 0.6 only a filter that was once on left its base behind.
          turnedOff: on !== true && (turnedOff === true || typeof base === 'string')
        }
      } catch (error) {
        return isMissing(error) ? FIRST_CHOICES : DAMAGED
      }
    },
    write: (choices: HelpChoices): Promise<void> => writeWhole(file, JSON.stringify(choices))
  }
}

export function vendorLevels(folder: string) {
  const file = path.join(folder, VENDOR_LEVELS_FILE)
  const read = async (): Promise<Record<string, number>> => {
    try {
      return Object.fromEntries(
        Object.entries(object(await readText(file))).filter(
          (one): one is [string, number] => typeof one[1] === 'number'
        )
      )
    } catch {
      return {}
    }
  }
  return {
    of: async (character: string): Promise<number | null> => (await read())[character] ?? null,
    keep: async (character: string, level: number): Promise<void> =>
      writeWhole(file, JSON.stringify({ ...(await read()), [character]: level })),
    forget: (): Promise<void> => rm(file, { force: true })
  }
}
