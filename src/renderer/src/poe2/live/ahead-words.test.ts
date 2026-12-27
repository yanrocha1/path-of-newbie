import { expect, it } from 'vitest'
import type { AheadLack, AheadWhere } from '../../../../shared/poe2/live'
import { textsIn } from '../i18n/texts'
import { aheadWords } from './ahead-words'

const LACK: AheadLack = {
  what: 'int',
  level: 31,
  stage: null,
  need: 62,
  has: 48,
  by: { gem: 'Despair' },
  points: { count: 2, gives: 10 },
  unsure: false,
  of: 'mine'
}
const words = { gem: (name: string) => name, lines: (lines: readonly string[]) => lines }
const say = (
  change: Partial<AheadLack> = {},
  read: Partial<AheadWhere> = {}
): ReturnType<typeof aheadWords> =>
  aheadWords(textsIn('pt'), words, { ...LACK, ...change }, { of: LACK, rows: [], ...read }, null)

it('says what will lack, and whose the number is when it is not all of the person', () => {
  expect(say().line).toBe('No nível 31 você vai precisar de 62 de Inteligência, tem 48')
  expect(say({ of: 'build' }).line).toMatch(/, pela build$/)
  expect(say({ of: 'lent' }).line).toMatch(/, e parte vem da build$/)
  expect(say({ unsure: true }).line).toMatch(/talvez falte/)
})

it('says what the points of the build leave missing', () => {
  expect(say().where).toMatchObject({ rows: [{ gives: '2 pontos da build · ainda faltam 4' }] })
  expect(say({ points: { count: 1, gives: 15 } }).where).toMatchObject({
    rows: [{ gives: '1 ponto da build · resolve' }]
  })
})

it('never says that there is nowhere to get it when not all of it was measured', () => {
  const nowhere = 'O app não achou onde conseguir sem piorar outra coisa.'
  expect(say({ points: null }).where).toEqual({ rows: [], note: nowhere })
  expect(say({ points: null }, { missed: true }).where).toEqual({
    rows: [],
    note: 'Não deu para medir agora.',
    again: true
  })
  expect(say({}, { missed: true }).where).toMatchObject({
    rows: [{ gives: '2 pontos da build · ainda faltam 4' }],
    note: 'Cada um foi calculado sozinho. Faltou medir o resto.',
    again: true
  })
})
