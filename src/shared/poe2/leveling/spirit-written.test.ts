import { expect, it } from 'vitest'
import { spiritRules } from './spirit-kept'

it('reads the Spirit an author writes, by its lowest value', () => {
  const read = (line: string) => {
    const { flat, isOpen, isSure } = spiritRules([line])
    return [flat, isOpen, isSure]
  }
  for (const [line, spirit] of [
    ['+(50-60) to Spirit', 50],
    ['(50-60) to Spirit', 50],
    ['+(50–60) to Spirit', 50],
    ['50 - 60 Spirit', 50],
    ['60+ Spirit', 60],
    ['60+ to Spirit', 60],
    ['- 60+ to maximum Spirit', 60],
    ['1 - 60+ Spirit', 60],
    ['10 - 60+ Spirit', 60],
    ['Spirit: 60+', 60],
    ['Spirit 50-60', 50],
    ['50 to 60 Spirit', 50],
    ['60+ de Spirit', 60],
    ['+45 to Spirit', 45]
  ] as const) {
    expect([line, ...read(line)]).toEqual([line, spirit, false, true])
  }
  expect(read('+# to Spirit')).toEqual([0, true, true])
  expect(spiritRules(['(20-30)% increased Spirit']).raised).toBe(20)
})
