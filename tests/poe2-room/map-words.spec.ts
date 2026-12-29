// The names of a map while the wheel turns slowly, frame by frame: with the real mouse.
import { expect, test, type Page } from '@playwright/test'
import { clashesIn, nextWord, watchMap, type Frame } from './map-words'

const SIZES = [
  { width: 1093, height: 614 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 }
]
/** Which map, which of its trees and what is under the mouse. */
const MAPS = [
  ['tree', null, 'middle'],
  ['tree', null, 'next point'],
  ['playing', null, 'middle'],
  ['playing', null, 'next point'],
  ['atlas', null, 'middle'],
  ['atlas', null, 'next point'],
  ...[1, 2, 3, 4, 5, 6].map((nth) => ['atlas', nth, 'middle'] as const)
] as const
const PAGES: Record<string, string> = {
  tree: 'map-room/map-rooms:tree',
  atlas: 'map-room/map-rooms:atlas',
  playing: 'screens/approved-screens:playing'
}
const MAP = ':is(.mr-map, .pl-map) > canvas'
/** Milliseconds between two changes of side, at least, less a frame or two of a busy computer. */
const STAYS = 650
const NOTCHES = 7
/** Slower than the map takes to stop, so that names coming back too soon would blink. */
const PAUSE = 260

test.use({ contextOptions: { reducedMotion: 'no-preference' } })

async function open(page: Page, name: string, nth: number | null): Promise<void> {
  await watchMap(page)
  await page.goto(`/fixtures.html?id=poe2/${PAGES[name]}&theme=dark`)
  await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
  if (nth !== null) {
    await page.locator('.ar-trees button').nth(nth).click()
  }
  await page.waitForTimeout(900)
  const { width, height } = page.viewportSize()!
  const room = page.locator('.mr-free')
  const free = (await room.count()) ? await room.boundingBox() : null
  await (free
    ? page.mouse.move(free.x + free.width * 0.45, free.y + free.height * 0.5)
    : page.mouse.move(width * 0.42, height * 0.62))
}

async function aimAtNext(page: Page): Promise<void> {
  const seen = (await turn(page, -100, 1)).findLast(({ next }) => next !== null)
  await turn(page, 100, 1)
  const map = (await page.locator(MAP).boundingBox())!
  await page.mouse.move(map.x + seen!.next!.x, map.y + seen!.next!.y)
}

/** All the frames from the first notch until everything is still again. */
async function turn(page: Page, by: number, notches = NOTCHES): Promise<readonly Frame[]> {
  await page.evaluate(() => void (window.mapFrames = []))
  for (let notch = 0; notch < notches; notch += 1) {
    await page.mouse.wheel(0, by)
    await page.waitForTimeout(PAUSE)
  }
  await page.waitForTimeout(1300)
  // A busy computer takes longer to make the sharp drawing.
  await page.waitForFunction(() => window.mapFrames.at(-1)?.isMoving === false)
  return page.evaluate(() => window.mapFrames)
}

/** How much farther than its drawing the next point goes, with its rings. */
const RINGS = { tree: 1.33, playing: 1.33, atlas: 1.15 }
type Name = keyof typeof RINGS
/** From the edge of the next point to the letters of its name. */
function gapOf(frame: Frame, rings: number): number[] {
  const [word, point] = [nextWord(frame), frame.next]
  if (!word || !point) {
    return []
  }
  const dx = Math.max(0, Math.abs(word.x - point.x) - word.wide)
  const dy = Math.max(0, Math.abs(word.y - point.y) - word.tall)
  return [Math.hypot(dx, dy) - point.reach * rings]
}

const turnedBy = (a: readonly number[], b: readonly number[]): number => {
  const by = Math.abs(Math.atan2(a[1]!, a[0]!) - Math.atan2(b[1]!, b[0]!))
  return Math.min(by, Math.PI * 2 - by)
}

function check(frames: readonly Frame[], name: Name): void {
  expect([...new Set(frames.flatMap(clashesIn))]).toEqual([])

  const seen = frames.map(({ words }) =>
    Math.max(
      0,
      ...words.filter(({ kind }) => kind === 'common' || kind === 'seal').map((one) => one.seen)
    )
  )
  // They go once and come back once, however slowly the wheel turns.
  const states = seen.map((one) => (one > 0.02 ? 'here' : 'gone'))
  const turns = states.filter((one, at) => at > 0 && one !== states[at - 1])
  expect(turns.length).toBeLessThanOrEqual(2)

  // Back, each is already where it stays.
  const back = states.lastIndexOf('gone') + 1
  const placesOf = (frame: Frame): string =>
    JSON.stringify(frame.words.map(({ text, x, y }) => [text, Math.round(x), Math.round(y)]))
  if (back < frames.length) {
    expect([...new Set(frames.slice(back).map(placesOf))].slice(1)).toEqual([])
  }

  const stop = frames.findLastIndex(({ isMoving }) => isMoving)
  const [last, still] = [nextWord(frames[stop]!), nextWord(frames[stop + 1]!)]
  if (last) {
    // It neither goes nor moves because the map stopped.
    expect(still).toBeDefined()
    expect(Math.hypot(last.x - still!.x, last.y - still!.y)).toBeLessThan(2)
    const inSight = frames.filter(({ next }) => next !== null)
    const sides = inSight.flatMap((frame) => {
      const word = nextWord(frame)
      return word ? [[word.x - frame.next!.x, word.y - frame.next!.y, frame.at] as const] : []
    })
    const changes = sides.filter(
      ([x, y], at) =>
        at > 0 &&
        Math.hypot(x - sides[at - 1]![0], y - sides[at - 1]![1]) > 14 &&
        turnedBy([x, y], sides[at - 1]!) > 0.35
    )
    const waits = changes.slice(1).map(([, , at], nth) => at - changes[nth]![2])
    expect(Math.min(Infinity, ...waits)).toBeGreaterThan(STAYS)
    const gaps = inSight.flatMap((frame) => gapOf(frame, RINGS[name])).toSorted((a, b) => a - b)
    expect(gaps[Math.floor(gaps.length / 2)]).toBeGreaterThan(7)
    expect(gaps[Math.floor(gaps.length / 2)]).toBeLessThan(17)
    expect(changes.length).toBeLessThanOrEqual(2)
  }
}

for (const size of SIZES) {
  for (const [name, nth, aim] of MAPS) {
    test(`${name}${nth ?? ''} at ${size.width}, ${aim}: names never blink, touch or jump`, async ({
      page
    }) => {
      await page.setViewportSize(size)
      await open(page, name, nth)
      if (aim === 'next point') {
        await aimAtNext(page)
      }
      const [closer, farther] = [await turn(page, -100), await turn(page, 100)]
      if (aim === 'middle' && nth === null) {
        expect(closer.at(-1)!.words.some(({ kind }) => kind === 'common')).toBe(true)
      }
      expect(closer.filter(({ isMoving }) => isMoving).length).toBeGreaterThan(5)
      check(closer, name)
      check(farther, name)
    })
  }
}

test('without motion the names go and come back at once', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage()
  await page.setViewportSize(SIZES[1]!)
  await open(page, 'tree', null)
  const frames = await turn(page, -100)
  const seen = frames.flatMap(({ words }) =>
    words.filter(({ kind }) => kind !== 'next').map((word) => word.seen)
  )
  expect(seen).toContain(1)
  expect(seen.filter((one) => one > 0 && one < 1)).toEqual([])
  await page.context().close()
})
