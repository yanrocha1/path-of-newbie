import { expect, it } from 'vitest'
import { startersFor, type StarterFacts } from './starters'

const NOTHING: StarterFacts = {
  hasCharacter: true,
  died: false,
  levelled: null,
  copied: null,
  alike: null,
  level: null,
  lack: null,
  isChaosImmune: false,
  skill: null
}
const said = (facts: Partial<StarterFacts>): string[] =>
  startersFor({ ...NOTHING, ...facts }).map(({ text }) => ('said' in text ? text.said : text.key))

it('offers what it always did while the app knows nothing more', () => {
  expect(said({})).toEqual(['askImprove', 'askChaos', 'askPoints'])
  expect(said({ hasCharacter: false })).toEqual(['askBegin', 'askWhatIsBuild', 'askTree'])
  expect(said({ isChaosImmune: true })).toEqual(['askImprove', 'askPoints'])
})

it('begins with what just happened, then the build, and never shows more than three', () => {
  const build = { lack: { title: 'Falta vida', question: 'q' }, skill: 'Spark', level: 40 }
  expect(said(build)).toEqual(['Falta vida', 'askSkill', 'askImprove'])
  expect(said({ ...build, died: true, levelled: 41, copied: 'item' })).toEqual([
    'askDied',
    'askLevelled',
    'askLastItem'
  ])
  expect(said({ hasCharacter: false, died: true })).toEqual([
    'askDied',
    'askBegin',
    'askWhatIsBuild'
  ])
})

it('offers to find another like what nobody wears, also to who has no build', () => {
  expect(said({ alike: 'item' })).toEqual(['askAlike', 'askImprove', 'askChaos'])
  expect(said({ hasCharacter: false, alike: 'item' })[0]).toBe('askAlike')
})

it('changes with the level', () => {
  expect(said({ level: 5 })[0]).toBe('askFirstLevels')
  expect(said({ level: 40 })).toContain('askNextLevels')
  expect(said({ level: 90 })).toEqual(['askImprove', 'askChaos', 'askPoints'])
})
