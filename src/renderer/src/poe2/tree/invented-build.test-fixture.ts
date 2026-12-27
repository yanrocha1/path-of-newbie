import type { Poe2Build, Poe2BuildItem, Poe2TreeSpec } from '../../../../shared/poe2/build'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'

const WITCH_START = 54447
/** A small one, beside where she starts. */
const FIRST_POINT = 4739
const LICH = [
  'Lich',
  'Eternal Life',
  'Soulless Form',
  'Price of Power',
  'Crystalline Phylactery'
] as const

/** The shortest way from the points already there to another one, as a person would walk it. */
function wayTo(tree: Poe2CompactTree, from: ReadonlySet<number>, to: number): readonly number[] {
  const before = new Map<number, number | null>([...from].map((id) => [id, null]))
  const line = [...from]
  for (const id of line) {
    if (id === to) {
      break
    }
    const node = tree.nodes[String(id)]
    for (const next of node?.edges ?? []) {
      const other = tree.nodes[String(next)]
      const isStart = other?.kind === 'class-start' || other?.kind === 'ascendancy-start'
      if (other && !before.has(next) && !isStart && other.ascendancy === node?.ascendancy) {
        before.set(next, id)
        line.push(next)
      }
    }
  }
  const way: number[] = []
  for (let id = before.has(to) ? to : null; id !== null; id = before.get(id) ?? null) {
    way.push(id)
  }
  return way
}

function nearest(
  tree: Poe2CompactTree,
  kind: string,
  x: number,
  y: number,
  count: number
): number[] {
  return Object.values(tree.nodes)
    .filter((node) => node.kind === kind && !node.ascendancy)
    .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))
    .slice(0, count)
    .map(({ id }) => id)
}

function attributesOf(
  tree: Poe2CompactTree,
  placed: ReadonlySet<number>
): Poe2TreeSpec['attributeOverrides'] {
  const free = [...placed].filter((id) => tree.nodes[String(id)]?.name === 'Attribute')
  const of = (rest: number): number[] => free.filter((_, index) => index % 5 === rest)
  return { int: [...of(0), ...of(1), ...of(2)], dex: of(3), str: of(4) }
}

function jewel(id: string, name: string, base: string, line: string): Poe2BuildItem {
  return {
    id,
    name,
    base,
    rarity: 'RARE',
    itemLevel: 70,
    levelReq: null,
    quality: null,
    corrupted: false,
    enchantLines: [],
    runeLines: [],
    implicitLines: [],
    explicitLines: [line],
    lines: [line]
  }
}

/** Stages of an invented witch by the names of their points, from the first levels to the last. */
const STAGES = [
  ['Level 12', ['Raw Power', 'Pure Energy', 'Open Mind']],
  [
    'Level 40',
    [
      'Practiced Signs',
      'Rapid Recharge',
      'Affliction Enforcer',
      'Mana Blessing',
      'Emboldening Lead'
    ]
  ],
  [
    'Level 70',
    [
      'Dampening Shield',
      'Infused Flesh',
      'Critical Overload',
      'Efficient Casting',
      'Gravedigger',
      'Breath of Ice',
      'Flow of Life',
      'Potent Incantation',
      'Mind Over Matter',
      'Eternal Life'
    ]
  ],
  [
    'Level 90-100',
    [
      'Chaos Inoculation',
      'Soul Bloom',
      'Exploit the Elements',
      'Spiral into Mania',
      'Lingering Horror',
      'Necrotised Flesh',
      'Deadly Swarm',
      'Crystalline Flesh',
      'Heavy Buffer',
      'Shattering',
      'Bolstering Presence',
      'Sudden Escalation',
      'Alternating Current',
      'Hallowed',
      'Self Mortification',
      'Echoing Frost',
      'Madness in the Bones',
      'Price of Power',
      'Soulless Form'
    ]
  ]
] as const

/** Among the longest names of the tree, of every kind, to see what they do to a narrow column. */
const LONG_NAMES = [
  [
    'Level 1-90',
    [
      'First Principle of the Hollow',
      'First Teachings of the Keeper',
      'Cower Before the First Ones',
      "Dread Engineer's Concoction",
      'Long Distance Relationship',
      'Evocational Practitioner',
      'Withering Disintegration',
      'Crystallised Immunities',
      'Oath of the Brotherhood',
      'Altered Brain Chemistry',
      'Commandments of Silence',
      'Spiral into Depression',
      'Turn the Clock Forward',
      'Morgana, the Storm Seer',
      'Eternal Life',
      'Blackened Heart',
      'Raw Power',
      'Mana Blessing',
      'Bolstering Presence'
    ]
  ]
] as const

/** How many stages the witch of each level has, and which of them she is in. */
const WITCHES = {
  2: { stages: 1, now: 1 },
  12: { stages: 1, now: 1 },
  45: { stages: 4, now: 2 },
  95: { stages: 4, now: 4 }
} as const

/** The same witch from her first point to the last ones. */
export function inventedWitch(
  tree: Poe2CompactTree,
  level: keyof typeof WITCHES,
  names: 'usual' | 'long' = 'usual'
): Poe2Build {
  const build = inventedBuild(tree)
  const idOf = (name: string): number =>
    Object.values(tree.nodes).find((node) => node.name === name)?.id ?? 0
  const placed = new Set([WITCH_START])
  const { stages, now } = names === 'long' ? { stages: 1, now: 1 } : WITCHES[level]
  const story: readonly (readonly [string, readonly string[]])[] =
    names === 'long' ? LONG_NAMES : STAGES
  const trees = story.slice(0, stages).map(([title, goals], place) => {
    if (place === 2 || names === 'long') {
      placed.add(idOf(LICH[0]))
    }
    goals.forEach((name) => wayTo(tree, placed, idOf(name)).forEach((step) => placed.add(step)))
    return {
      ...build.sets.trees[0]!,
      index: place + 1,
      title,
      // Her very first point is one without a name.
      nodes: level === 2 ? [WITCH_START, FIRST_POINT] : [...placed],
      attributeOverrides: attributesOf(tree, placed),
      sockets: level === 95 ? build.sets.trees[2]!.sockets : {}
    }
  })
  return {
    ...build,
    source: { kind: 'file', importedAt: 'invented', fileName: `invented-${level}.xml` },
    character: { ...build.character, ascendancy: level < 45 ? '' : 'Lich', level },
    sets: {
      ...build.sets,
      items: level < 45 ? [] : build.sets.items,
      trees,
      activeTreeIndex: now
    }
  }
}

/** An invented Lich with three stages, each walking further than the one before. */
export function inventedBuild(tree: Poe2CompactTree): Poe2Build {
  const idOf = (name: string): number =>
    Object.values(tree.nodes).find((node) => node.name === name)?.id ?? 0
  const sockets = [28544, 25809].filter((id) => tree.nodes[String(id)])
  const [lich, ...ascended] = LICH.map(idOf)
  const goals = [
    [...nearest(tree, 'notable', 500, -3600, 6), ...ascended.slice(0, 1)],
    [...sockets, idOf('Pain Attunement'), idOf('Ritual Cadence'), ...ascended.slice(1, 3)],
    [
      ...nearest(tree, 'notable', 5200, -7600, 9),
      idOf('Chaos Inoculation'),
      idOf('Eldritch Battery'),
      ...ascended.slice(3)
    ]
  ]
  const placed = new Set([WITCH_START, lich ?? 0])
  const titles = ['Level 40', 'Level 70', 'Endgame']
  const trees = goals.map((goal, place): Poe2TreeSpec => {
    goal.forEach((id) => wayTo(tree, placed, id).forEach((step) => placed.add(step)))
    return {
      index: place + 1,
      title: titles[place] ?? '',
      treeVersion: '1_0',
      classId: 0,
      ascendClassId: 0,
      nodes: [...placed],
      weaponSet1Nodes: [],
      weaponSet2Nodes: [],
      attributeOverrides: attributesOf(tree, placed),
      sockets: place > 0 ? { [String(sockets[0])]: '1', [String(sockets[1])]: '2' } : {}
    }
  })
  const jewels = {
    [String(sockets[0])]: jewel('1', 'Invented Gleam', 'Sapphire', '12% increased maximum Mana'),
    [String(sockets[1])]: jewel('2', 'Invented Spark', 'Ruby', '9% increased Fire Damage')
  }
  return {
    schemaVersion: 1,
    source: { kind: 'file', importedAt: 'invented', fileName: 'invented-lich.xml' },
    character: {
      className: 'Witch',
      ascendancy: 'Lich',
      level: 72,
      mainSocketGroup: 1,
      targetVersion: '0_1'
    },
    sets: {
      items: [
        { id: '1', title: 'Default', weaponSet: 1, slots: {}, jewelSockets: jewels, runes: {} }
      ],
      activeItemSetId: '1',
      skills: [{ id: '1', title: 'Default', groups: [] }],
      activeSkillSetId: '1',
      trees,
      activeTreeIndex: 2,
      configs: [{ id: '1', title: 'Default', inputs: [], placeholders: [], customModifiers: null }],
      activeConfigSetId: '1'
    },
    savedFileStats: { kind: 'saved-in-file', calculatedNow: false, stats: {} },
    notes: { trust: 'untrusted-third-party', text: '' }
  }
}
