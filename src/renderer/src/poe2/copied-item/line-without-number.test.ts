import { expect, it } from 'vitest'
import type { AdjustLine } from '../../../../shared/poe2/trade'
import { textsIn } from '../i18n/texts'
import { rowsOf, withSlack, wrongIn, type Row } from './by-lines'
import { lineBesideNumber } from './line-without-number'

const [pt, en] = [textsIn('pt'), textsIn('en')]
const line = (says: string, value: number | null, more: Partial<AdjustLine> = {}): AdjustLine => ({
  key: says,
  says: [says],
  value,
  min: value,
  counted: true,
  ...more
})

it.each([
  ['92% increased Energy Shield', 92, 'Increased Energy Shield', '92%'],
  ['+21% to Fire Resistance', 21, 'Fire Resistance', '21%'],
  ['+80 to maximum Energy Shield', 80, 'Maximum Energy Shield', '80'],
  ['+1,200 to Accuracy Rating', 1200, 'Accuracy Rating', '1,200'],
  ['Adds 11 to 20 Cold Damage to Attacks', 15.5, 'Adds Cold Damage to Attacks', /11–20.*15.5/],
  ['+3 to Level of all Melee Skills', 3, 'Level of all Melee Skills', '3'],
  ['-12% to Fire Resistance', -12, 'Fire Resistance', '-12%'],
  // Another number says what it is, or the number there is not the one asked for.
  ['10% chance to gain 2 Charges', 6, '10% chance to gain 2 Charges', /6/],
  // Without its number the sentence would be broken, and whole it already says it.
  ['You gain Onslaught for 4 seconds on Kill', 4, 'You gain Onslaught for 4 seconds on Kill', null],
  ['Recover 3% of maximum Life on Kill', 3, 'Recover maximum Life on Kill', '3%'],
  ['Gems are Level 20', 1, 'Gems are Level 20', '1']
])('in English, %s is beside its fields as "%3$s"', (says, value, name, own) => {
  const said = lineBesideNumber(
    line(says, value, { isMiddle: /\d+ to \d/.test(says) || undefined }),
    en
  )
  expect(said.name).toBe(name)
  expect(said.own ?? '').toMatch(own ?? /^$/)
})

it.each([
  ['+80 de Vida máxima', 80, 'Vida máxima'],
  ['Regeneração de Mana aumentada em 8%', 8, 'Regeneração de Mana aumentada'],
  ['Adiciona 21 a 38 de Dano Físico', 29.5, 'Adiciona Dano Físico'],
  ['Adiciona de 20 a 34 de Dano Físico', 27, 'Adiciona Dano Físico'],
  ['Ganha 12 de Vida por Inimigo Abatido', 12, 'Ganha Vida por Inimigo Abatido'],
  ['+3,2% à Chance de Acerto Crítico', 3.2, 'Chance de Acerto Crítico'],
  [
    '+3 ao Nível de Todas as Habilidades de Projétil',
    3,
    'Nível de Todas as Habilidades de Projétil'
  ]
])('in Portuguese, %s goes without its number', (says, value, name) => {
  expect(lineBesideNumber(line(says, value), pt).name).toBe(name)
})

it('leaves whole a line that is searched without a number, or cannot be', () => {
  const curse = 'Players are Cursed with Enfeeble'
  const skill = 'Grants Skill: Level 11 Enfeeble'
  expect(lineBesideNumber(line(curse, null), en)).toEqual({ name: curse, own: null })
  expect(lineBesideNumber(line(skill, null, { cannot: true }), en).name).toBe(skill)
})

it('opens again with what the person had chosen, and the slack does not touch it', () => {
  const chosen = { isChosen: true } as const
  const rows = rowsOf(
    [line('+80 to Life', 80, { ...chosen, min: null, max: 90 }), line('+50 to Mana', 50)],
    en
  )
  const fields = (all: readonly Row[]): string[][] => all.map(({ least, most }) => [least, most])
  expect(fields(rows)).toEqual([
    ['', '90'],
    ['45', '55']
  ])
  expect(fields(withSlack(rows, 20, en))).toEqual([
    ['', '90'],
    ['40', '60']
  ])
})

it('takes an empty field for no limit, and a number below zero only where the item has one', () => {
  const [life, cold] = rowsOf([line('+80 to Life', 80), line('-12% to Cold', -12)], en) as [
    Row,
    Row
  ]
  const wrong = (row: Row, least: string, most: string) => wrongIn({ ...row, least, most }, en)
  expect([cold.least, cold.most]).toEqual(['-13', '-11'])
  expect([
    wrong(life, '', ''),
    wrong(life, '90', '80'),
    wrong(life, '-5', ''),
    wrong(cold, '-14', '0'),
    wrong(cold, '-10', '-14'),
    wrong(life, 'x', '')
  ]).toEqual([null, 'order', 'number', null, 'order', 'number'])
})
