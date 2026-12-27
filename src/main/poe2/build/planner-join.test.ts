import { describe, expect, it } from 'vitest'
import { attributeOfPoint, orderParts } from '../../../shared/poe2/build'
import { phaseAtLevel, phasesOf } from '../../../shared/poe2/build/phases'
import { parsePob2Xml } from './pob-parser'
import { buildOfPlanner, plannerBuild } from './planner-build'
import { readPlannerFile, type PlannerFile } from './planner-file'
import { factsOf, joinPlanner } from './planner-join'
import { CONTAGION, GAME, SWIFT } from './pretend-game.test-support'

const file = (parts: object): PlannerFile =>
  readPlannerFile(JSON.stringify({ name: 'Invented', ascendancy: 'Witch3', ...parts }))
const joined = (...phases: [level: number, file: PlannerFile][]) => {
  const { file: one, begins } = joinPlanner(phases.map(([level, of]) => ({ level, file: of })))
  const { xml, plan } = buildOfPlanner(one, GAME, begins)
  const source = { kind: 'planner', importedAt: 'invented', fileName: 'x.build', plan } as const
  const build = parsePob2Xml(xml, source)
  /** What somebody of this level is shown. */
  const at = (level: number) => {
    const { selection } = phaseAtLevel(phasesOf(build), level)!
    const gems = build.sets.skills.find(({ id }) => id === selection.skillSetId)!
    const items = build.sets.items.find(({ id }) => id === selection.itemSetId)!
    return {
      points: build.sets.trees[selection.treeIndex - 1]!.nodes,
      gems: gems.groups.flatMap((group) => group.gems.map(({ name }) => name)),
      items: Object.keys(items.slots)
    }
  }
  return { build, plan, at }
}

const EARLY = file({ ascendancy: 'Witch', passives: ['p1', 'p2', 'p3'], skills: [CONTAGION] })
const MIDDLE = file({
  passives: ['p1', 'p2', 'p4'],
  skills: [{ id: CONTAGION, support_skills: [SWIFT] }]
})
const LATE = file({
  passives: ['p1', 'p4', 'p5'],
  skills: [{ id: CONTAGION, support_skills: [SWIFT] }],
  inventory_slots: [{ inventory_id: 'Helm1', unique_name: 'Abyssus' }]
})

describe('the files of one guide as one build', () => {
  it('goes from one phase to the next at its level, whatever the order they came in', () => {
    const { build, at } = joined([90, LATE], [1, EARLY], [20, MIDDLE])
    expect(build.sets.trees.map(({ title }) => title)).toEqual([
      'Level 1-19',
      'Level 20-89',
      'Level 90-100'
    ])
    expect(at(19)).toEqual({ points: [1, 2, 3], gems: ['Contagion'], items: [] })
    expect(at(20)).toEqual({
      points: [1, 2, 4],
      gems: ['Contagion', 'Swift Affliction'],
      items: []
    })
    expect(at(89).items).toEqual([])
    expect(at(90)).toEqual({
      points: [1, 4, 5],
      gems: ['Contagion', 'Swift Affliction'],
      items: ['Helmet']
    })
    // The ascendancy of the later ones is the character's.
    expect(build.character).toMatchObject({ className: 'Witch', ascendancy: 'Lich' })
  })

  it('tells when each point is given back', () => {
    const { plan } = joined([1, EARLY], [20, MIDDLE], [90, LATE])
    expect(plan.points.map(({ node, from, to }) => [node, from, to])).toEqual([
      [1, 1, 100],
      [2, 1, 89],
      [3, 1, 19],
      [4, 20, 100],
      [5, 90, 100]
    ])
  })

  it('begins a stage with each phase, however many the files have of their own', () => {
    const steps = Array.from({ length: 30 }, (_, index) => ({
      id: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'][index % 6],
      level_interval: [index * 3 + 1, index * 3 + 3]
    }))
    const { build } = joined([1, file({ passives: steps })], [37, MIDDLE], [71, LATE])
    const begins = phasesOf(build).map(({ level }) => level)
    expect(begins.length).toBeLessThanOrEqual(10)
    expect(begins).toEqual(expect.arrayContaining([1, 37, 71]))
  })

  it('counts nothing of a phase after the next one begins, nor before its own level', () => {
    const { at } = joined(
      [
        1,
        file({
          passives: ['p1', { id: 'p2', level_interval: [10, 100] }],
          skills: [{ id: CONTAGION, support_skills: [{ id: SWIFT, level_interval: [40, 100] }] }]
        })
      ],
      [30, file({ passives: ['p4', { id: 'p5', level_interval: [1, 9] }], skills: [CONTAGION] })]
    )
    expect(at(29).points).toEqual([1, 2])
    // The support of level 40 never comes: the next phase does not have it.
    expect(at(29).gems).toEqual(['Contagion'])
    expect(at(100)).toEqual({ points: [4], gems: ['Contagion'], items: [] })
  })

  it('keeps what a file had last when its own levels ended before', () => {
    const ended = file({
      passives: [{ id: 'p4', level_interval: [1, 15] }],
      skills: [{ id: CONTAGION, support_skills: [{ id: SWIFT, level_interval: [1, 15] }] }]
    })
    expect(joined([1, EARLY], [20, ended]).at(50).points).toEqual([4])
    // And one the person put before its own levels has what it begins with.
    const later = file({ passives: [{ id: 'p6', level_interval: [60, 100] }] })
    expect(joined([1, EARLY], [20, later], [50, LATE]).at(30).points).toEqual([6])
  })

  it('keeps the attribute each phase asks of the same point', () => {
    const asking = (words: string) =>
      file({ passives: ['p1', { id: 'p5', additional_text: `<${words}>` }] })
    const [str, int] = ['str>Strength</str', 'int>Intelligence</int'].map(asking)
    const { build } = joined([1, str!], [41, int!])
    expect(build.sets.trees.map(({ attributeOverrides }) => attributeOverrides)).toMatchObject([
      { str: [5], int: [] },
      { str: [], int: [5] }
    ])
  })

  it('gives a phase that does not say the attribute that of the nearest one that does', () => {
    const [str, none, int] = ['Strength', '', 'Intelligence'].map((words) =>
      file({ passives: ['p1', { id: 'p5', additional_text: words }] })
    )
    const chosen = (...phases: Parameters<typeof joined>) => {
      const { build, plan } = joined(...phases)
      expect(plan.attributesUnsaid).toBe(0)
      return build.sets.trees.map(({ attributeOverrides }) =>
        attributeOfPoint(attributeOverrides, 5)
      )
    }
    expect(chosen([1, none!], [41, none!], [81, int!])).toEqual(['int', 'int', 'int'])
    // As near to both: the one before is what the person already has.
    expect(chosen([1, str!], [41, none!], [81, int!])).toEqual(['str', 'str', 'int'])
    expect(joined([1, none!], [41, none!]).plan.attributesUnsaid).toBe(1)
  })

  it('leaves a file alone as it was', () => {
    const text = JSON.stringify({
      ascendancy: 'Witch3',
      passives: ['p1', { id: 'p2', level_interval: [40, 100] }],
      skills: [CONTAGION]
    })
    const { file: one, begins } = joinPlanner([{ file: readPlannerFile(text), level: 1 }])
    expect(buildOfPlanner(one, GAME, begins)).toEqual(plannerBuild(text, GAME))
  })
})

describe('what a file says of itself', () => {
  const facts = (name: string, parts: object, fileName = 'x.build') =>
    factsOf(file(parts), { id: name, name, fileName, guide: '' }, GAME)

  it('takes its level from its points, and from nothing that is there all the time', () => {
    const from20 = ['p1', 'p2'].map((id) => ({ id, level_interval: [20, 100] }))
    expect(facts('Minions (level 22)', { passives: from20, skills: [CONTAGION] })).toMatchObject({
      fileLevel: 20,
      nameLevel: 22,
      points: 2,
      className: 'Witch',
      lastLevel: null
    })
    expect(facts('Mid', { passives: ['p1'] })).toMatchObject({ fileLevel: null, nameLevel: null })
    const way = [1, 4, 9, 14].map((from, at) => ({ id: `p${at + 1}`, level_interval: [from, 100] }))
    expect(facts('Way', { passives: way }).fileLevel).toBe(1)
    expect(
      facts('Part', { passives: [{ id: 'p1', level_interval: [1, 20] }] }, 'Part_1-30.build')
    ).toMatchObject({ lastLevel: 20, nameLevel: 1 })
  })

  it('counts the points of the tree it ends with, and not those of the ascendancy', () => {
    const passives = [
      'p1',
      { id: 'p2', level_interval: [1, 10] },
      { id: 'p3', weapon_set: 1 },
      { id: 'p4', weapon_set: 2 },
      'a1',
      'lich',
      'witch'
    ]
    expect(facts('Any', { passives }).points).toBe(2)
  })

  it('puts five files without a level in the order of their points', () => {
    const ids = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']
    const parts = [4, 2, 6, 1, 3].map((count) =>
      facts(`Phase ${'abcdef'[count]}`, { passives: ids.slice(0, count) })
    )
    expect(orderParts(parts).map(({ points }) => points)).toEqual([1, 2, 3, 4, 6])
  })
})
