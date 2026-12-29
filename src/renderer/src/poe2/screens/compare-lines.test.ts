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

  it('still tells what is surely better', () => {
    for (const what of [
      '+# to Level of all Chaos Spell Skills',
      '+#% to all Elemental Resistances',
      '+#% to Fire and Cold Resistances',
      '#% increased Critical Hit Chance for Spells',
      '#% increased Armour and Evasion',
      'Vida máxima aumentada em #%',
      '+#% de Resistência a Fogo'
    ]) {
      const [line] = said([what.replace('#', '2')], [what.replace('#', '3')])
      expect(line).toMatch(/ better$/)
    }
  })
})
