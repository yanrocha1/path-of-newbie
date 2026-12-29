import { expect, it } from 'vitest'
import { lookLines } from './improve-words'

const t = ((key: string, of?: { n: string }) => (of ? `${of.n}+` : key)) as never
const wish = (...lines: string[]) => [{ lines, instead: null, better: false }]
const said = (wanted: string[], worn: string[]): string[] =>
  lookLines(wish(...wanted), worn, { t }).map(
    (line) => `${line.name}: ${line.now} > ${line.wanted}`
  )

it('names apart what adds and what scales, in both languages', () => {
  expect(said(['+80 de Armadura', 'Armadura aumentada em 60%'], [])).toEqual([
    'Armadura: 0 > +80+',
    'Armadura aumentada: 0 > 60%+'
  ])
  expect(said(['+80 to Armour', '60% increased Armour'], [])).toEqual([
    'Armour: 0 > +80+',
    'Increased Armour: 0 > 60%+'
  ])
  // Theirs adds: the piece does have armour.
  expect(said(['Armadura aumentada em 60%'], ['+80 de Armadura'])).toEqual([
    'Armadura aumentada: 0 > 60%+'
  ])
  expect(said(['Dano de caos aumentado em 60%'], ['Dano de caos aumentado em 41%'])).toEqual([
    'Dano de caos: 41% > 60%+'
  ])
})
