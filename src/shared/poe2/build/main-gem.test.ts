import { expect, it } from 'vitest'
import { defaultPhaseFromBuild } from '../../../main/poe2/engine/pob-engine-summary-sync'
import { parsePob2Xml } from '../../../main/poe2/build/pob-parser'
import type { Poe2Build, Poe2BuildSource } from './build-types'
import { gemOfGroup, mainGemOf, mainGroupOf, otherMainPlace } from './main-gem'
import { engineSelection, phasesOf } from './phases'

type Skill = readonly [name: string, supports: number]

const PLANNER = { kind: 'planner', fileName: 'a.build' } as unknown as Poe2BuildSource
const FILE = { kind: 'file', fileName: 'a.xml' } as unknown as Poe2BuildSource

const skillXml = ([name, supports]: Skill): string =>
  `<Skill enabled="true" mainActiveSkill="1"><Gem nameSpec="${name}" enabled="true" level="1" skillId="${name}"/>${Array.from(
    { length: supports },
    (_, at) =>
      `<Gem nameSpec="Support ${at}" enabled="true" level="1" skillId="SupportOne${at}" gemId="Metadata/Items/Gems/SupportGem${at}"/>`
  ).join('')}</Skill>`

/** The last stage is the one it was saved with. */
function build(source: Poe2BuildSource, main: number, ...stages: (readonly Skill[])[]): Poe2Build {
  const titles = stages.map((_, at) => `Level ${at * 40 + 1}-${at * 40 + 40}`)
  const xml = `<PathOfBuilding2><Build level="90" targetVersion="0_1" className="Monk" ascendClassName="None" mainSocketGroup="${main}"/>
<Tree activeSpec="${stages.length}">${titles.map((title) => `<Spec title="${title}" treeVersion="0_4" classId="0" ascendClassId="0" nodes=""/>`).join('')}</Tree>
<Skills activeSkillSet="${stages.length}">${stages.map((skills, at) => `<SkillSet id="${at + 1}" title="${titles[at]}">${skills.map(skillXml).join('')}</SkillSet>`).join('')}</Skills>
<Items activeItemSet="1"><ItemSet id="1"/></Items></PathOfBuilding2>`
  return parsePob2Xml(xml, source)
}

const mainsOf = (made: Poe2Build): readonly (string | undefined)[] =>
  made.sets.skills.map(({ id }) => {
    const main = mainGroupOf(made, id)
    return main ? gemOfGroup(main) : undefined
  })

const BOW: readonly Skill[] = [
  ['Shroud', 2],
  ['Poisonburst Arrow', 1],
  ['Vine Arrow', 3],
  ['Herald of Plague', 0]
]
const DAGGERS: readonly Skill[] = [
  ['Herald of Chayula', 5],
  ['War Banner', 2],
  ['Tear Through Reality', 4],
  ['Whirling Blades', 4],
  ['Blade Vortex', 4]
]

it('never goes by a Herald or a dash when an attack with supports is there', () => {
  const made = build(PLANNER, 1, BOW, DAGGERS)
  expect(mainsOf(made)).toEqual(['Poisonburst Arrow', 'Whirling Blades'])
  expect(mainGemOf(made)).toBe('Whirling Blades')
})

it('tells the engine the same skill in every stage', () => {
  const made = build(PLANNER, 1, BOW, DAGGERS)
  expect(phasesOf(made).map(({ selection }) => engineSelection(made, selection))).toMatchObject([
    { skillSet: 1, mainSocketGroup: 2 },
    { skillSet: 2, mainSocketGroup: 4 }
  ])
  expect(defaultPhaseFromBuild(made).mainSocketGroup).toBe(4)
  expect(otherMainPlace(made)).toBe(4)
})

it('keeps the skill the file says, and that one in the other stages', () => {
  const made = build(
    FILE,
    5,
    [
      ['Whirling Blades', 5],
      ['Blade Vortex', 1]
    ],
    DAGGERS
  )
  expect(mainsOf(made)).toEqual(['Blade Vortex', 'Blade Vortex'])
  expect(otherMainPlace(made)).toBeUndefined()
})

it('leaves the engine with a main skill that is not in the list, as what an item gives', () => {
  const made = build(FILE, 9, DAGGERS)
  expect(otherMainPlace(made)).toBeUndefined()
  expect(defaultPhaseFromBuild(made).mainSocketGroup).toBe(9)
  const [stage] = made.sets.skills
  const selection = { treeIndex: 1, skillSetId: stage?.id ?? '', itemSetId: '1' } as const
  expect(engineSelection(made, { ...selection, weaponSet: 1 }).mainSocketGroup).toBe(9)
})

it('goes by the one with the most supports in a file with no order of a guide', () => {
  expect(mainsOf(build(FILE, 1, BOW))).toEqual(['Vine Arrow'])
})

it('stays with what the file says when no skill of it deals damage', () => {
  const auras: readonly Skill[] = [
    ['War Banner', 1],
    ['Herald of Plague', 2]
  ]
  expect(mainsOf(build(FILE, 1, auras))).toEqual(['War Banner'])
  // Nobody knows this one: it may be the main skill.
  expect(
    mainsOf(
      build(FILE, 1, [
        ['Skill Of Tomorrow', 0],
        ['Vine Arrow', 3]
      ])
    )
  ).toEqual(['Skill Of Tomorrow'])
})
