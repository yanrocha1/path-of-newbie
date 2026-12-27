import { expect, it } from 'vitest'
import { ENGLISH_WORDS, type GameWords } from '../../../../shared/poe2/game-language'
import { baseInWords } from './base-in-words'

const PORTUGUESE: GameWords = {
  ...ENGLISH_WORDS,
  language: 'pt',
  name: (_kind, english) =>
    ({ Shortbow: 'Arco Curto', 'Jade Amulet': 'Amuleto de Jade' })[english] ?? english
}

it.each([
  ['Weapon 1', ['Shortbow'], 'Shortbow'],
  ['Weapon 1', ['Physical damage first, on a shortbow.\nAttack speed'], 'Shortbow'],
  ['Weapon 1', ['Heartwood Shortbow'], 'Heartwood Shortbow'],
  ['Weapon 1', ['Shortbow, beside a Broadhead Quiver'], 'Shortbow'],
  ['Weapon 1 Swap', ['Shortbow'], 'Shortbow'],
  ['Amulet', ['Jade Amulet with life'], 'Jade Amulet'],
  ['Amulet', ['Jade Amulet', 'Then more life on the jade amulet'], 'Jade Amulet']
])('%s: %j is certainly one base', (place, texts, base) => {
  expect(baseInWords(texts, place, ENGLISH_WORDS)).toBe(base)
})

it.each([
  ['Weapon 1', ['Any bow with physical damage']],
  ['Weapon 1', ['Shortbow or Warbow']],
  ['Weapon 1', ['Shortbow', 'Warbow']],
  ['Weapon 1', ['Shortbow or better']],
  ['Weapon 1', ['Shortbow/any fast bow']],
  ['Weapon 1', ['Never a Shortbow']],
  ['Weapon 1', ['Don’t buy the Shortbow']],
  ['Weapon 1', ['Não use Shortbow']],
  ['Weapon 1', ['Shortbow?']],
  ['Weapon 1', ['Anything better than a Shortbow']],
  ['Weapon 1', ['Skip the Shortbow']],
  ['Weapon 1', ['Upgrade from the Shortbow']],
  ['Weapon 1', ['Keep the Shortbow until you find something better']],
  ['Weapon 1', ['Melhor que Shortbow']],
  ['Weapon 1', ['Use Shortbow até achar outro']],
  ['Weapon 1', ['Shortbows']],
  ['Weapon 1', ['Widowhail, the Crude Bow']],
  ['Helmet', ['Goes with the Shortbow']],
  ['Ring 1', ['Ring with resistances']],
  ['Ring 1', ['']]
])('%s: %j leaves the place empty', (place, texts) => {
  expect(baseInWords(texts, place, ENGLISH_WORDS)).toBeNull()
})

it('reads the names of a game in Portuguese too', () => {
  expect(baseInWords(['Arco curto com dano físico'], 'Weapon 1', PORTUGUESE)).toBe('Shortbow')
  expect(baseInWords(['Um Shortbow qualquer'], 'Weapon 1', PORTUGUESE)).toBeNull()
  expect(baseInWords(['Amuleto de Jade'], 'Amulet', ENGLISH_WORDS)).toBeNull()
})
