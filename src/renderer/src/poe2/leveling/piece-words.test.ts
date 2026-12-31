import { expect, it } from 'vitest'
import { ENGLISH_WORDS } from '../../../../shared/poe2/game-language'
import { textsIn } from '../i18n/texts'
import { neededOf } from './piece-words'

it('says that any weapon of the kind does, and that the level is of the one in the guide', () => {
  const pt = textsIn('pt').t
  const said = (weapon: string, from: number | null, weaponSet?: 1 | 2): string =>
    neededOf({ weapons: [weapon], from, ...(weaponSet && { weaponSet }) }, pt, ENGLISH_WORDS)
  expect(said('Bow', 16)).toBe('Precisa de arco. O do guia entra no 16')
  expect(said('Crossbow', 45, 2)).toBe('Precisa de besta. A do guia entra no 45, no conjunto 2')
  expect(said('Spear', null)).toBe('Precisa de lança')
})
