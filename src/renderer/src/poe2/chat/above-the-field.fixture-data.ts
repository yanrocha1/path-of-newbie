// What the app may have to say above the field where the person writes. Everything is invented.
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
// oxlint-disable-next-line no-restricted-imports -- invented data for proof pages, not a page itself.
import { copiedResult, copiedWorth } from '../copied-item/copied-item.fixture'
import type { MainAnswers } from '../playing/pretend-main.fixture-data'

const ITEM: CopiedItemCard = {
  id: 'above-1',
  head: { name: 'Fate Song', base: 'Warmonger Bow', kind: 'bow', rarity: 'rare', unusable: false },
  text: 'Item Class: Bows\r\nRarity: Rare\r\nFate Song\r\nWarmonger Bow',
  missed: [],
  asksWorth: true,
  worth: { ...copiedWorth, low: 3, high: 5, total: 180 },
  result: copiedResult({
    answer: 'not-better',
    of: { is: 'character', className: 'infernalist', level: 42 },
    place: { slot: 'Weapon 1', out: 'Storm Song, Crude Bow', skill: null },
    needs: [{ is: 'level', asks: 78, has: 42 }],
    reasons: [
      { is: 'number', what: 'damage', minion: false, before: 5228, after: 2524, better: false },
      { is: 'number', what: 'life', minion: false, before: 1240, after: 1180, better: false }
    ],
    sale: { answer: 'vendor', why: 'nothing-wanted' }
  })
}

const copied: MainAnswers = {
  poe2CopiedItem: { get: async () => ({ on: true, broken: false, card: ITEM }) }
}
const version: MainAnswers = {
  poe2Version: {
    get: async () => ({
      on: true,
      offer: {
        version: '0.4.3',
        notes: {
          pt: [
            'O app agora se atualiza sozinho, com o seu clique.',
            'A tela O que melhorar abre mais rápido.'
          ],
          en: ['The app now updates itself, when you press.', 'The Shop screen opens faster.']
        },
        size: 165 * 1024 ** 2,
        canCheck: true,
        canGet: true
      },
      notice: true,
      opened: false,
      update: { kind: 'idle' }
    })
  }
}

export const ABOVE_THE_FIELD = {
  item: copied,
  notice: version,
  both: { ...copied, ...version }
} as const satisfies Record<string, MainAnswers>
