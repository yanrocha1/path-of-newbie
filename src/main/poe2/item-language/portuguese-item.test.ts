import { describe, expect, it } from 'vitest'
import { headOfItem, isItemText, isPortugueseItem } from '../../../shared/poe2/copied-item'
import listed from '../../../../config/scripts/poe2/game-text/site-static-list.json'
import { portugueseItems } from '../../../shared/poe2/copied-item/portuguese-item'
import { itemInEnglish } from '.'
import data from './data/portuguese.json'

const item = (itemClass: string, base: string, ...mods: string[]): string =>
  [
    `Classe do Item: ${itemClass}`,
    'Raridade: Raro',
    'Sombra Nova',
    base,
    '--------',
    'Nível do Item: 80',
    '--------',
    ...mods
  ].join('\r\n')
const mods = async (itemClass: string, base: string, ...lines: string[]) => {
  const { text, missed } = await itemInEnglish(item(itemClass, base, ...lines))
  return { said: text.split('\n').slice(7), missed }
}
const ring = (...lines: string[]) => mods('Anéis', 'Anel de Safira', ...lines)

describe('an item copied from the game in Portuguese', () => {
  it('is the same item as in English, with its details', async () => {
    const text = [
      'Classe do Item: Botas',
      'Raridade: Raro',
      'PassoNovo',
      'Sabatões de Aço Escuro Runiforjados',
      '--------',
      'Qualidade: +20% (augmented)',
      'Armadura: 147 (augmented)',
      '--------',
      'Requer: Nível 80, 59 (unmet) For, 59 Des',
      '--------',
      'Encaixes: S S ',
      '--------',
      'Nível do Item: 83',
      '--------',
      '{ Rompido: Modificador de Prefixo "do Cão Infernal"(Nível: 1) — Velocidade }',
      'Velocidade de movimento aumentada em 35%',
      '{ Modificador de Sufixo "do Magma"(Nível: 2) — Elemental, Fogo, Resistência }',
      '+38(36-40)% à resistência a dano de fogo',
      '--------',
      'Item Rompido',
      '--------',
      'Corrompido'
    ].join('\r\n')
    expect(isItemText(text)).toBe(true)
    const { text: said, missed } = await itemInEnglish(text)
    expect(missed).toEqual([])
    expect(said.split('\n')).toEqual([
      'Item Class: Boots',
      'Rarity: Rare',
      'PassoNovo',
      expect.stringMatching(/^Runeforged .*Sabatons$/),
      '--------',
      'Quality: +20% (augmented)',
      'Armour: 147 (augmented)',
      '--------',
      'Requires: Level 80, 59 (unmet) Str, 59 Dex',
      '--------',
      'Sockets: S S',
      '--------',
      'Item Level: 83',
      '--------',
      expect.stringMatching(/^\{ Fractured Prefix Modifier .*\(Tier: 1\) — Speed \}$/),
      '35% increased Movement Speed',
      expect.stringMatching(/^\{ Suffix Modifier .*\(Tier: 2\) — Elemental, Fire, Resistance \}$/),
      '+38(36-40)% to Fire Resistance',
      '--------',
      'Fractured Item',
      '--------',
      'Corrupted'
    ])
    expect(headOfItem(said)).toMatchObject({ kind: 'boots', rarity: 'rare' })
  })

  it.each([
    ['+30 de vida máxima', '+30 to maximum Life'],
    ['-12% à resistência a dano de fogo', '-12% to Fire Resistance'],
    ['Raridade de itens encontrados aumentada em 16%', '16% increased Rarity of Items found'],
    ['Raridade de itens encontrados reduzida em 16%', '16% reduced Rarity of Items found'],
    ['Adiciona de 1 a 4 de dano físico aos ataques', 'Adds 1 to 4 Physical Damage to Attacks'],
    ['+30 de vida máxima (implicit)', '+30 to maximum Life (implicit)']
  ])('says %s', async (line, english) => {
    expect(await ring(line)).toEqual({ said: [english], missed: [] })
  })

  it('tells two sentences with one translation apart by the item that has them', async () => {
    const leech = '6% do dano de ataques físicos é roubado como vida'
    expect((await ring(leech)).said).toEqual(['Leech 6% of Physical Attack Damage as Life'])
    expect((await mods('Arcos', 'Arco Tribal', leech)).said).toEqual([
      'Leeches 6% of Physical Damage as Life'
    ])
  })

  it.each([
    ['of the staves that bring it', 'Bastões', 'Bastão-barreira', '+15% to Block chance', 0],
    ['and of nothing it is not known of', 'Anéis', 'Anel de Safira', '+15% à chance de bloqueio', 1]
  ])('knows the block chance %s', async (_what, itemClass, base, said, missed) => {
    const found = await mods(itemClass, base, '+15% à chance de bloqueio')
    expect(found.said).toEqual([said])
    expect(found.missed).toHaveLength(missed)
  })

  it('never guesses: an unknown line stays, and is told once', async () => {
    const odd = 'Dança aumentada em 12%'
    expect(await ring('+30 de vida máxima', odd, odd)).toEqual({
      said: ['+30 to maximum Life', odd, odd],
      missed: [odd]
    })
    // Two notables have this name.
    expect(
      (await mods('Amuletos', 'Amuleto de Âmbar', 'Atribui Implacável (enchant)')).missed
    ).toEqual(['Atribui Implacável (enchant)'])
  })

  it('does not take half a mod for the whole of it', async () => {
    const spirit = '+52(40-60) de espírito'
    const lich = async (...lines: string[]) => {
      const { missed } = await itemInEnglish(
        item('Bastões', 'Bastão Longo', ...lines)
          .replace('Raro', 'Único')
          .replace('Sombra Nova', 'O Lich por Nascer')
      )
      return missed.filter((line) => line.includes('espírito'))
    }
    // The game leaves the second line of this mod out in Portuguese.
    expect(await lich(spirit)).toEqual([spirit])
    expect(await lich(`${spirit} (desecrated)`)).toEqual([`${spirit} (desecrated)`])
    expect((await mods('Amuletos', 'Amuleto de Âmbar', spirit)).missed).toEqual([])
  })

  it('gives a mod its own name, by what it says when two share the translation', async () => {
    // The engine finds the mod, and what it is worth, by this name.
    const named = async (line: string) =>
      (await ring('{ Modificador de Sufixo "do Bruto"(Nível: 8) — Atributo }', line)).said[0]
    expect(await named('+7(5-8) à Força')).toMatch(
      /^\{ Suffix Modifier "of the Brute" ?\(Tier: 8\)/
    )
    expect(await named('+99 à Força')).toMatch(/^\{ Suffix Modifier \(Tier: 8\)/)
  })

  it('gives the skill an item brings', async () => {
    expect((await ring('Concede Habilidade: Disparo de Caos nível 11')).missed).toEqual([
      'Concede Habilidade: Disparo de Caos nível 11'
    ])
    const { said, missed } = await ring('Concede Habilidade: Guerreiro Descarnado Lacaio nível 7')
    expect(missed).toEqual([])
    expect(said[0]).toMatch(/^Grants Skill: Level 7 Skeletal Warrior/)
  })

  it('takes nothing for missed in the story of an item', async () => {
    const { missed } = await ring(
      '+30 de vida máxima',
      '--------',
      'Era uma vez um texto inventado.'
    )
    expect(missed).toEqual([])
  })

  it('takes nothing for missed in what nobody wears', async () => {
    const { text, missed } = await itemInEnglish(
      'Classe do Item: Moeda\r\nRaridade: Moeda\r\nCoisa Nova\r\n--------\r\nFaz algo novo.'
    )
    expect(text).toMatch(/^Item Class: Currency\nRarity: Currency\n/)
    expect(missed).toEqual([])
  })

  it('is told by its first line, whatever the language of the app', () => {
    expect(isPortugueseItem(item('Anéis', 'Anel de Safira'))).toBe(true)
    expect(isPortugueseItem('Item Class: Rings\r\nRarity: Rare')).toBe(false)
    expect(isPortugueseItem('Olha isto: Classe do Item: Anéis')).toBe(false)
  })

  it.each([
    ['numbers', '1'.repeat(4000)],
    ['spaces', `Concede Habilidade: ${' '.repeat(3900)}`],
    ['names of the language itself', '__proto__\r\nconstructor\r\n{ constructor "toString" }'],
    ['many lines', 'a\r\n'.repeat(1300)],
    ['a heading left open', `{ ${'— '.repeat(1900)}`],
    ['many words', 'de '.repeat(1300)],
    ['one line as long as a copy may be', `Requer: ${'9'.repeat(18_000)}`],
    ['a gap of that size', `{ a${' '.repeat(18_000)}x }`],
    ['names of that size', 'Anel de Safira do Bruto '.repeat(780)]
  ])('is quick with %s, and says nothing of its own', async (_what, line) => {
    const from = performance.now()
    const { missed } = await ring(line)
    const { text } = await itemInEnglish(`Classe do Item: __proto__\r\nRaridade: Mágico\r\n${line}`)
    expect(performance.now() - from).toBeLessThan(500)
    expect(text).toContain('Item Class: __proto__')
    expect(missed.every((one) => line.includes(one))).toBe(true)
  })
})

describe('what comes in piles, copied in Portuguese', () => {
  const pile = (itemClass: string, rarity: string, name: string): string =>
    [
      `Classe do Item: ${itemClass}`,
      `Raridade: ${rarity}`,
      name,
      '--------',
      'Tamanho da Pilha: 3/20'
    ].join('\r\n')
  const nameOf = async (text: string) => headOfItem((await itemInEnglish(text)).text).name

  it('has its name in English, all of the public list', async () => {
    for (const { en, pt } of listed) {
      expect(await nameOf(pile('Moedas Empilháveis', 'Moeda', pt))).toBe(en)
    }
    expect(await nameOf(pile('Fragmentos de Mapas', 'Normal', 'Pedra de Fenda'))).toBe(
      'Breachstone'
    )
  })

  it('keeps the name the game wrote when it is of two, or of something worn', async () => {
    const two = portugueseItems({ ...data, stacks: { Caco: ['Old Shard', 'New Shard'] } } as never)
    expect(two(pile('Moedas Empilháveis', 'Moeda', 'Caco')).text).toContain('\nCaco\n')
    expect(await nameOf(pile('Anéis', 'Normal', 'Orbe Divino'))).toBe('Orbe Divino')
    expect(await nameOf(pile('Gemas de Habilidade', 'Gema', 'Orbe Divino'))).toBe('Orbe Divino')
  })
})

it.each([
  [
    'Tábua',
    'Quantidade de itens encontrados no mapa aumentada em 18(15-20)%',
    '18(15-20)% increased Quantity of Items found in Map'
  ],
  ['Tábua', 'Tamanho de grupos do mapa aumentado em 12%', '12% increased Pack Size in Map'],
  ['Tábua', 'Ouro encontrado no mapa aumentado em 30%', '30% increased Gold found in Map'],
  ['Tábua', 'Mapa contém 1 baú raro adicional', 'Map contains an additional Rare Chest'],
  [
    'Pedras-guia',
    'Raridade de itens encontrados no mapa aumentada em 9%',
    '9% increased Rarity of Items found in Map'
  ],
  ['Relíquias', '+7% à Resistência da Honra', '+7% to Honour Resistance'],
  ['Relíquias', 'Honra máxima aumentada em 11%', '11% increased maximum Honour']
])('knows what an item of %s does to maps and trials: %s', async (itemClass, line, english) => {
  const { said, missed } = await mods(itemClass, 'Base Inventada', line)
  expect(said).toContain(english)
  expect(missed).not.toContain(line)
})

it.each([
  ['-1 modificador de prefixo permitido', 'Twisted Amulet'],
  ['-1 modificador de sufixo permitido', 'Distorted Amulet']
])('tells the two amulets of one name apart by "%s"', async (line, base) => {
  const { text } = await itemInEnglish(item('Amuletos', 'Amuleto Distorcido', line))
  expect(text.split('\n')[3]).toBe(base)
})
