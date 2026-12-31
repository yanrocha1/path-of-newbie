import { expect, it } from 'vitest'
import { saidInPortuguese } from '.'

it('says a line of the site as the game in Portuguese does, and leaves what is not sure', async () => {
  expect(
    await saidInPortuguese([
      '+45% to Chaos Resistance',
      '16% increased Rarity of Items found',
      'Adds 1 to 4 Physical Damage to Attacks',
      'Invented words nobody knows 12'
    ])
  ).toEqual([
    '+45% à resistência a dano de caos',
    'Raridade de itens encontrados aumentada em 16%',
    'Adiciona de 1 a 4 de dano físico aos ataques',
    'Invented words nobody knows 12'
  ])
})
