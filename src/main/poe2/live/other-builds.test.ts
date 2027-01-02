import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Poe2KeptBuild } from '../../../shared/poe2/build'
import type { LiveOption } from '../../../shared/poe2/live'
import { parsePob2Xml } from '../build/pob-parser'
import type { CopiedPiece } from '../engine/build-copied-piece'
import { DressedEngine } from '../engine/pob-engine-dressed'
import { EngineTurns } from '../engine/pob-engine-turns'
import { PRETEND_POINTS } from './live-pretend.test-support'
import { otherBuilds } from './other-builds'
import type { Played } from './played'
import { rewardsKnown } from './rewards-known'
import { ownerOfBuild } from './piece-piles'

/** What the engine finds for each build; the reading itself has tests of its own. */
const found = vi.hoisted(() => ({
  pieces: new Map<string, unknown>(),
  inEngine: '',
  questions: 3,
  only: [] as (readonly string[] | undefined)[]
}))
vi.mock('../engine/build-copied-piece', () => ({
  readCopiedPiece: async (
    send: (body: object) => Promise<unknown>,
    _raw: string,
    only?: readonly string[]
  ) => {
    found.only.push(only)
    const name = found.inEngine
    for (let at = 0; at < found.questions; at += 1) {
      await send({ op: 'recalc' })
    }
    return found.pieces.get(name)
  }
}))

const piece = (
  answer: 'better' | 'trade-off',
  numbers: { before: Record<string, number>; after: Record<string, number> },
  lacks: object = {}
): CopiedPiece =>
  ({
    judged: {
      answer,
      reason: null,
      facts: null,
      unread: [],
      withRunes: null,
      places: [
        {
          slot: 'Weapon 1',
          out: 'Old Song',
          otherSetSkill: null,
          otherSetGroup: null,
          answer,
          unsure: false,
          runes: [],
          anoint: null,
          change: { gain: {}, worse: [], better: [], lacks }
        }
      ]
    },
    numbers: { ...numbers, minion: false, chaosImmune: false, endPenalty: false },
    also: null
  }) as unknown as CopiedPiece
const DAMAGE = piece('better', {
  before: { damage: 100, toughness: 50 },
  after: { damage: 112, toughness: 60 }
})
/** The same, of one skill alone: the line has no room to name it. */
const ONE_SKILL = {
  ...DAMAGE,
  numbers: { ...DAMAGE.numbers, damageSkill: 'Comet' }
} as CopiedPiece
const LIFE = piece('better', {
  before: { damage: 100, toughness: 50 },
  after: { damage: 100, toughness: 54 }
})

const CLASSES = {
  Merc: ['Mercenary', 'Witchhunter', 'Makeshift Crossbow'],
  Lich: ['Witch', 'Lich', 'Bone Wand'],
  Storm: ['Sorceress', 'Stormweaver', 'Bone Wand'],
  Blood: ['Witch', 'Blood Mage', 'Bone Wand'],
  Monk: ['Monk', 'Invoker', 'Wrapped Quarterstaff']
} as const
type Name = keyof typeof CLASSES

const xmlOf = (name: Name, int = 200, level = 90): string => {
  const [className, ascendancy, base] = CLASSES[name]
  return `<PathOfBuilding2><Build level="${level}" targetVersion="0_1" className="${className}" ascendClassName="${ascendancy}" mainSocketGroup="1"><PlayerStat stat="Int" value="${int}"/></Build><Tree activeSpec="1"><Spec title="${name}" treeVersion="1_0" nodes="1,101"/></Tree><Skills activeSkillSet="1"><SkillSet id="1"/></Skills><Items activeItemSet="1"><Item id="1">Rarity: RARE
Old Song
${base}
Item Level: 80
Implicits: 0
</Item><ItemSet id="1"><Slot name="Weapon 1" itemId="1"/></ItemSet></Items></PathOfBuilding2>`
}

const wand = (level = 60, int = 80, name = 'Doom Song'): string =>
  `Item Class: Wands\nRarity: Rare\n${name}\nBone Wand\n--------\nRequires: Level ${level}, ${int} Int\n--------\n+4 to Level of all Chaos Spell Skills`

let xmls: Map<string, string>
let kept: Poe2KeptBuild[]
let characters: LiveOption[]
let opened: string[]
let counted: number[]
let order: string[]
let pieces: Map<string, { slot: 'Weapon 1'; text: string }[]>
let whileAsked: () => void
const points = vi.fn<(character: string) => { taken: number[]; points: never } | null>()
const never = new AbortController().signal
const now = () => ({ since: performance.now(), isInARow: false, signal: never })

const keep = (
  name: Name,
  usedAt: number,
  more: Partial<Poe2KeptBuild> = {},
  int?: number
): void => {
  const [className, ascendancy] = CLASSES[name]
  xmls.set(name, xmlOf(name, int))
  kept.push({
    id: name,
    current: false,
    className,
    ascendancy,
    level: 90,
    usedAt,
    broughtAt: '',
    characters: [],
    refused: [],
    ...more
  } as unknown as Poe2KeptBuild)
}

/** The real queue of the engine over one that only says what it was given. */
function others() {
  let loaded: string | null = null
  const turns = new EngineTurns()
  const nameIn = (xml: string): string => /<Spec title="(\w+)"/.exec(xml)?.[1] ?? 'the open one'
  const engine = {
    getStatus: () => ({ running: true }),
    keepOpen: <T>(work: () => Promise<T>): Promise<T> => work(),
    isDue: () => false,
    clean: async () => {},
    loadBuild: async (xml: string) => {
      found.inEngine = nameIn(xml)
      order.push(`load ${found.inEngine}`)
    },
    selectPhase: async () => {},
    swapItem: async () => ({ data: {} }),
    swapItems: async () => ({ stats: null, unread: [] }),
    fitAttributes: async () => ({}),
    putAside: async () => void order.push('beside'),
    takeBack: async () => order.push('back') > 0,
    read: async (reading: (send: () => Promise<object>) => unknown) =>
      reading(async () => {
        order.push(`ask ${found.inEngine}`)
        whileAsked()
        return {}
      })
  }
  const dressed = new DressedEngine({
    inTurn: (task, of) => turns.take(task, of),
    readyBuild: async () => ({ xml: '', fp: 'a', phase: {}, arrival: 1 }),
    canRunWorker: async () => true,
    isLatest: () => true,
    read: () => Promise.reject(new Error('not of the build')),
    engine: () => engine as never,
    loaded: () => loaded,
    setLoaded: (what) => (loaded = what)
  })
  const mine = kept.find(({ id }) => id === 'Merc') ?? null
  const tried = otherBuilds({
    store: {
      listKept: async () => kept,
      openKept: async (id) => {
        opened.push(id)
        const xml = xmls.get(id)!
        return { build: parsePob2Xml(xml, { kind: 'code', importedAt: '' } as never), xml }
      }
    },
    service: { borrowAside: (...asked) => dressed.borrowAside(...asked) },
    desk: {
      state: () => ({ on: true, characters }) as never,
      pointsOf: (character) => points(character) as never,
      campaignOf: () => undefined
    },
    played: async () => ({ who: { is: 'open' }, kept: mine, saved: null }) as unknown as Played,
    pieces: { textsOf: async (key) => pieces.get(key) ?? [] },
    rewardsOf: async (...asked) => {
      const rewards = await rewardsKnown(() => ({ character: null }))(...asked)
      counted.push(rewards().has.length)
      return rewards
    },
    measured: () => {}
  })
  const copyInGame = (): Promise<unknown> =>
    dressed.borrowAs(
      {
        key: 'me',
        base: 'me',
        phase: {},
        open: async () => void order.push('load me'),
        dress: async () => null
      },
      never,
      async () => order.push('answer')
    )
  return { tried, copyInGame }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  xmls = new Map()
  kept = []
  characters = []
  opened = []
  order = []
  counted = []
  pieces = new Map()
  found.pieces.clear()
  found.only = []
  whileAsked = () => {}
  points.mockReset().mockReturnValue(null)
  keep('Merc', 100)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const after = async <T>(work: Promise<T>): Promise<T> => {
  await vi.advanceTimersByTimeAsync(60_000)
  return work
}

it('finds the build it serves among the last three used, and says that the finished build stood in', async () => {
  keep('Storm', 1)
  keep('Blood', 2)
  keep('Monk', 3)
  keep('Lich', 4)
  found.pieces.set('Lich', piece('trade-off', { before: { damage: 1 }, after: { damage: 9 } }))
  found.pieces.set('Blood', DAMAGE)
  found.pieces.set('Storm', DAMAGE)
  const { tried } = others()
  expect(await tried.among(wand())).toEqual([
    { className: 'lich', isAnother: false },
    { className: 'invoker', isAnother: false },
    { className: 'blood-mage', isAnother: false }
  ])
  expect(await after(tried.find(wand(), now()))).toEqual({
    className: 'blood-mage',
    isAnother: false,
    gain: { what: 'damage', percent: 12 },
    ready: true
  })
  // The Monk holds no wand: its build was read, and never loaded.
  expect(opened).toEqual(['Lich', 'Monk', 'Blood'])
  expect(order.filter((one) => one.startsWith('load'))).toEqual(['load Lich', 'load Blood'])
})

it('loads nothing for whom the level or the attribute does not fit, nor for the fourth', async () => {
  keep('Storm', 1)
  keep('Blood', 2)
  keep('Lich', 3, {}, 100)
  keep('Monk', 4)
  characters = [
    { id: 'merc', className: 'witchhunter', level: 90 },
    { id: 'blood', className: 'blood-mage', level: 30 }
  ] as LiveOption[]
  found.pieces.set('Storm', DAMAGE)
  const { tried } = others()
  expect((await tried.among(wand(60, 120))).map(({ className }) => className)).toEqual([
    'invoker',
    'lich'
  ])
  expect(await after(tried.find(wand(60, 120), now()))).toBeNull()
  expect(order).toEqual([])
})

it('calls it theirs only with their level, their points and all their pieces', async () => {
  keep('Lich', 1)
  found.pieces.set('Lich', LIFE)
  characters = [
    { id: 'merc', className: 'witchhunter', level: 90 },
    { id: 'ana', className: 'lich', level: 92 }
  ] as LiveOption[]
  pieces.set('ana', [{ slot: 'Weapon 1', text: wand(1, 1, 'My Song') }])
  points.mockReturnValue({ taken: [101], points: PRETEND_POINTS as never })
  const { tried } = others()
  const life = { className: 'lich', isAnother: false, gain: { what: 'effectiveLife', percent: 8 } }
  expect(await after(tried.find(wand(), now()))).toEqual({ ...life, ready: false })
  points.mockReturnValue(null)
  expect(await after(tried.find(wand(), now()))).toEqual({ ...life, ready: true })
  // What they wear already is not news.
  expect(await after(tried.find(wand(1, 1, 'My Song'), now()))).toBeNull()
})

it('counts the bonuses of the campaign of another character by their level, as when they are played', async () => {
  keep('Lich', 1)
  found.pieces.set('Lich', DAMAGE)
  // The log has nothing of how far this one got.
  characters = [{ id: 'ana', className: 'lich', level: 90 }] as LiveOption[]
  await after(others().tried.find(wand(), now()))
  const inPlay = rewardsKnown(() => ({ character: { level: 90 } as never }))
  const mine = (await inPlay({ kept: null, who: { is: 'open' } } as never))().has.length
  expect(mine).toBeGreaterThan(8)
  expect(counted).toEqual([mine])
})

it('goes by the pieces kept for a build the game never told the character of', async () => {
  keep('Lich', 1)
  found.pieces.set('Lich', DAMAGE)
  pieces.set(ownerOfBuild('Lich'), [{ slot: 'Weapon 1', text: wand(1, 1, 'My Song') }])
  expect(await after(others().tried.find(wand(1, 1, 'My Song'), now()))).toBeNull()
  expect(order).toEqual([])
})

it('does not tell a damage of one skill alone, for which the line has no room', async () => {
  keep('Lich', 1)
  found.pieces.set('Lich', ONE_SKILL)
  expect(await after(others().tried.find(wand(), now()))).toMatchObject({
    gain: { what: 'effectiveLife', percent: 20 }
  })
})

it('says nothing of what lacks an attribute or takes an empty place', async () => {
  keep('Lich', 1)
  found.pieces.set(
    'Lich',
    piece('better', { before: { damage: 1 }, after: { damage: 2 } }, { int: 5 })
  )
  expect(await after(others().tried.find(wand(), now()))).toBeNull()
  // The build has nothing in the other hand, so only the first one is compared.
  expect(found.only).toEqual([['Weapon 1']])
})

it('says nothing when the engine does not know the other piece that comes off with it', async () => {
  keep('Lich', 1)
  const { judged, numbers } = DAMAGE
  const places = [{ ...judged.places[0]!, outToo: 'Old Focus' }]
  const knowing = (unknownPlaces: readonly string[]): CopiedPiece => ({
    ...DAMAGE,
    judged: { ...judged, places },
    numbers: { ...numbers!, unknownPlaces }
  })
  found.pieces.set('Lich', knowing(['Boots']))
  expect(await after(others().tried.find(wand(), now()))).not.toBeNull()
  found.pieces.set('Lich', knowing(['Weapon 2']))
  expect(await after(others().tried.find(wand(), now()))).toBeNull()
})

it('never makes the next copied item wait: it stops at the question being asked, and begins again', async () => {
  keep('Lich', 1)
  found.pieces.set('Lich', DAMAGE)
  const { tried, copyInGame } = others()
  await copyInGame()
  order = []
  let next: Promise<unknown> | null = null
  whileAsked = () => (next ??= copyInGame())
  const looking = tried.find(wand(), now())
  await vi.advanceTimersByTimeAsync(3_000)
  await next
  // One question of three was asked; the person was beside, and is not loaded again.
  expect(order).toEqual(['beside', 'load Lich', 'ask Lich', 'back', 'answer'])
  await after(looking)
  expect(order.slice(5)).toEqual([
    'beside',
    'load Lich',
    'ask Lich',
    'ask Lich',
    'ask Lich',
    'back'
  ])
  expect(await looking).toMatchObject({ gain: { percent: 12 } })
})

it('has one build beside the person at a time, and them back after each', async () => {
  keep('Blood', 1)
  keep('Lich', 2)
  found.questions = 1
  found.pieces.set('Lich', piece('trade-off', { before: {}, after: {} }))
  found.pieces.set('Blood', DAMAGE)
  const { tried, copyInGame } = others()
  await copyInGame()
  order = []
  await after(tried.find(wand(), now()))
  found.questions = 3
  expect(order).toEqual([
    'beside',
    'load Lich',
    'ask Lich',
    'back',
    'beside',
    'load Blood',
    'ask Blood',
    'back'
  ])
})
