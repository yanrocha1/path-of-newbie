import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SwapAnswer, SwapSuggestion } from '../../../shared/poe2/swap'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import { Poe2BuildStore } from '../build/build-store'
import { checkSwapTool } from '../build-tools/check-swap'
import { SwapDesk } from './swap-desk'
import { checkSwapsWith, noteCard, readSwapAhead } from './swap-told'
import { PRETEND_SUPPORTS, PRETEND_XML, pretendEngine } from './swap-pretend.test-support'

let folder: string
let store: Poe2BuildStore
let desk: SwapDesk

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-swap-ascendancy-'))
  store = new Poe2BuildStore({ userDataDir: folder })
  desk = new SwapDesk({
    store,
    engine: pretendEngine(),
    readSupports: async () => PRETEND_SUPPORTS,
    // The trees of the game, as the app ships them.
    readTree: async (version) =>
      JSON.parse(
        await readFile(path.resolve(`resources/poe2-trees/${version}.json`), 'utf8')
      ) as Poe2CompactTree
  })
})
afterEach(() => rm(folder, { recursive: true, force: true }))

type Points = { add?: string; remove?: readonly string[] }
const id = 'local:chat/answer-1'
const ownNodes = async (): Promise<readonly number[]> =>
  (await store.getCurrent())?.sets.trees[1]?.nodes ?? []

async function check(ascendancy: string, nodes: string, points: Points): Promise<SwapAnswer> {
  const xml = PRETEND_XML.replace('ascendClassName="Lich"', `ascendClassName="${ascendancy}"`)
    .replace('nodes="1,2,3,4,5"', `nodes="${nodes}"`)
    .replace('<WeaponSet1 nodes="5"/>', '')
    .replace('strNodes="2"', 'strNodes=""')
  await store.importText(xml, 'mine.xml')
  const suggestion = { kind: 'point', ...points } as SwapSuggestion
  return desk.check({ id, suggestion, itemText: null, attribute: null, calculate: true })
}

const COMMON = '54447'
const CHAYULA = '74,1347,50098,11771,52395'
const PATHFINDER = '1583,12183,16433'
const SMITH = '5852,9988'
const FULL = '23710,62797,23352,8611,59,51142,26085,20772,2877'

type Counts = { spent: number; back: number; total: number; choose?: readonly string[] }
const SWAPS: readonly (readonly [string, string, string, Points, number[], number[], Counts])[] = [
  [
    'takes the way from the beginning',
    'Lich',
    COMMON,
    { add: 'Necromantic Conduit' },
    [51142, 26085],
    [],
    { spent: 2, back: 0, total: 2 }
  ],
  [
    'knows the places of the Abyssal Lich',
    'Abyssal Lich',
    `${COMMON},23710`,
    { add: 'Eldritch Empowerment' },
    [39241, 58932],
    [],
    { spent: 2, back: 0, total: 2 }
  ],
  [
    'gives back what hangs from a point',
    'Lich',
    `${COMMON},23710,51142,26085,20772,2877`,
    { remove: ['Necromantic Conduit'] },
    [],
    [2877, 20772, 26085],
    { spent: 0, back: 3, total: 1 }
  ],
  [
    'swaps with all points in use',
    'Lich',
    `${COMMON},${FULL}`,
    { add: 'Crystalline Phylactery', remove: ['Blackened Heart', 'Necromantic Conduit'] },
    [17788, 58751],
    [2877, 20772, 26085],
    { spent: 2, back: 3, total: 7 }
  ],
  [
    'warns of a choice still to make',
    'Acolyte of Chayula',
    '74,1347,50098',
    { add: 'Lucid Dreaming' },
    [11771, 52395],
    [],
    { spent: 2, back: 0, total: 4, choose: ['Lucid Dreaming'] }
  ],
  [
    'takes a choice with its point, which costs nothing more',
    'Acolyte of Chayula',
    '74,1347,50098',
    { add: 'Choice of Life' },
    [11771, 52395, 56331],
    [],
    { spent: 2, back: 0, total: 4 }
  ],
  [
    'leaves the other choice',
    'Acolyte of Chayula',
    `${CHAYULA},664`,
    { add: 'Choice of Mana' },
    [26283],
    [664],
    { spent: 0, back: 0, total: 4 }
  ],
  [
    'pays nothing for the free point on the way',
    'Smith of Kitava',
    '5852',
    { add: 'Molten Symbol' },
    [9988, 9997],
    [],
    { spent: 1, back: 0, total: 1 }
  ],
  [
    'never crosses the common tree, though the points touch it',
    'Pathfinder',
    `50459,${PATHFINDER},12795,44871`,
    { add: 'Running Assault' },
    [9798, 24868, 33736, 61991],
    [],
    { spent: 4, back: 0, total: 6 }
  ]
]

describe('points of the ascendancy of the build', () => {
  it.each(SWAPS)(
    '%s (%s), and gives back the exact file',
    async (_name, ascendancy, nodes, points, enter, leave, counts) => {
      const checked = await check(ascendancy, nodes, points)
      const before = await store.getCurrentXml()
      expect('card' in checked ? checked.card.points : checked).toMatchObject({
        spent: 0,
        back: 0,
        ascendancy: { most: 8, choose: [], ...counts }
      })
      expect(await desk.accept(id)).toMatchObject({ status: 'accepted', undo: 'ready' })
      const old = nodes.split(',').map(Number)
      const expected = [...old.filter((one) => !leave.includes(one)), ...enter]
      expect([...(await ownNodes())].toSorted((a, b) => a - b)).toEqual(
        [...new Set(expected)].toSorted((a, b) => a - b)
      )
      expect(await desk.undo(id)).toMatchObject({ status: 'undone' })
      expect(await store.getCurrentXml()).toBe(before)
    }
  )

  it.each<[string, string, string, Points, string]>([
    ['a ninth point', 'Lich', `${COMMON},${FULL}`, { add: 'Eternal Life' }, 'ascendancy-full'],
    ['another ascendancy', 'Lich', `${COMMON},${FULL}`, { add: 'Stone Skin' }, 'other-ascendancy'],
    ['any without an ascendancy', '', COMMON, { add: 'Stone Skin' }, 'other-ascendancy'],
    ['one already taken', 'Lich', `${COMMON},${FULL}`, { add: 'Blackened Heart' }, 'point-taken'],
    ['one not taken', 'Lich', COMMON, { remove: ['Blackened Heart'] }, 'point-not-taken'],
    ['a free point', 'Smith of Kitava', SMITH, { add: "Smith's Masterwork" }, 'point-taken'],
    [
      'giving back a free one',
      'Smith of Kitava',
      SMITH,
      { remove: ["Smith's Masterwork"] },
      'free-point'
    ]
  ])('refuses %s and leaves the file alone', async (_name, ascendancy, nodes, points, reason) => {
    expect(await check(ascendancy, nodes, points)).toMatchObject({ status: 'refused', reason })
    expect(await desk.accept(id)).toEqual({ status: 'refused', reason: 'stale' })
    expect(await ownNodes()).toEqual(nodes.split(',').map(Number))
  })
})

describe('what the AI is told', () => {
  it('knows before it writes whether there is a card to accept', async () => {
    await check('Lich', `${COMMON},${FULL}`, {})
    checkSwapsWith((request) => desk.check(request))
    const ask = (points: Points): Promise<string> =>
      checkSwapTool({ kind: 'point', ...points }, 'chat')
    await expect(ask({ add: 'Stone Skin' })).rejects.toThrow(
      /REFUSED, there is no card to accept: "Stone Skin": it belongs to an ascendancy/
    )
    await expect(ask({ add: 'Eternal Life' })).rejects.toThrow(/uses the 8 ascendancy points/)
    await check('Lich', COMMON, {})
    expect(await ask({ add: 'Necromantic Conduit' })).toMatch(
      /can accept.*2 of 8 ascendancy points: the player needs 2 to spare/
    )
  })

  it('hears with the next message that the last card was refused, and only in that conversation', async () => {
    const note = async (answerId: string, points: Points): Promise<void> => {
      const answer = await check('Lich', COMMON, points)
      const suggestion = { kind: 'point', ...points } as SwapSuggestion
      noteCard(
        { id: answerId, suggestion, itemText: null, attribute: null, calculate: true },
        answer
      )
    }
    await note('local:one/answer-1', { add: 'Stone Skin' })
    expect(readSwapAhead('one')).toMatch(/nothing to accept: "Stone Skin": it belongs to/)
    expect(readSwapAhead('two')).toBeNull()
    await note('local:one/answer-2', { add: 'Necromantic Conduit' })
    expect(readSwapAhead('one')).toBeNull()
  })
})
