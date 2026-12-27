import { describe, expect, it } from 'vitest'
import { correctGameWords } from './game-words'

describe('correctGameWords', () => {
  it.each([
    ['Minha Ledge usa essence drain.', 'Minha Lich usa Essence Drain.'],
    ['Quero mais energichilo na minha LED, dá?', 'Quero mais Energy Shield na minha Lich, dá?'],
    ['Quanto vale um exalt jorb hoje?', 'Quanto vale um Exalted Orb hoje?'],
    ['Troco o caos orb por divine orb?', 'Troco o Chaos Orb por Divine Orb?'],
    [
      'Um orb of chance e exalted orb e o orb of alchemy',
      'Um Orb of Chance e Exalted Orb e o Orb of Alchemy'
    ],
    ['Minha led morre muito, que gema eu troco?', 'Minha Lich morre muito, que gema eu troco?'],
    ['Sou blood mage com contagion', 'Sou Blood Mage com Contagion']
  ])('writes the names of the game: %s', (said, written) => {
    expect(correctGameWords(said)).toBe(written)
  })

  it.each([
    'O contágio do infiltrador, do assassino e do ritualista não muda.',
    'Vou gastar energia e escudo na árvore; isso nova vez dá certo?',
    'Que anel eu compro com pouco dinheiro? Minha vida está em 1.240.',
    'Which ring should I buy next? My life is low.',
    'Comprei uma fita de LED para o quarto.',
    'Minha LED queimou ontem.',
    'The boss led me to a chest.',
    'I died, which ledge should I jump from to save mana?'
  ])('leaves the rest as it was said: %s', (said) => {
    expect(correctGameWords(said)).toBe(said)
  })
})
