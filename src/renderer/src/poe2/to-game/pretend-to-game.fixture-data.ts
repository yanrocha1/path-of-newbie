import type { Poe2ToGameApi } from '../../../../shared/poe2/to-game'

/** With no build taken to the game yet. */
export const pretendToGame: Poe2ToGameApi = {
  look: async () => null,
  save: async () => ({ status: 'cancelled' }),
  choices: async () => ({ follows: true }),
  choose: async () => ({ follows: true })
}
