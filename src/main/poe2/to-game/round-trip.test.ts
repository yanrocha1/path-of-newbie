import { beforeAll, describe, expect, it } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import { phasesOf } from '../../../shared/poe2/build/phases'
import { savedSelection, type BuildSelection } from '../../../shared/poe2/build/build-view'
import { plannerBuild } from '../build/planner-build'
import { plannerGameDataReader, type PlannerGameData } from '../build/planner-game-data'
import { parsePob2Xml } from '../build/pob-parser'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import type { AcceptedGains } from './accepted-gains'
import { plannedFile } from './planner-text'

const NO_GAINS: AcceptedGains = { gem: () => undefined, points: {}, slots: new Set() }
const WHEN = '2026-01-01T00:00:00.000Z'

type Stage = {
  title: string
  points: readonly number[]
  first?: readonly number[]
  second?: readonly number[]
  str?: readonly number[]
  dex?: readonly number[]
  int?: readonly number[]
  /** Each skill and then its supports, by name. */
  skills?: readonly (readonly string[])[]
  helmet?: string
}

let game: PlannerGameData
beforeAll(async () => {
  game = await plannerGameDataReader(getPobEngineResourcePaths().pobRoot)()
})

/** Points one beside the other in the game's real tree, from where the class or ascendancy begins. */
function wayFrom(begins: string, count: number): number[] {
  const byId = new Map([...game.nodes.values()].map((node) => [node.id, node]))
  const start = [...game.starts].find(([, names]) => names.includes(begins))![0]
  const taken = new Set([start])
  const { ascendancy } = byId.get(start)!
  for (const from of taken) {
    for (const id of byId.get(from)!.links) {
      const node = byId.get(id)
      if (node?.ascendancy === ascendancy && !game.starts.has(id) && taken.size <= count) {
        taken.add(id)
      }
    }
  }
  return [...taken].slice(1)
}

const gemNamed = (name: string) => {
  const gem = [...game.gems.values()].find((one) => one.name === name)
  if (!gem) {
    throw new Error(`the game has no ${name}`)
  }
  return gem
}

function gemXml(name: string): string {
  const { gameId, variantId, skillId } = gemNamed(name)
  return `<Gem nameSpec="${name}" gemId="${gameId}" variantId="${variantId}" skillId="${skillId}" level="12" quality="10" enabled="true"/>`
}

/** An invented build as Path of Building saves one. */
function buildOf(
  who: { className: string; ascendancy: string; internal: string; classId: number },
  stages: readonly Stage[]
): Poe2Build {
  const list = (nodes: readonly number[] = []): string => nodes.join(',')
  const trees = stages.map(
    ({ title, points, first, second, str, dex, int }) =>
      `<Spec title="${title}" treeVersion="1_0" classInternalId="${who.classId}" ascendancyInternalId="${who.internal}" nodes="${list(points)}"><WeaponSet1 nodes="${list(first)}"/><WeaponSet2 nodes="${list(second)}"/><Overrides><AttributeOverride strNodes="${list(str)}" dexNodes="${list(dex)}" intNodes="${list(int)}"/></Overrides></Spec>`
  )
  const skills = stages.map(
    ({ title, skills: groups = [] }, at) =>
      `<SkillSet id="${at + 1}" title="${title}">${groups.map((names) => `<Skill enabled="true" mainActiveSkill="1">${names.map(gemXml).join('')}</Skill>`).join('')}</SkillSet>`
  )
  const sets = stages.map(
    ({ title, helmet }, at) =>
      `<ItemSet id="${at + 1}" title="${title}">${helmet ? '<Slot name="Helmet" itemId="1"/>' : ''}<Slot name="Ring 1" itemId="2"/></ItemSet>`
  )
  const last = stages.length
  return parsePob2Xml(
    `<PathOfBuilding2><Build level="90" targetVersion="0_1" className="${who.className}" ascendClassName="${who.ascendancy}" mainSocketGroup="1"/><Tree activeSpec="${last}">${trees.join('')}</Tree><Skills activeSkillSet="${last}">${skills.join('')}</Skills><Items activeItemSet="${last}"><Item id="1">
Rarity: UNIQUE
Abyssus
Goliath Greathelm
Implicits: 0
+25 to maximum Life
</Item><Item id="2">
Rarity: RARE
Invented Loop
Ruby Ring
Implicits: 0
+30 to maximum Life
</Item>${sets.join('')}</Items></PathOfBuilding2>`,
    { kind: 'file', importedAt: WHEN, fileName: 'Invented build.xml' }
  )
}

const write = (build: Poe2Build, notes: Record<string, string> = {}): string =>
  plannedFile(build, game, NO_GAINS)!.write(notes)

function readBack(text: string): Poe2Build {
  const { xml, plan } = plannerBuild(text, game)
  return parsePob2Xml(xml, { kind: 'planner', importedAt: WHEN, fileName: 'back.build', plan })
}

const sorted = (nodes: readonly number[]): number[] => [...new Set(nodes)].toSorted((a, b) => a - b)

/** What a stage has, whatever file it is read from. */
function heldIn(build: Poe2Build, { treeIndex, skillSetId, itemSetId }: BuildSelection) {
  const tree = build.sets.trees.find(({ index }) => index === treeIndex)!
  const { str, dex, int } = tree.attributeOverrides
  return {
    points: sorted([...tree.nodes, ...tree.weaponSet1Nodes, ...tree.weaponSet2Nodes]),
    first: sorted(tree.weaponSet1Nodes),
    second: sorted(tree.weaponSet2Nodes),
    attributes: [str, dex, int].map(sorted),
    skills: build.sets.skills
      .find(({ id }) => id === skillSetId)!
      .groups.map(({ gems }) => gems.map(({ name }) => name)),
    helmet: build.sets.items.find(({ id }) => id === itemSetId)!.slots.Helmet?.name ?? null
  }
}

const stagesIn = (build: Poe2Build) => {
  const phases = phasesOf(build)
  return phases.length > 0
    ? phases.map(({ selection }) => heldIn(build, selection))
    : [heldIn(build, savedSelection(build))]
}

/** What each stage was made of here, told without the app's own readers of the build. */
const made = ({
  points,
  first = [],
  second = [],
  str = [],
  dex = [],
  int = [],
  ...stage
}: Stage) => ({
  points: sorted([...points, ...first, ...second]),
  first: sorted(first),
  second: sorted(second),
  attributes: [str, dex, int].map(sorted),
  skills: stage.skills ?? [],
  helmet: stage.helmet ?? null
})

const attributesOf = (nodes: readonly number[]): number[] => {
  const giving = new Set(
    [...game.nodes.values()].flatMap(({ id, isAttribute }) => (isAttribute ? [id] : []))
  )
  return nodes.filter((node) => giving.has(node))
}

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
    expect(stagesIn(back).map(byName)).toEqual(stages.map(made).map(byName))
    expect(phasesOf(back).map(({ level, until }) => [level, until])).toEqual([
      [1, 29],
      [30, 59],
      [60, 100]
    ])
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
    expect(stagesIn(back)).toEqual(stages.map(made))
    // Read once more from what the reader made of it, nothing is lost either.
    expect(stagesIn(readBack(write(back)))).toEqual(stages.map(made))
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
    const planned = plannedFile(build, game, NO_GAINS)!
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
    expect(plannedFile(empty, game, NO_GAINS)).toBeNull()
  })

  it('knows a gem by its name alone, and carries what the author wrote about a point', () => {
    const way = wayFrom('Witch', 5)
    const made = buildOf(
      { className: 'Witch', ascendancy: 'Lich', internal: 'Witch3', classId: 1 },
      [{ title: 'Default', points: way, skills: [['Contagion', 'Swift Affliction II']] }]
    )
    const nameless = JSON.parse(JSON.stringify(made).replace(/"gemId":"[^"]*"/g, '"gemId":""'))
    const byName = plannedFile(nameless as Poe2Build, game, NO_GAINS)!
    expect(byName.look.left.gemsUnknown).toBe(0)
    expect(stagesIn(readBack(byName.write({})))[0]?.skills).toEqual([
      ['Contagion', 'Swift Affliction II']
    ])

    const planner = JSON.parse(write(made))
    planner.passives[0].additional_text = 'Take it early'
    const { points } = plannedFile(readBack(JSON.stringify(planner)), game, NO_GAINS)!.look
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
    const { look, write: writing } = plannedFile(build, game, NO_GAINS)!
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
    const { look, write: writing } = plannedFile(build, game, NO_GAINS)!
    expect(writing({})).not.toContain(gemNamed('Swift Affliction II').gameId)
    expect(look.left.supports).toEqual(['Swift Affliction II'])
  })

  it('tells the points of an ascendancy the character left behind', () => {
    const own = wayFrom('Lich', 3)
    const build = buildOf(
      { className: 'Witch', ascendancy: 'Infernalist', internal: 'Witch1', classId: 1 },
      [
        { title: 'Level 1-59', points: [...wayFrom('Witch', 5), ...wayFrom('Infernalist', 2)] },
        { title: 'Level 60-100', points: [...wayFrom('Witch', 9), ...own] }
      ]
    )
    const { look } = plannedFile(build, game, NO_GAINS)!
    expect(look.left.points).toBe(own.length)
    expect(look.points.filter(({ node }) => own.includes(node))).toEqual([])
  })

  it('gives only the fields the game’s own files have, and the words of each entry', () => {
    const build = buildOf(
      { className: 'Witch', ascendancy: 'Lich', internal: 'Witch3', classId: 1 },
      [{ title: 'Default', points: wayFrom('Witch', 3), skills: [['Contagion']], helmet: 'x' }]
    )
    const { look } = plannedFile(build, game, NO_GAINS)!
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
      expect(stagesIn(back)).toEqual(stages.map(made))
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
    const { points } = plannedFile(build, game, NO_GAINS)!.look
    expect(
      points
        .filter((point) => point.node === node)
        .map(({ from, to, attribute }) => [from, to, attribute])
    ).toEqual([
      [1, 29, null],
      [30, 59, 'str'],
      [60, 100, 'int']
    ])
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
      const { skills } = plannedFile(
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
        ]),
        game,
        NO_GAINS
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
        plannedFile(build, game, gains)!.look.items.map(({ unique, why }) => [unique, why?.from])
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
      const { skills } = plannedFile(build, game, { ...NO_GAINS, gem: () => gains })!.look
      expect(
        skills.flatMap(({ supports }) => supports.map(({ from, why }) => [from, why?.from]))
      ).toEqual(
        expect.arrayContaining([
          [1, undefined],
          [30, 'swap']
        ])
      )
    })
  })
})
