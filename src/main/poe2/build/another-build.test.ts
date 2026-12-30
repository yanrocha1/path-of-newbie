import { expect, it } from 'vitest'
import { PRETEND_XML } from '../swap/swap-pretend.test-support'
import { isAnotherBuild } from './another-build'
import { parsePob2Xml } from './pob-parser'

const range = (from: number, to: number): string =>
  Array.from({ length: to - from + 1 }, (_, at) => from + at).join(',')
const MINE = {
  is: 'Witch',
  ascendancy: 'Lich',
  points: range(1, 60),
  skills: ['Contagion', 'Despair']
}
const build = (change: Partial<typeof MINE> = {}) => {
  const { is, ascendancy, points, skills } = { ...MINE, ...change }
  const gems = skills.map(
    (name) =>
      `<Skill enabled="true"><Gem nameSpec="${name}" gemId="Metadata/Items/Gems/SkillGem${name}"/></Skill>`
  )
  const xml = PRETEND_XML.replace('className="Witch"', `className="${is}"`)
    .replace('ascendClassName="Lich"', `ascendClassName="${ascendancy}"`)
    .replace(
      /<Skills [\s\S]*<\/Skills>/,
      `<Skills activeSkillSet="1"><SkillSet id="1">${gems.join('')}</SkillSet></Skills>`
    )
    .replace(
      /<Tree [\s\S]*<\/Tree>/,
      `<Tree activeSpec="1"><Spec treeVersion="0_4" nodes="${points}"/></Tree>`
    )
  return parsePob2Xml(xml, { kind: 'file', importedAt: 'now', fileName: 'Mine.xml' })
}
const OTHER_SKILLS = ['Spark', 'Comet']
const OTHER_POINTS = range(50, 120)

it.each([
  ['another class', {}, { is: 'Warrior', ascendancy: 'Titan' }],
  ['another ascendancy', {}, { ascendancy: 'Infernalist' }],
  ['other skills on another tree', {}, { skills: OTHER_SKILLS, points: OTHER_POINTS }],
  [
    'a new character of the class',
    { ascendancy: 'None' },
    { ascendancy: 'None', skills: ['Spark'], points: '1,2' }
  ]
])('is another build with %s', (_, mine, next) => {
  expect(isAnotherBuild(build(mine), build(next))).toBe(true)
})

it.each([
  ['its first ascendancy', { ascendancy: 'None' }, {}],
  ['other skills on the same tree', {}, { skills: OTHER_SKILLS }],
  ['another tree for the same skills', {}, { points: OTHER_POINTS }],
  ['many more levels', { points: range(1, 25), skills: ['Contagion'] }, { points: range(1, 120) }],
  [
    'a few points changed at the start',
    { points: '1,2,3' },
    { points: '4,5,6', skills: OTHER_SKILLS }
  ]
])('is the same build with %s', (_, mine, next) => {
  expect(isAnotherBuild(build(mine), build(next))).toBe(false)
})
