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
  AROUND,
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

it('puts each jewel copied twice in the next empty socket, and the same one only once', async () => {
  const { pieces } = open()
  const all = [ONE, TWO, THREE]
  for (const [text, slot] of [
    [HERALD, ONE],
    [SHIELD, TWO],
    [SMALL_SHIELD, THREE]
  ] as const) {
    const put = { slot, already: false, instead: [] }
    expect(await pieces.wearInSocket(text, all, true)).toMatchObject(put)
  }
  // The tree and the bag show the same jewel.
  const again = { slot: ONE, already: true }
  expect(await pieces.wearInSocket(HERALD_IN_BAG, all, true)).toMatchObject(again)
  expect(await pieces.wearInSocket(HERALD.replace('Doom', 'Pale'), all, true)).toBe('full-sockets')
  expect((await pieces.state()).jewels).toHaveLength(3)
  // A socket only the build has is none of theirs.
  expect(await open().pieces.wearInSocket(AROUND, [], true)).toBeNull()
})

it('takes the place of the same jewel as it was before a change, and counts once', async () => {
  const { pieces } = open()
  const all = [ONE, TWO, THREE]
  await pieces.wear([{ slot: TWO, text: HERALD }])
  const corrupted = `${HERALD}\r\n--------\r\nCorrupted`
  expect(await pieces.wearInSocket(corrupted, all, true)).toEqual({
    slot: TWO,
    already: false,
    instead: [],
    renewed: true
  })
  expect((await pieces.state()).jewels).toEqual([{ slot: TWO, text: corrupted }])
  await pieces.undo({ slot: TWO, text: corrupted })
  expect((await open().pieces.state()).jewels).toEqual([{ slot: TWO, text: HERALD }])
  // Said by hand to be in another socket, it is not in both.
  await pieces.wear([{ slot: ONE, text: corrupted }])
  expect((await pieces.state()).jewels).toEqual([{ slot: ONE, text: corrupted }])
})

it('keeps both of two rares that only share their name, each in the socket the person says', async () => {
  const { pieces } = open()
  const all = [ONE, TWO, THREE]
  const other = HERALD.replace('increased Attack Speed', 'increased Cast Speed').replace(
    'Elemental Ailment Threshold',
    'maximum Mana'
  )
  await pieces.wear([{ slot: TWO, text: HERALD }])
  expect(await pieces.wearInSocket(other, all, true)).toBe('same-name')
  expect((await pieces.state()).jewels).toEqual([{ slot: TWO, text: HERALD }])
  await pieces.wear([{ slot: ONE, text: other }])
  expect((await pieces.state()).jewels).toHaveLength(2)
})

it('undoes a jewel put in by copying with all that was there, also after a restart', async () => {
  const { pieces } = open()
  await pieces.wear([{ slot: ONE, text: SHIELD }])
  await pieces.wearInSocket(HERALD, [ONE, TWO], true)
  const before = (await pieces.state()).jewels
  // All full: the person chose which one comes out.
  await pieces.wear([{ slot: ONE, text: SMALL_SHIELD }])
  const swapped = (await open().pieces.state()).jewels
  expect(swapped).toContainEqual({ slot: ONE, text: SMALL_SHIELD })
  await open().pieces.undo({ slot: ONE, text: SMALL_SHIELD })
  expect((await open().pieces.state()).jewels).toEqual(before)
  await open().pieces.undo()
  expect((await open().pieces.state()).jewels).toEqual([{ slot: ONE, text: SHIELD }])
})

it('takes back only the jewel its Undo is of, whatever changed since', async () => {
  const { pieces } = open()
  await pieces.wear([{ slot: ONE, text: SHIELD }])
  await pieces.wear([{ slot: ONE, text: HERALD }])
  const last = { slot: ONE, text: HERALD }
  // Another copy, or the AI, just before the press arrives.
  await pieces.wear([{ slot: TWO, text: SMALL_SHIELD }])
  const back = [
    { slot: ONE, text: SHIELD },
    { slot: TWO, text: SMALL_SHIELD }
  ]
  // Pressed twice, and at once with another change.
  await Promise.all([pieces.undo(last), pieces.undo(last)])
  expect((await pieces.state()).jewels).toEqual(back)
  // What took its place is not of this Undo.
  await pieces.wear([{ slot: ONE, text: AROUND }])
  await pieces.undo(last)
  expect((await pieces.state()).jewels[0]?.text).toBe(AROUND)
  // Taken out, and another went there since.
  await pieces.takeOff([TWO])
  await pieces.wear([{ slot: TWO, text: HERALD }])
  await pieces.undo({ slot: TWO, text: null })
  expect((await pieces.state()).jewels[1]?.text).toBe(HERALD)
  await pieces.takeOff([TWO])
  await pieces.undo({ slot: TWO, text: null })
  expect((await pieces.state()).jewels[1]?.text).toBe(HERALD)
})

it('puts back all that one change moved, also with another change after it', async () => {
  const { pieces } = open()
  await pieces.wear([
    { slot: ONE, text: HERALD },
    { slot: TWO, text: SHIELD }
  ])
  // It leaves its own socket, and the one that was there comes out.
  await pieces.wear([{ slot: TWO, text: HERALD }])
  await pieces.wear([HELMET as never])
  expect(await pieces.undo({ slot: TWO, text: HERALD })).toBeNull()
  const both = [
    { slot: ONE, text: HERALD },
    { slot: TWO, text: SHIELD }
  ]
  const { jewels, worn } = await open().pieces.state()
  expect([jewels, worn.length]).toEqual([both, 1])
  // A staff took the shield out of the other hand.
  const shield = { slot: 'Weapon 2', text: HELMET.text.replace('Helmets', 'Shields') } as never
  const staff = { slot: 'Weapon 1', text: HELMET.text.replace('Helmets', 'Quarterstaves') } as never
  await pieces.wear([shield])
  await pieces.wear([staff])
  await pieces.takeOff([ONE])
  expect(await pieces.undo(staff)).toBeNull()
  expect((await pieces.texts()).map(({ slot }) => slot)).toEqual(['Weapon 2', 'Helmet', TWO])
})

it('takes out nothing that came later, and says what has no place to go back to', async () => {
  const { pieces } = open()
  await pieces.wear([{ slot: ONE, text: HERALD }])
  await pieces.wear([{ slot: TWO, text: HERALD }])
  await pieces.wear([{ slot: ONE, text: SHIELD }])
  // Its old socket has another one now: it stays where it is, for it would be in none.
  expect(await pieces.undo({ slot: TWO, text: HERALD })).toEqual(['Doom Star'])
  const kept = [
    { slot: ONE, text: SHIELD },
    { slot: TWO, text: HERALD }
  ]
  expect((await pieces.state()).jewels).toEqual(kept)
  // What it put there is gone, and nothing was there before it.
  await pieces.wear([{ slot: THREE, text: AROUND }])
  await pieces.wear([{ slot: THREE, text: SMALL_SHIELD }])
  expect(await pieces.undo({ slot: THREE, text: AROUND })).toEqual([])
  expect((await pieces.state()).jewels).toEqual([...kept, { slot: THREE, text: SMALL_SHIELD }])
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
