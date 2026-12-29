import { expect, it } from 'vitest'
import { saysTheSame } from './says-the-same'

const LINE =
  'Ao corromper essências, elas não podem libertar o monstro imediatamente e ele sempre têm suas essências alteradas'

it('knows an explanation that only repeats the effect beside it', () => {
  const explained = 'Corromper sempre troca as essências e não solta o monstro na hora.'
  expect(saysTheSame(explained, [LINE])).toBe(true)
  expect(saysTheSame(explained, ['Corrupting Essences always changes them'])).toBe(false)
  expect(saysTheSame('Mais gemas para você usar.', [LINE])).toBe(false)
  expect(saysTheSame('', [LINE])).toBe(false)
})
