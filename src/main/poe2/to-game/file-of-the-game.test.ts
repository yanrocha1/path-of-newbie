import { beforeAll, describe, expect, it } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import type { AcceptedGains } from './accepted-gains'
import {
  NO_GAINS,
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
  fileOf,
  tree
} from './round-trip.test-support'

describe('a build written for the game and read again', () => {
  it('tells the points of an ascendancy the character left behind', () => {
    const own = wayFrom('Lich', 3)
    const build = buildOf(
      { className: 'Witch', ascendancy: 'Infernalist', internal: 'Witch1', classId: 1 },
      [
        { title: 'Level 1-59', points: [...wayFrom('Witch', 5), ...wayFrom('Infernalist', 2)] },
        { title: 'Level 60-100', points: [...wayFrom('Witch', 9), ...own] }
      ]
    )
    const { look } = fileOf(build)!
    expect(look.left.points).toBe(own.length)
    expect(look.points.filter(({ node }) => own.includes(node))).toEqual([])
  })

  it('gives only the fields the game’s own files have, and the words of each entry', () => {
    const build = buildOf(
      { className: 'Witch', ascendancy: 'Lich', internal: 'Witch3', classId: 1 },
      [{ title: 'Default', points: wayFrom('Witch', 3), skills: [['Contagion']], helmet: 'x' }]
    )
    const { look } = fileOf(build)!
    const file = JSON.parse(write(build, { [look.skills[0]!.key]: 'Dano <b>{caos}\nem área' }))
    const fields = (some: readonly object[]): string[] => [...new Set(some.flatMap(Object.keys))]
    expect(Object.keys(file)).toEqual([
      'name',
      'ascendancy',
      'passives',
      'skills',
      'inventory_slots'
    ])
    expect(fields(file.passives).toSorted()).toEqual(['id', 'level_interval'])
    expect(file.skills).toEqual([
      {
        id: gemNamed('Contagion').gameId,
        level_interval: [1, 100],
        additional_text: 'Dano caos\nem área'
      }
    ])
    expect(file.inventory_slots).toEqual([
      { inventory_id: 'Helm1', unique_name: 'Abyssus', level_interval: [1, 100] },
      {
        inventory_id: 'Ring1',
        level_interval: [1, 100],
        additional_text: 'Ruby Ring\n+30 to maximum Life'
      }
    ])
  })

  it('is recognised with every ascendancy, two sets of weapons and points away from the way', () => {
    expect(game.ascendancies.size).toBeGreaterThan(20)
    for (const [
      internal,
      { className, ascendancy, classInternalId, beginsAs }
    ] of game.ascendancies) {
      const way = wayFrom(className, 30)
      // As a jewel lets somebody take them.
      const far = [...game.nodes.values()]
        .filter(({ id, ascendancy: of }) => !of && !way.includes(id) && !game.starts.has(id))
        .slice(-2)
        .map(({ id }) => id)
      const given = attributesOf(way.slice(0, 20)).slice(0, 1)
      const stages: Stage[] = [
        { title: 'Level 1-39', points: way.slice(0, 20), str: given, skills: [['Contagion']] },
        {
          title: 'Level 40-100',
          points: [...way.slice(0, 20), ...wayFrom(beginsAs ?? ascendancy!, 4), ...far],
          first: way.slice(20, 25),
          second: way.slice(25, 30),
          str: given,
          skills: [['Contagion'], ['Boneshatter']]
        }
      ]
      const who = { className, ascendancy: ascendancy!, internal, classId: classInternalId }
      const back = readBack(write(buildOf(who, stages)))
      expect(back.character).toMatchObject({ className, ascendancy })
      expect(stagesIn(back, [39, 100])).toEqual(stages.map(made))
    }
  })

  it('gives each stage its own attribute of the same point', () => {
    const way = wayFrom('Witch', 40)
    const [node] = attributesOf(way)
    const build = buildOf(
      { className: 'Witch', ascendancy: 'Lich', internal: 'Witch3', classId: 1 },
      [
        { title: 'Level 1-29', points: way },
        { title: 'Level 30-59', points: way, str: [node!] },
        { title: 'Level 60-100', points: way, int: [node!] }
      ]
    )
    const { points } = fileOf(build)!.look
    expect(
      points.filter((point) => point.node === node).map(({ to, attribute }) => [to, attribute])
    ).toEqual([
      [29, null],
      [59, 'str'],
      [100, 'int']
    ])
  })

  it('puts a keystone of one set of weapons with every weapon, as the game does', () => {
    const keystone = Object.values(tree.nodes).find(({ kind }) => kind === 'keystone')!.id
    const way = wayFrom('Warrior', 12)
    const build = buildOf(
      { className: 'Warrior', ascendancy: 'Titan', internal: 'Warrior1', classId: 6 },
      [{ title: 'Default', points: way.slice(0, 10), first: [way[10]!, keystone] }]
    )
    const { points } = fileOf(build)!.look
    expect(points.filter(({ weaponSet }) => weaponSet !== 0).map(({ node }) => node)).toEqual([
      way[10]
    ])
    expect(points.find(({ node }) => node === keystone)?.weaponSet).toBe(0)
  })

  it('says where the build came from, and what was written about it', () => {
    const made = buildOf(
      { className: 'Witch', ascendancy: 'Lich', internal: 'Witch3', classId: 1 },
      [{ title: 'Default', points: wayFrom('Witch', 3) }]
    )
    const url = 'https://example.com/invented'
    const file = JSON.parse(
      write(
        {
          ...made,
          source: { kind: 'link', site: 'rentry.co', url, importedAt: '2026-01-01T00:00:00.000Z' }
        },
        { about: 'Uma <b>{build} inventada' }
      )
    )
    expect(file).toMatchObject({ link: url, description: 'Uma build inventada' })
    expect(file).not.toHaveProperty('author')
  })

  describe('the reasons', () => {
    const planner = (skills: object[], items: object[] = []): Poe2Build =>
      readBack(JSON.stringify({ ascendancy: 'Witch3', skills, inventory_slots: items }))
    const swift = (more: object) => ({ id: gemNamed('Swift Affliction II').gameId, ...more })
    let contagion: string
    let drain: string
    beforeAll(() => {
      contagion = gemNamed('Contagion').gameId
      drain = gemNamed('Essence Drain').gameId
    })

    it('leave the author’s words with the gem and the levels they were written for', () => {
      const { skills } = fileOf(
        planner([
          {
            id: contagion,
            level_interval: [1, 29],
            additional_text: 'Early words'
          },
          {
            id: contagion,
            level_interval: [30, 100],
            additional_text: 'Late words',
            support_skills: [swift({ additional_text: 'Only for contagion' })]
          },
          { id: drain, support_skills: [swift({})] }
        ])
      )!.look
      const told = skills.map(({ name, from, to, why, supports }) => [
        name,
        from,
        to,
        why?.from === 'author' ? why.text : null,
        supports.map((one) => (one.why?.from === 'author' ? one.why.text : null))
      ])
      expect(told).toHaveLength(3)
      expect(told).toEqual(
        expect.arrayContaining([
          ['Contagion', 1, 29, 'Early words', []],
          ['Contagion', 30, 100, 'Late words', ['Only for contagion']],
          ['Essence Drain', 1, 100, null, [null]]
        ])
      )
    })

    it('do not give a piece the words about the one a swap took away', () => {
      const build = planner(
        [{ id: contagion }],
        [{ inventory_id: 'Helm1', unique_name: 'Abyssus', additional_text: 'Hits hard' }]
      )
      const helmets = (gains: AcceptedGains) =>
        fileOf(build, gains)!.look.items.map(({ unique, why }) => [unique, why?.from])
      expect(helmets(NO_GAINS)).toEqual([['Abyssus', 'author']])
      expect(helmets({ ...NO_GAINS, slots: new Set(['helmet']) })).toEqual([['Abyssus', undefined]])
    })

    it('say a swap brought a gem only in the stage it changed', () => {
      const build = buildOf(
        { className: 'Witch', ascendancy: 'Lich', internal: 'Witch3', classId: 1 },
        [
          { title: 'Level 1-29', points: [], skills: [['Contagion', 'Swift Affliction II']] },
          { title: 'Level 30-100', points: [], skills: [['Contagion', 'Swift Affliction II']] }
        ]
      )
      const gains = [{ stat: 'damage', before: 10, after: 20 }] as const
      const { skills } = fileOf(build, { ...NO_GAINS, gem: () => gains })!.look
      expect(
        skills.flatMap(({ supports }) => supports.map(({ to, why }) => [to, why?.from]))
      ).toEqual(
        expect.arrayContaining([
          [29, undefined],
          [100, 'swap']
        ])
      )
    })
  })
})
