// A jewel copied in the game, as the card over it shows it: nothing there can be pressed.
import {
  headOfItem,
  type CopiedItemCard,
  type CopiedKept
} from '../../../../shared/poe2/copied-item'
// oxlint-disable-next-line no-restricted-imports -- invented data for this proof page, not a page itself.
import { copiedCard } from '../copied-item/copied-item.fixture'
import { overTheGame } from './over-the-game.fixture-data'

const TEXT = 'Item Class: Jewels\nRarity: Rare\nDoom Star\nEmerald\n--------\nItem Level: 80'
const jewel = (id: string, kept?: CopiedKept): CopiedItemCard => ({
  ...copiedCard({
    place: { slot: 'Jewel 1', out: null, skill: null },
    reasons: [
      { is: 'number', what: 'damage', minion: false, before: 1840, after: 1925, better: true }
    ]
  }),
  id,
  text: TEXT,
  head: headOfItem(TEXT),
  ...(kept && { kept })
})
const put = { is: 'kept', slot: 'Jewel 1', instead: [], already: false, character: null } as const

export const copiedOnce = overTheGame(jewel('jewel-once'), 'dark')
export const copiedOnceEnglish = overTheGame(jewel('jewel-once-en'), 'dark', 'en')
export const copiedTwice = overTheGame(jewel('jewel-twice', put), 'dark')
export const renewed = overTheGame(jewel('jewel-again', { ...put, renewed: true }), 'dark')
export const sameName = overTheGame(
  jewel('jewel-name', { is: 'not-kept', why: 'same-name' }),
  'dark'
)
export const full = overTheGame(
  jewel('jewel-full', { is: 'not-kept', why: 'full-sockets' }),
  'dark'
)
export const limit = overTheGame(jewel('jewel-limit', { is: 'not-kept', why: 'limit' }), 'dark')
export const limitEnglish = overTheGame(
  jewel('jewel-limit-en', { is: 'not-kept', why: 'limit' }),
  'dark',
  'en'
)
