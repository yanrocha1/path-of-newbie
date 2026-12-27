import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { jewelSlot, LIVE_OFF } from '../../../shared/poe2/live'
import { jewelChangeIn } from '../../../shared/poe2/live/jewel-receipt'
import type { LiveDesk } from './live-desk-type'
import { withJewelHands } from './jewel-hands'
import { jewelTool, setJewelTool } from './jewel-tool'
import {
  HERALD,
  HERALD_IN_BAG,
  SHIELD,
  SMALL_SHIELD,
  UNIDENTIFIED,
  UNIQUE
} from './own-jewels.test-support'
import { ownPieces } from './own-pieces'

vi.mock('electron', () => ({ app: { getPath: () => tmpdir(), isPackaged: false } }))

const [ONE, TWO, THREE] = [jewelSlot(101), jewelSlot(102), jewelSlot(103)]
const HELMET = {
  slot: 'Helmet',
  text: 'Item Class: Helmets\r\nRarity: Rare\r\nInvented Veil\r\nIron Crown\r\n--------\r\nItem Level: 40'
}
let root: string
let taken: number[]
let playing: string

const own = () => ({
  level: 40,
  className: 'lich',
  taken,
  points: { byId: new Map([101, 102, 103, 7].map((id) => [id, { isSocket: id !== 7 }])) }
})
function open() {
  const pieces = ownPieces(root, () => ({
    is: 'character' as const,
    key: playing,
    known: ['ana', 'rui']
  }))
  const desk = {
    own,
    pointsOf: () => null,
    state: () => ({ ...LIVE_OFF, on: true, ai: 'on' as const })
  } as unknown as LiveDesk
  return withJewelHands(desk, pieces, async () => {})
}
type Open = ReturnType<typeof open>
const counted = async ({ counted: { texts } }: Open) => (await texts()).map(({ slot }) => slot)
const copy = ({ noted }: Open, text: string): void =>
  noted({ id: 'c', text } as Parameters<Open['noted']>[0])

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'poe2-own-jewels-'))
  taken = [7, 101, 102, 103]
  playing = 'ana'
})
afterEach(() => rm(root, { recursive: true, force: true }))

it('keeps three jewels beside the other pieces, each with its way back, over a restart', async () => {
  const { pieces } = open()
  await pieces.wear([HELMET as never])
  await pieces.wear([{ slot: ONE, text: HERALD }])
  await pieces.wear([{ slot: TWO, text: SHIELD }])
  await pieces.wear([{ slot: THREE, text: SMALL_SHIELD }])
  const again = open()
  expect(await counted(again)).toEqual(['Helmet', ONE, TWO, THREE])
  await again.pieces.wear([{ slot: TWO, text: HERALD }])
  await again.pieces.undo()
  await again.pieces.takeOff([ONE])
  expect(await counted(again)).toEqual(['Helmet', TWO, THREE])
  await again.pieces.undo()
  const { jewels, worn } = await again.pieces.state()
  expect(jewels.map(({ slot }) => slot)).toEqual([ONE, TWO, THREE])
  expect(jewels[1]?.text).toBe(SHIELD)
  expect(worn).toHaveLength(1)
})

it('leaves a jewel out while its point is not taken, and it is there again with the point', async () => {
  const now = open()
  await now.pieces.wear([{ slot: ONE, text: HERALD }])
  taken = [7, 102]
  expect(await counted(now)).toEqual([])
  expect((await now.pieces.state()).jewels).toHaveLength(1)
  taken = [7, 101]
  expect(await counted(now)).toEqual([ONE])
  playing = 'rui'
  expect(await counted(now)).toEqual([])
  playing = 'ana'
  expect(await counted(now)).toEqual([ONE])
})

it('writes nothing over the file of an older version until something changes', async () => {
  const file = path.join(root, 'poe2-own-pieces.json')
  const { pieces } = open()
  await pieces.wear([HELMET as never])
  // The same shape as before there were jewels.
  const written = await readFile(file, 'utf8')
  expect(JSON.parse(written).version).toBe(2)
  const again = open()
  expect((await again.pieces.state()).jewels).toEqual([])
  expect(await counted(again)).toEqual(['Helmet'])
  expect(await readFile(file, 'utf8')).toBe(written)
})

it('puts one in the only empty socket, and chooses none among several', async () => {
  const { pieces } = open()
  const all = [ONE, TWO, THREE]
  expect(await pieces.wearInSocket(HERALD, all)).toBeNull()
  await pieces.wear([
    { slot: ONE, text: SHIELD },
    { slot: TWO, text: SMALL_SHIELD }
  ])
  expect(await pieces.wearInSocket(HERALD, all)).toMatchObject({ slot: THREE, already: false })
  // The tree and the bag show the same jewel.
  expect(await pieces.wearInSocket(HERALD_IN_BAG, all)).toMatchObject({
    slot: THREE,
    already: true
  })
  expect(await pieces.wearInSocket(HERALD.replace('Doom', 'Pale'), all)).toBeNull()
})

const toolOf = (now: Open, isAtOnce: boolean) => {
  const run = jewelTool({
    hands: now.hands,
    takeTurn: () => (isAtOnce ? { giveBack: () => {} } : null)
  })
  return (args: unknown) => run(args, 's')
}

it('lets the AI change a socket at once, with one way back that ends with the next change', async () => {
  const now = open()
  const run = toolOf(now, true)
  expect((await run({ do: 'place', socket: 101 })).ok).toBe(false)
  copy(now, UNIDENTIFIED)
  expect((await run({ do: 'place', socket: 101 })).ok).toBe(false)
  copy(now, HERALD)
  // Three are empty, and one the character lacks is none of them.
  expect((await run({ do: 'place' })).text).toContain('101 (empty), 102 (empty), 103 (empty)')
  expect((await run({ do: 'place', socket: 7 })).ok).toBe(false)
  const { ok, text } = await run({ do: 'place', socket: 102 })
  const change = jewelChangeIn(text)
  expect(ok).toBe(true)
  expect(change).toMatchObject({ to: 'place', name: 'Emerald', isDone: true })
  expect((await now.pieces.state()).byAi).toEqual({ id: change!.id, isUndone: false })
  await now.pieces.undo()
  expect((await now.pieces.state()).byAi).toEqual({ id: change!.id, isUndone: true })
  await now.pieces.wear([{ slot: ONE, text: SHIELD }])
  expect((await now.pieces.state()).byAi).toBeUndefined()
  expect((await run({ do: 'take_out' })).ok).toBe(true)
  expect(await counted(now)).toEqual([])
})

it('waits for the yes of the person when the AI may not do it alone', async () => {
  const now = open()
  const run = toolOf(now, false)
  copy(now, HERALD)
  const { id } = jewelChangeIn((await run({ do: 'place', socket: 101 })).text)!
  const { asked, byAi, jewels } = await now.pieces.state()
  expect([byAi, jewels]).toEqual([undefined, []])
  expect(asked).toEqual({ id, slot: ONE, text: HERALD })
  await now.pieces.wear([{ slot: asked!.slot, text: asked!.text! }])
  expect(await now.pieces.state()).toMatchObject({ byAi: { id, isUndone: false } })
  await run({ do: 'take_out', socket: 101 })
  await now.pieces.wear([{ slot: TWO, text: SHIELD }])
  expect((await now.pieces.state()).asked).toBeUndefined()
  setJewelTool(null)
})

it('says where the jewel already is instead of taking it out of its socket', async () => {
  const now = open()
  const run = toolOf(now, true)
  await now.pieces.wear([
    { slot: ONE, text: HERALD },
    { slot: TWO, text: SHIELD }
  ])
  copy(now, HERALD)
  const { ok, text } = await run({ do: 'place' })
  expect([ok, text.includes('socket 101')]).toEqual([false, true])
  expect(await counted(now)).toEqual([ONE, TWO])
  // Asked for by its socket, it moves and is counted once.
  expect((await run({ do: 'place', socket: 103 })).ok).toBe(true)
  expect(await counted(now)).toEqual([TWO, THREE])
})

it('changes nothing of the other character the game shows while the AI is answered', async () => {
  const now = open()
  playing = 'rui'
  await now.pieces.wear([{ slot: ONE, text: SHIELD }])
  playing = 'ana'
  const changing = now.hands.change({ slot: ONE, text: HERALD }, true)
  playing = 'rui'
  expect(await changing).toBeNull()
  expect((await now.pieces.state()).jewels.map(({ text }) => text)).toEqual([SHIELD])
})

it('counts a jewel once when what was in its first socket goes to another character', async () => {
  const { pieces } = open()
  await pieces.wear([{ slot: ONE, text: HERALD }])
  await pieces.wear([{ slot: ONE, text: SHIELD }])
  await pieces.wear([{ slot: TWO, text: HERALD }])
  await pieces.move({ from: 'ana', to: 'rui', slot: ONE })
  expect((await pieces.state()).jewels).toEqual([{ slot: TWO, text: HERALD }])
})

it('keeps one of a jewel that comes from another character, and all of a kind that repeats', async () => {
  const { pieces } = open()
  playing = 'rui'
  await pieces.wear([{ slot: TWO, text: HERALD }])
  playing = 'ana'
  await pieces.wear([
    { slot: ONE, text: HERALD },
    { slot: TWO, text: UNIQUE },
    { slot: THREE, text: UNIQUE }
  ])
  expect((await pieces.state()).jewels).toHaveLength(3)
  await pieces.move({ from: 'ana', to: 'rui', slot: ONE })
  playing = 'rui'
  expect((await pieces.state()).jewels).toEqual([{ slot: ONE, text: HERALD }])
})
