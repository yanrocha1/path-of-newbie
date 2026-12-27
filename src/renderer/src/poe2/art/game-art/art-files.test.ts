import { afterEach, beforeEach, expect, it, vi } from 'vitest'

type Bitmap = { width: number; height: number; close: () => void; isOpen: boolean }
const SIZES: Record<string, [number, number]> = {
  'icons-128': [2688, 2688],
  patterns: [2880, 2536],
  'atlas-128': [1152, 1024]
}
const made: Bitmap[] = []
let reads: string[] = []

const bitmap = (width: number, height: number): Bitmap => {
  const one = { width, height, isOpen: true, close: () => void (one.isOpen = false) }
  made.push(one)
  return one
}
const openPixels = (): number =>
  made.filter(({ isOpen }) => isOpen).reduce((all, { width, height }) => all + width * height, 0)

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
  made.length = 0
  reads = []
  vi.stubGlobal('fetch', async (address: string) => {
    reads.push(address)
    return { blob: async () => ({ address }) }
  })
  vi.stubGlobal('createImageBitmap', async (from: { address?: string }, ...how: unknown[]) => {
    if (from.address) {
      const name = Object.keys(SIZES).find((key) => from.address!.includes(key))!
      return bitmap(...SIZES[name]!)
    }
    const [first, , width, height] = how
    if (typeof first === 'number') {
      return bitmap(width as number, height as number)
    }
    const { resizeWidth, resizeHeight } = first as { resizeWidth: number; resizeHeight: number }
    return bitmap(resizeWidth, resizeHeight)
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const ICONS = [
  'passives/acolyteofchayula/acolyteofchayulabreachwalk',
  'passives/acolyteofchayula/acolyteofchayuladarknessprotectslonger'
] as const
const settles = (): Promise<unknown> => vi.advanceTimersByTimeAsync(10)

it('lets go of a large file and keeps the pieces in use', async () => {
  const { pieceOf } = await import('./art-files')
  expect(pieceOf(ICONS[0], 100)).toBeNull()
  await settles()
  expect(pieceOf(ICONS[0], 100)).toMatchObject({ x: 0, y: 0, width: 128, height: 128 })
  await vi.advanceTimersByTimeAsync(6000)
  // A third of the file for its halves, and one icon.
  expect(openPixels()).toBeLessThan(2688 * 2688 * 0.34)
  expect(pieceOf(ICONS[0], 100)?.width).toBe(128)
  expect(reads).toHaveLength(1)
})

it('shows the half of a piece until its own size is cut from the file again', async () => {
  const { pieceOf, gameArtVersion } = await import('./art-files')
  pieceOf(ICONS[0], 40)
  await settles()
  expect(pieceOf(ICONS[0], 40)?.width).toBe(64)
  await vi.advanceTimersByTimeAsync(6000)
  const before = gameArtVersion()
  expect(pieceOf(ICONS[1], 100)?.width).toBe(64)
  await settles()
  expect(gameArtVersion()).toBe(before + 1)
  expect(pieceOf(ICONS[1], 100)?.width).toBe(128)
  expect(reads).toHaveLength(2)
})

it('reads a file again after a failure, but not at each frame', async () => {
  const { pieceOf, gameArtVersion } = await import('./art-files')
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  const works = globalThis.createImageBitmap
  pieceOf(ICONS[0], 40)
  await settles()
  await vi.advanceTimersByTimeAsync(6000)
  vi.stubGlobal('createImageBitmap', async () => {
    throw new Error('no memory')
  })
  pieceOf(ICONS[0], 100)
  await settles()
  vi.stubGlobal('createImageBitmap', works)
  const before = gameArtVersion()
  expect(pieceOf(ICONS[0], 100)?.width).toBe(64)
  await settles()
  expect(reads).toHaveLength(2)
  await vi.advanceTimersByTimeAsync(10_000)
  // The map is told, so it draws again and asks.
  expect(gameArtVersion()).toBe(before + 1)
  pieceOf(ICONS[0], 100)
  await settles()
  expect(pieceOf(ICONS[0], 100)?.width).toBe(128)
  expect(quiet).toHaveBeenCalledTimes(1)
  quiet.mockRestore()
})

it('cuts what was asked for while the file was being read', async () => {
  const { pieceOf } = await import('./art-files')
  pieceOf(ICONS[0], 100)
  pieceOf(ICONS[1], 100)
  await settles()
  expect(ICONS.map((key) => pieceOf(key, 100)?.width)).toEqual([128, 128])
  expect(reads).toHaveLength(1)
})

it('lets the pieces drawn longest ago go, never one still on the screen', async () => {
  const { pieceOf } = await import('./art-files')
  const { default: index } = await import('../../assets/game-art/index.json')
  const file = index.files.indexOf('patterns.webp')
  const patterns = Object.entries(index.art).flatMap(([key, [of]]) => (of === file ? key : []))
  expect(patterns.length * 320 * 317).toBeLessThan(8_000_000)
  const icons = Object.entries(index.art).flatMap(([key, [of]]) => (of === 0 ? key : []))
  patterns.forEach((key) => pieceOf(key, 300))
  await settles()
  patterns.forEach((key) => expect(pieceOf(key, 300)?.width).toBeGreaterThan(200))
  await vi.advanceTimersByTimeAsync(6000)
  icons.forEach((key) => pieceOf(key, 100))
  await settles()
  // All of them are on the screen now.
  expect(icons.every((key) => pieceOf(key, 100)?.width === 128)).toBe(true)
  await vi.advanceTimersByTimeAsync(6000)
  expect(openPixels()).toBeLessThan(8_100_000 + (2688 * 2688 + 2880 * 2536) * 0.34)
})

it('draws a small icon from its own little piece, not from the half of the file', async () => {
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      constructor(
        readonly width: number,
        readonly height: number
      ) {}
      getContext = () => null
      transferToImageBitmap = () => bitmap(this.width, this.height)
    }
  )
  const { pieceOf } = await import('./art-files')
  pieceOf(ICONS[0], 40)
  await settles()
  const first = pieceOf(ICONS[0], 40)
  expect(first).toMatchObject({ x: 0, y: 0, width: 64, height: 64, image: { width: 64 } })
  expect(pieceOf(ICONS[0], 40)?.image).toBe(first?.image)
})

it('keeps a small file whole', async () => {
  const { pieceOf } = await import('./art-files')
  pieceOf('atlas/abysscrack', 128)
  await settles()
  await vi.advanceTimersByTimeAsync(6000)
  expect(pieceOf('atlas/abysscrack', 128)?.width).toBe(128)
  expect(reads).toHaveLength(1)
})
