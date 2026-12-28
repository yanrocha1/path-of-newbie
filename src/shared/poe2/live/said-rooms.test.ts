import { expect, it } from 'vitest'
import { keptRoomsIn, roomNow, roomsSince, withRoom, type KeptRoom } from './said-rooms'

const kept: KeptRoom = { at: '2026-12-01T10:00:00Z', open: 5, has: [1, 2, 3], gone: [9] }

it('reads back what it wrote, and nothing from a file of before', () => {
  const rooms = withRoom(undefined, 2, kept)
  expect(keptRoomsIn(JSON.parse(JSON.stringify(rooms)))).toEqual({ 2: kept })
  expect(keptRoomsIn(undefined)).toBeUndefined()
  expect(withRoom(rooms, 2, null)).toBeUndefined()
  for (const open of [-1, 25, 2.5, '5', null]) {
    expect(keptRoomsIn({ 2: { ...kept, open } })).toBeUndefined()
  }
})

it('tells what changed since, but not what was already so when they looked', () => {
  const now = { taken: [1, 2, 4, 5], gone: [8, 9] }
  expect(roomsSince({ 2: kept }, now)).toEqual({ 2: { open: 5, put: [4, 5], back: [3, 8] } })
  const wasThen = (id: number): boolean => id === 4 || id === 8
  expect(roomsSince({ 2: kept }, { ...now, wasThen })).toEqual({
    2: { open: 5, put: [5], back: [3] }
  })
})

it('is as sure as the log lets it be, and gives up on a count that cannot be', () => {
  const setOf = (id: number) => (id === 7 ? undefined : id === 2 ? 2 : id === 3 ? 'both' : 0)
  const at = (open: number, put: readonly number[], back: readonly number[] = []) =>
    roomNow({ open, put, back }, 2, setOf)
  expect(at(5, [])).toEqual({ open: 5, most: 5, isSure: true })
  expect(at(5, [7])).toEqual({ open: 5, most: 5, isSure: true })
  // The app supposes it was a common one, and nobody told it so.
  expect(at(5, [1])).toEqual({ open: 5, most: 5, isSure: false })
  expect(at(5, [2, 3])).toEqual({ open: 3, most: 5, isSure: false })
  // A common one given back might have been of this set after all.
  expect(at(5, [], [1])).toEqual({ open: 5, most: 6, isSure: false })
  expect(at(0, [2])).toBeNull()
  expect(at(24, [], [2])).toBeNull()
})
