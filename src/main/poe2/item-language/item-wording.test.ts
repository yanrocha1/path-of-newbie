import { expect, it } from 'vitest'
import { inItsWords } from '../../../shared/poe2/copied-item'
import { itemInEnglish } from '.'

const search = {
  status: { option: 'securable' },
  stats: [],
  filters: { type_filters: { filters: {} } }
} as const

it('says what was not compared in the language of the item', async () => {
  const { wording } = await itemInEnglish(
    [
      'Classe do Item: Cintos',
      'Raridade: Raro',
      'Laço Inventado',
      'Cinto Pesado',
      '--------',
      'Nível do Item: 82',
      '--------',
      'Tem 2 espaços de patuá (implicit)',
      '--------',
      '{ Rompido: Modificador de Prefixo "do Cão Infernal"(Nível: 1) — Velocidade }',
      'Velocidade de movimento aumentada em 35(30-35)%',
      '{ Modificador de Sufixo "do Magma"(Nível: 2) — Elemental, Fogo, Resistência }',
      '+38(36-40)% à resistência a dano de fogo',
      'Concede Habilidade: Desatar'
    ].join('\n')
  )
  const lacks = [
    { is: 'line', text: 'Has 2 Charm Slots' },
    { is: 'line', text: '35% increased Movement Speed' },
    { is: 'line', text: '+38% to Fire Resistance' },
    { is: 'skill', text: 'Untether' },
    { is: 'fractured' },
    { is: 'line', text: 'Of no line of it' }
  ] as const
  expect(inItsWords({ is: 'unsure', search, lacks }, wording)).toEqual({
    is: 'unsure',
    search,
    lacks: [
      { is: 'line', text: 'Tem 2 espaços de patuá' },
      { is: 'line', text: 'Velocidade de movimento aumentada em 35%' },
      { is: 'line', text: '+38% à resistência a dano de fogo' },
      { is: 'skill', text: 'Desatar' },
      { is: 'fractured' },
      { is: 'line', text: 'Of no line of it' }
    ]
  })
  // Copied in English, it stays as it is.
  expect(inItsWords({ is: 'unsure', search, lacks })).toEqual({ is: 'unsure', search, lacks })
})
