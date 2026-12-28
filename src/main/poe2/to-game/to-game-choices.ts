import path from 'node:path'
import type { ToGameChoice } from '../../../shared/poe2/to-game'
import { isMissing, readText, writeWhole } from '../saved-data/held-files'

export const TO_GAME_CHOICES_FILE = 'poe2-to-game-choices.json'
const MOST_OFFERED = 200

type Choices = {
  /** Files the person took to the game go along with the build. */
  readonly follows: boolean
  /** The app may still offer to take a build. */
  readonly offers: boolean
  /** The kept builds it was offered for. */
  readonly offered: readonly string[]
}

const FIRST: Choices = { follows: true, offers: true, offered: [] }
/** Who said no does not get a yes back from a damaged file. */
const DAMAGED: Choices = { follows: false, offers: false, offered: [] }

export function toGameChoices(folder: string) {
  const file = path.join(folder, TO_GAME_CHOICES_FILE)
  let turn: Promise<unknown> = Promise.resolve()
  async function read(): Promise<Choices> {
    try {
      const saved: unknown = JSON.parse(await readText(file))
      if (typeof saved !== 'object' || saved === null || Array.isArray(saved)) {
        return DAMAGED
      }
      const { follows, offers, offered }: Partial<Record<keyof Choices, unknown>> = saved
      return {
        follows: follows === true,
        offers: offers === true,
        offered: Array.isArray(offered) ? offered.filter((id) => typeof id === 'string') : []
      }
    } catch (error) {
      return isMissing(error) ? FIRST : DAMAGED
    }
  }
  const change = (what: (now: Choices) => Choices): Promise<void> => {
    const next = turn.then(async () => writeWhole(file, JSON.stringify(what(await read()))))
    turn = next.catch(() => undefined)
    return next
  }
  return {
    read,
    choose: (choice: Exclude<ToGameChoice, 'leave-file'>, build: string | null): Promise<void> =>
      change((now) => {
        switch (choice) {
          case 'follow':
          case 'no-follow':
            return { ...now, follows: choice === 'follow' }
          case 'no-offer':
            return { ...now, offers: false }
          case 'offered':
            return build === null || now.offered.includes(build)
              ? now
              : { ...now, offered: [build, ...now.offered].slice(0, MOST_OFFERED) }
        }
      })
  }
}
