import { describe, expect, it } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import { parsePob2Xml } from '../build/pob-parser'
import {
  WHEN,
  type Stage,
  wayFrom,
  gemNamed,
  buildOf,
  write,
  readBack,
  stagesIn,
  made,
  attributesOf,
  game,
  fileOf
} from './round-trip.test-support'

describe('a build written for the game and read again', () => {
  it('is the same for a witch with an ascendancy, attributes and three stages', () => {
    const way = wayFrom('Witch', 40)
    const own = wayFrom('Lich', 4)
    const [one, two, three] = attributesOf(way)
    expect(three).toBeDefined()
    const stages: Stage[] = [
      { title: 'Level 1-29', points: way.slice(0, 10), skills: [['Contagion']] },
      {
        title: 'Level 30-59',
        points: [...way.slice(0, 25), ...own.slice(0, 2)],
        skills: [['Contagion', 'Swift Affliction II'], ['Essence Drain']]
      },
      {
        title: 'Endgame',
        points: [...way, ...own],
        skills: [['Essence Drain', 'Swift Affliction II'], ['Contagion']],
        helmet: 'Abyssus'
      }
    ].map((stage) => {
      const has = (node: number | undefined): number[] =>
        node !== undefined && stage.points.includes(node) ? [node] : []
      return { ...stage, str: has(one), dex: has(two), int: has(three) }
    })
    const build = buildOf(
      { className: 'Witch', ascendancy: 'Lich', internal: 'Witch3', classId: 1 },
      stages
    )
    const back = readBack(write(build))
    expect(back.character).toMatchObject({ className: 'Witch', ascendancy: 'Lich' })
    const byName = (stage: ReturnType<typeof made>) => ({
      ...stage,
      skills: stage.skills.toSorted((a, b) => a[0]!.localeCompare(b[0]!))
    })
    expect(stagesIn(back, [29, 59, 100]).map(byName)).toEqual(stages.map(made).map(byName))
    // The first skill of the file is the main one.
    expect(stagesIn(back).at(-1)?.skills[0]?.[0]).toBe('Essence Drain')
  })

  it('is the same for a warrior who changes between two sets of weapons', () => {
    const way = wayFrom('Warrior', 30)
    const stages: Stage[] = [
      { title: 'Level 1-39', points: way.slice(0, 12), skills: [['Rolling Slam']] },
      {
        title: 'Level 40-100',
        points: way.slice(0, 20),
        first: way.slice(20, 25),
        second: way.slice(25, 30),
        skills: [['Rolling Slam'], ['Boneshatter']]
      }
    ]
    const build = buildOf(
      { className: 'Warrior', ascendancy: 'Titan', internal: 'Warrior1', classId: 6 },
      stages
    )
    const text = write(build)
    const back = readBack(text)
    expect(back.character).toMatchObject({ className: 'Warrior', ascendancy: 'Titan' })
    expect(stagesIn(back, [39, 100])).toEqual(stages.map(made))
    // Read once more from what the reader made of it, nothing is lost either.
    expect(stagesIn(readBack(write(back)), [39, 100])).toEqual(stages.map(made))
  })

  it('is the same for a mercenary with no ascendancy, one stage and one gem', () => {
    const stage: Stage = {
      title: 'Default',
      points: wayFrom('Mercenary', 5),
      skills: [['Armour Piercing Rounds']]
    }
    const build = buildOf(
      { className: 'Mercenary', ascendancy: 'None', internal: '', classId: 3 },
      [stage]
    )
    const planned = fileOf(build)!
    expect(planned.look.left.ascendancy).toBe(true)
    expect(JSON.parse(planned.write({}))).not.toHaveProperty('ascendancy')
    const back = readBack(planned.write({}))
    expect(stagesIn(back)).toEqual([made(stage)])
  })

  it('is written with nothing but points, and not at all when empty', () => {
    const who = { className: 'Ranger', ascendancy: 'Deadeye', internal: 'Ranger1', classId: 0 }
    const stage: Stage = { title: 'Default', points: wayFrom('Ranger', 3) }
    const { classId: _classId, ...rest } = who
    const classId = game.classes.get('Ranger')!.classInternalId
    expect(stagesIn(readBack(write(buildOf({ ...rest, classId }, [stage]))))).toEqual([made(stage)])
    const xml = `<PathOfBuilding2><Build level="1" targetVersion="0_1" className="Ranger" ascendClassName="None" mainSocketGroup="1"/><Tree activeSpec="1"><Spec treeVersion="1_0" classInternalId="${classId}" nodes=""/></Tree><Skills activeSkillSet="1"><SkillSet id="1"/></Skills><Items activeItemSet="1"><ItemSet id="1"/></Items></PathOfBuilding2>`
    const empty = parsePob2Xml(xml, { kind: 'file', importedAt: WHEN, fileName: 'x.xml' })
    expect(fileOf(empty)).toBeNull()
  })

  it('knows a gem by its name alone, and carries what the author wrote about a point', () => {
    const way = wayFrom('Witch', 5)
    const made = buildOf(
      { className: 'Witch', ascendancy: 'Lich', internal: 'Witch3', classId: 1 },
      [{ title: 'Default', points: way, skills: [['Contagion', 'Swift Affliction II']] }]
    )
    const nameless = JSON.parse(JSON.stringify(made).replace(/"gemId":"[^"]*"/g, '"gemId":""'))
    const byName = fileOf(nameless as Poe2Build)!
    expect(byName.look.left.gemsUnknown).toBe(0)
    expect(stagesIn(readBack(byName.write({})))[0]?.skills).toEqual([
      ['Contagion', 'Swift Affliction II']
    ])

    const planner = JSON.parse(write(made))
    planner.passives[0].additional_text = 'Take it early'
    const { points } = fileOf(readBack(JSON.stringify(planner)))!.look
    expect(points.flatMap(({ why }) => why ?? [])).toEqual([
      { from: 'author', text: 'Take it early' }
    ])
  })

  it('leaves out and tells the gems the format does not take', () => {
    const build = buildOf(
      { className: 'Witch', ascendancy: 'Lich', internal: 'Witch3', classId: 1 },
      [
        {
          title: 'Default',
          points: wayFrom('Witch', 3),
          skills: [['Cast on Critical', 'Contagion', 'Swift Affliction II']]
        }
      ]
    )
    const { look, write: writing } = fileOf(build)!
    expect(look.left.metaGems).toEqual(['Cast on Critical'])
    const text = writing({})
    expect(text).not.toContain(gemNamed('Cast on Critical').gameId)
    expect(stagesIn(readBack(text))[0]?.skills).toEqual([['Contagion', 'Swift Affliction II']])
  })

  it('tells the supports whose skill does not go', () => {
    const build = buildOf(
      { className: 'Witch', ascendancy: 'Lich', internal: 'Witch3', classId: 1 },
      [
        {
          title: 'Default',
          points: wayFrom('Witch', 3),
          skills: [['Cast on Critical', 'Swift Affliction II'], ['Contagion']]
        }
      ]
    )
    const { look, write: writing } = fileOf(build)!
    expect(writing({})).not.toContain(gemNamed('Swift Affliction II').gameId)
    expect(look.left.supports).toEqual(['Swift Affliction II'])
  })
})
