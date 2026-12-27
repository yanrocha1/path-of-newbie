import { expect, it } from 'vitest'
import { numbersAskedIn } from './asked-for-numbers'

it.each([
  ['Quanto muda o dano se eu trocar este anel?', 'compare'],
  ['compara as duas builds', 'compare'],
  ['Qual a diferença entre esses dois?', 'compare'],
  ['how much damage do I gain with this?', 'compare'],
  ['Me mostra os números', 'see'],
  ['qual é o meu dano?', 'see'],
  ['show me the numbers', 'see'],
  ['vale a pena esta gema?', 'swap'],
  ['Is this ring worth it?', 'swap'],
  ['Que pontos eu pego na primeira ascensão?', 'points'],
  ['em que ordem eu pego os pontos?', 'points'],
  ['Quais pontos pegar para ter mais dano?', 'points'],
  ['which points do I take next?', 'points'],
  // Typed as people type, and with a comma after a "no" to something else.
  ['nao entendi, me mostra os numeros', 'see'],
  ['não precisa explicar, só os números', 'see'],
  ['don’t explain, show me the numbers', 'see'],
  ['quais os numeros no mapa, sem enrolar', 'see'],
  ['quero ver meu dps', 'see'],
  ['qnto de dano eu dou', 'compare'],
  ['mostra o quadro', 'compare'],
  ['show the table', 'compare'],
  ['whats the diffrence in damage', 'compare'],
  ['quanto de dano ganho se pegar esses pontos', 'compare'],
  ['q pontos pego agora', 'points'],
  ['qais pontos eu pego', 'points'],
  ['qual o proximo ponto', 'points'],
  ['tenho 3 pontos, onde gasto', 'points'],
  ['qual ponto dá mais dano?', 'points'],
  ['qual a diferença entre esses pontos, qual eu pego?', 'points'],
  ['quais pontos pegar pra comparar com a build', 'points'],
  ['quais pontos pegar, sem tabela', 'points'],
  ['wich points do i take next', 'points'],
  ['which nodes should I get', 'points'],
  ['para de mostrar os numeros', null],
  ['stop showing the numbers', null],
  // Not clear: the AI is believed.
  ['o que eu faço agora?', null],
  ['não me mostra números, só me diz o que pegar', null],
  ['não entendi os números', null],
  ['quanto custa um divine?', null],
  ['quantos pontos faltam?', null],
  ['e este outro?', null]
])('%s: %s', (words, asked) => expect(numbersAskedIn(words)).toBe(asked))

it('reads what is around a pasted item, and not the item', () => {
  const item = Array.from({ length: 12 }, (_, at) => `Line ${at}: worth it, compare the numbers`)
  expect(numbersAskedIn(['olha', ...item, 'o que acha?'].join('\n'))).toBeNull()
  expect(numbersAskedIn(['vale a pena?', ...item, 'Corrupted'].join('\n'))).toBe('swap')
  expect(numbersAskedIn([...item, 'quanto muda a vida?'].join('\n'))).toBe('compare')
})
