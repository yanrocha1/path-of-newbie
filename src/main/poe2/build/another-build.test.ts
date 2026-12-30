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
      `<Tree activeSpec="1">${points
        .split('|')
        .map((nodes) => `<Spec treeVersion="0_4" nodes="${nodes}"/>`)
        .join('')}</Tree>`
    )
  return parsePob2Xml(xml, { kind: 'file', importedAt: 'now', fileName: 'Mine.xml' })
}
const OTHER_SKILLS = ['Spark', 'Comet']
const OTHER_POINTS = range(200, 270)
const LICH = ['Contagion', 'Essence Drain', 'Despair', 'Blasphemy']
const SPARK = ['Spark', 'Mana Tempest', 'Despair', 'Blasphemy']
const NONE = { ascendancy: 'None' }

it.each([
  ['another class', {}, { is: 'Warrior', ascendancy: 'Titan' }],
  [
    'nothing of the tree, and two curses in common',
    { skills: LICH },
    { skills: SPARK, points: OTHER_POINTS }
  ],
  [
    'the start of the tree and two curses in common',
    { skills: LICH },
    { skills: SPARK, points: range(42, 100) }
  ],
  [
    'one of two skills on another tree',
    {},
    { skills: ['Contagion', 'Spark'], points: OTHER_POINTS }
  ],
  ['55% of the tree and no skill in common', {}, { skills: OTHER_SKILLS, points: range(28, 90) }],
  [
    '19 points and nothing in common',
    { points: range(1, 19) },
    { skills: OTHER_SKILLS, points: OTHER_POINTS }
  ],
  [
    'one skill, which the other also has',
    { skills: ['Despair'] },
    { skills: SPARK, points: OTHER_POINTS }
  ],
  ['a new character of the class', NONE, { ...NONE, skills: ['Spark'], points: '1,2' }],
  ['another ascendancy and other skills', {}, { ascendancy: 'Infernalist', skills: OTHER_SKILLS }],
  ['another ascendancy and another tree', {}, { ascendancy: 'Infernalist', points: OTHER_POINTS }]
])('is another build with %s', (_, mine, next) => {
  expect(isAnotherBuild(build(mine), build(next))).toBe(true)
})

it.each([
  ['its first ascendancy', NONE, {}],
  ['the ascendancy taken out', {}, NONE],
  ['the Abyssal Lich', {}, { ascendancy: 'Abyssal Lich' }],
  ['only another ascendancy', {}, { ascendancy: 'Infernalist' }],
  ['other skills on the same tree', {}, { skills: OTHER_SKILLS }],
  ['another tree for the same skills', {}, { points: OTHER_POINTS }],
  [
    'another tree and one skill changed',
    { skills: LICH },
    { skills: [...LICH.slice(1), 'Spark'], points: OTHER_POINTS }
  ],
  [
    'many more levels',
    { points: range(1, 25), skills: ['Contagion'] },
    { points: range(1, 120), skills: OTHER_SKILLS }
  ],
  [
    'only the last of its stages',
    { points: `${OTHER_POINTS}|${range(1, 60)}`, skills: LICH },
    { skills: LICH.slice(2) }
  ]
])('is the same build with %s', (_, mine, next) => {
  expect(isAnotherBuild(build(mine), build(next))).toBe(false)
})
