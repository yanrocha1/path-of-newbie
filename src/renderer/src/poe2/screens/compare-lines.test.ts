import { describe, expect, it } from 'vitest'
import { compareLines } from './compare-lines'

const said = (before: string[], after: string[]): string[] =>
  compareLines(before, after, { has: 'has', hasNot: 'has not' }).map(
    (line) => `${line.name}: ${line.before} > ${line.after} ${line.turn}`
  )

describe('compareLines', () => {
  it('never compares what is added with what scales', () => {
    expect(said(['+80 to Armour', '60% increased Armour'], ['95% increased Armour'])).toEqual([
      'Increased Armour: 60% > 95% better',
      'Armour: +80 > 0 worse'
    ])
    expect(said(['+120 to maximum Life'], ['8% increased maximum Life'])).toEqual([
      'Increased maximum Life: 0 > 8% better',
      'Maximum Life: +120 > 0 worse'
    ])
    for (const what of ['maximum Energy Shield', 'Evasion Rating', 'Accuracy Rating']) {
      expect(
        said([`+90 to ${what}`], [`20% increased ${what}`]).map((line) => line.split(': ')[1])
      ).toEqual(['0 > 20% better', '+90 > 0 worse'])
    }
  })

  it('keeps the short name when nothing else has it', () => {
    expect(said(['41% increased Chaos Damage'], ['74% increased Chaos Damage'])).toEqual([
      'Chaos Damage: 41% > 74% better'
    ])
  })

  it('names a line in Portuguese without what only tied its numbers', () => {
    expect(
      said(
        ['Adiciona de 18 a 33 de dano físico', 'Velocidade de ataque aumentada em 9%'],
        ['Adiciona de 41 a 78 de dano físico', 'Velocidade de ataque aumentada em 16%']
      )
    ).toEqual([
      'Adiciona dano físico: 18–33 > 41–78 better',
      'Velocidade de ataque: 9% > 16% better'
    ])
  })

  it('reads the thousands of both languages, and their decimals', () => {
    expect(
      said(['Adds 800 to 900 Physical Damage'], ['Adds 1,200 to 1,900 Physical Damage'])
    ).toEqual(['Adds Physical Damage: 800–900 > 1,200–1,900 better'])
    expect(said(['+1.200 to Accuracy Rating'], ['+950 to Accuracy Rating'])).toEqual([
      'Accuracy Rating: +1.200 > +950 worse'
    ])
    expect(said(['1,5% de Vida'], ['1.8% de Vida'])).toEqual(['Vida: 1,5% > 1.8% better'])
  })

  it('calls nothing better or worse when it cannot tell', () => {
    for (const what of [
      'increased Charges per use',
      'increased Ignite Duration on you',
      'increased Chaos Damage taken',
      'increased Mana Cost of Skills',
      'increased Attribute Requirements',
      'reduced Movement Speed',
      'increased Effect of Curses on you',
      'of Damage taken from Mana before Life'
    ]) {
      const lines = said([`20% ${what}`], [`10% ${what}`])
      expect(lines).toEqual([expect.stringMatching(/: 20% > 10% same$/)])
    }
    expect(said(['Enemies have 20% increased Attack Speed'], [])).toEqual([
      'Enemies have … increased Attack Speed: 20% > 0 same'
    ])
  })

  it('tells what is surely better, as the game writes it in both languages', () => {
    for (const both of [
      ['#% increased maximum Life', 'Vida máxima aumentada em #%'],
      ['# Life Regeneration per second', '# de regeneração de vida por segundo'],
      ['Gain # Life per enemy killed', 'Ganha # de vida por inimigo morto'],
      ['#% increased Mana Regeneration Rate', 'Velocidade de regeneração de mana aumentada em #%'],
      [
        '#% increased Energy Shield Recharge Rate',
        'Velocidade de recarga do escudo de energia aumentada em #%'
      ],
      ['#% increased Armour and Evasion', 'Armadura e evasão aumentadas em #%'],
      ['+# to Accuracy Rating', '+# de precisão'],
      ['+# to all Attributes', '+# a todos os atributos'],
      ['+# to Strength and Dexterity', '+# à Força e à Destreza'],
      ['+#% to Cold Resistance', '+#% à resistência a dano de frio'],
      ['+#% to Fire and Lightning Resistances', '+#% à resistência a dano de fogo e elétrico'],
      ['+#% to all Elemental Resistances', '+#% a todas as resistências elementais'],
      ['+#% to all maximum Resistances', '+#% a todas as resistências máximas'],
      ['#% increased Attack Speed', 'Velocidade de ataque aumentada em #%'],
      [
        '#% increased Attack and Cast Speed',
        'Velocidade de ataque e de conjuração aumentada em #%'
      ],
      ['#% increased Movement Speed', 'Velocidade de movimento aumentada em #%'],
      ['+#% to Critical Hit Chance', '+#% à chance de golpe crítico'],
      [
        '#% increased Critical Hit Chance for Spells',
        'Chance de golpe crítico de magias aumentada em #%'
      ],
      ['#% increased Critical Damage Bonus', 'Bônus de dano crítico aumentado em #%'],
      ['+#% to maximum Block chance', '+#% de chance de bloqueio máxima'],
      ['+# to Stun Threshold', '+# à resistência-limite a atordoamento'],
      ['#% increased Rarity of Items found', 'Raridade de itens encontrados aumentada em #%'],
      [
        '+# to Level of all Cold Spell Skills',
        '+# ao nível de todas as habilidades de magia de frio'
      ],
      ['#% increased Cold Damage', 'Dano de frio aumentado em #%'],
      ['#% increased Lightning Damage', 'Dano elétrico aumentado em #%'],
      ['#% increased Spell Damage', 'Dano mágico aumentado em #%'],
      ['Adds # to 90 Cold Damage to Attacks', 'Adiciona de # a 90 de dano de frio aos ataques'],
      ['Gain #% of Damage as Extra Fire Damage', 'Ganha #% do dano como dano de fogo adicional'],
      ['Damage Penetrates #% Cold Resistance', 'Dano ignora #% da resistência a dano de frio'],
      ['Minions have #% increased maximum Life', 'Vida máxima dos lacaios aumentada em #%'],
      ['Minions deal #% increased Damage', 'Lacaios causam dano aumentado em #%'],
      ['Leeches #% of Physical Damage as Life', '#% do dano de ataques físicos é roubado como vida']
    ]) {
      for (const what of both) {
        expect(said([what.replace('#', '2')], [what.replace('#', '3')])).toEqual([
          expect.stringMatching(/ better$/)
        ])
      }
    }
  })

  it('calls nothing better or worse in Portuguese either when it cannot tell', () => {
    for (const what of [
      'Dano sofrido aumentado em #%',
      'Custo de mana de habilidades aumentado em #%',
      'Duração de incendiar em você aumentada em #%',
      'Cargas por uso aumentadas em #%',
      'Velocidade de movimento reduzida em #%',
      'Inimigos têm a velocidade de ataque aumentada em #%'
    ]) {
      expect(said([what.replace('#', '20')], [what.replace('#', '10')])).toEqual([
        expect.stringMatching(/ same$/)
      ])
    }
  })
})
