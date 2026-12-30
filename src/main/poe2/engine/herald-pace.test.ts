import { expect, it } from 'vitest'
import { heraldPaceIn, type HeraldPace } from '../../../shared/poe2/engine'
import { withHeraldPace } from './herald-pace'

const PACE: HeraldPace = { skill: "Mule's Kick", cycle: 6, hits: null }
const SAID =
  '<Input name="poe2HeraldSkill" string="Mule\'s Kick"/><Input name="poe2HeraldCycle" number="6"/>'
const wrapped = (inside: string): string => `<PathOfBuilding2>${inside}</PathOfBuilding2>`

it('reaches the engine in every shape a build has, and leaves no trace of itself', () => {
  const shapes = [
    [
      '<Config activeConfigSet="1"><ConfigSet id="1" title="a > b"><Input name="x" number="1"/></ConfigSet><ConfigSet id="2"/></Config>',
      `<Config activeConfigSet="1"><ConfigSet id="1" title="a > b">${SAID}<Input name="x" number="1"/></ConfigSet><ConfigSet id="2">${SAID}</ConfigSet></Config>`
    ],
    ['<Config/>', `<Config>${SAID}</Config>`],
    ['', `<Config>${SAID}</Config>`]
  ] as const
  for (const [before, after] of shapes) {
    const once = withHeraldPace(wrapped(before), PACE)
    expect(once).toBe(wrapped(after))
    expect(withHeraldPace(once, PACE)).toBe(once)
    expect(withHeraldPace(once, null)).not.toContain('poe2Herald')
  }
  // A file made by hand cannot bring a pace of its own, however it is written.
  for (const forged of [
    `<Input name='poe2HeraldHits' number='9999'/>`,
    '<Input name="poe2HeraldHits" number="9999"></Input>',
    '<Input number="9999" string="a > b" name="poe2HeraldHits" />',
    '<Input name="poe2&#72;eraldHits" number="9999"/>',
    '<Input name="&#x70;oe2HeraldHits" number="9999"/>'
  ]) {
    expect(withHeraldPace(wrapped(forged), null)).toBe(wrapped(''))
  }
  const untouched = wrapped(shapes[0][0])
  expect(withHeraldPace(untouched, null)).toBe(untouched)
})

it('takes no number nobody plays at, and no name that could be a piece of the file', () => {
  expect(heraldPaceIn({ skill: 'Whirling Assault', cycle: 6.004, hits: 4 })).toEqual({
    skill: 'Whirling Assault',
    cycle: 6,
    hits: 4
  })
  for (const raw of [
    null,
    {},
    { skill: 'Whirling Assault', cycle: 0, hits: -1 },
    { skill: 'Whirling Assault', cycle: Number.NaN, hits: Infinity },
    { skill: 'Whirling Assault', cycle: '6', hits: 1e9 },
    { skill: '"/><Item', cycle: 6, hits: 4 }
  ]) {
    expect(heraldPaceIn(raw)).toBeUndefined()
  }
})
