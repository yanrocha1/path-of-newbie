// @vitest-environment happy-dom
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { PICTURE_AGAIN_MS } from '../../../../shared/poe2/game-pictures'
import { GamePicture } from './GamePicture'
import { ItemImage } from '../shell/item-images'
import { picturesAre } from './picture-door'

const PICTURE = 'data:image/png;base64,AAAA'
const get = vi.fn<(key: string) => Promise<string | null>>()
let looks: { element: Element; tell: (isIntersecting: boolean) => void }[]
let isHidden: boolean

class Watch {
  constructor(private readonly told: (entries: { isIntersecting: boolean }[]) => void) {}
  observe(element: Element): void {
    looks.push({ element, tell: (isIntersecting) => this.told([{ isIntersecting }]) })
  }
  disconnect(): void {
    looks = []
  }
}

const settle = (): Promise<void> => act(async () => new Promise((done) => setTimeout(done, 5)))
const seen = async (isIntersecting = true): Promise<void> => {
  looks.at(-1)?.tell(isIntersecting)
  await settle()
}
const show = (): HTMLElement =>
  render(
    <i>
      <GamePicture of="gem:Fireball">
        <svg />
      </GamePicture>
    </i>
  ).container.firstElementChild as HTMLElement

beforeEach(() => {
  looks = []
  isHidden = false
  get.mockReset().mockResolvedValue(PICTURE)
  vi.stubGlobal('IntersectionObserver', Watch)
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => isHidden)
  HTMLImageElement.prototype.decode = async () => {}
  Object.assign(window, { api: { poe2Pictures: { get, onChanged: () => () => {} } } })
  picturesAre(true)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('shows our symbol, and asks for the picture only once the person sees it', async () => {
  const place = show()
  await settle()
  await seen(false)
  expect(get).not.toHaveBeenCalled()
  expect(place.querySelector('svg')).not.toBeNull()
  await seen()
  expect(get).toHaveBeenCalledExactlyOnceWith('gem:Fireball')
  expect(place.querySelector('img')?.getAttribute('src')).toBe(PICTURE)
  expect(place.querySelector('svg')).toBeNull()
})

it('asks for nothing in a hidden window, and does when it comes back', async () => {
  isHidden = true
  show()
  await seen()
  expect(looks).toEqual([])
  expect(get).not.toHaveBeenCalled()
  isHidden = false
  document.dispatchEvent(new Event('visibilitychange'))
  await seen()
  expect(get).toHaveBeenCalledOnce()
})

it.each([
  ['none comes', async () => null],
  ['main fails', () => Promise.reject(new Error('no'))]
])('keeps the symbol when %s', async (_what, answer) => {
  get.mockImplementation(answer)
  const place = show()
  await seen()
  expect(place.querySelector('svg')).not.toBeNull()
  expect(place.querySelector('img')).toBeNull()
})

/** With a clock of our own: until just before the time, and then the time. */
const wait = (ms: number): Promise<void> =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
const seenNow = async (): Promise<void> => {
  looks.at(-1)?.tell(true)
  await wait(0)
}

it('asks again by itself, each time later, and shows the picture that then comes', async () => {
  vi.useFakeTimers()
  get.mockResolvedValue(null)
  const place = show()
  await seenNow()
  const [first, second] = PICTURE_AGAIN_MS as [number, number]
  expect(second).toBeGreaterThan(first)
  await wait(first - 1)
  await seenNow()
  expect(get).toHaveBeenCalledTimes(1)
  await wait(1)
  await seenNow()
  expect(get).toHaveBeenCalledTimes(2)
  get.mockResolvedValue(PICTURE)
  await wait(second)
  await seenNow()
  expect(place.querySelector('img')?.getAttribute('src')).toBe(PICTURE)
  await wait(24 * 60 * 60_000)
  expect(get).toHaveBeenCalledTimes(3)
})

it('gives up after a few times, and at once when it leaves the screen or is turned off', async () => {
  vi.useFakeTimers()
  get.mockResolvedValue(null)
  show()
  for (const ms of [0, ...PICTURE_AGAIN_MS, 24 * 60 * 60_000]) {
    await wait(ms)
    await seenNow()
  }
  expect(get).toHaveBeenCalledTimes(1 + PICTURE_AGAIN_MS.length)
  for (const end of [cleanup, () => act(() => picturesAre(false))]) {
    cleanup()
    get.mockClear()
    show()
    await seenNow()
    end()
    await wait(24 * 60 * 60_000)
    await seenNow()
    expect(get).toHaveBeenCalledTimes(1)
  }
})

it('goes back to the symbol, and asks no more, when it is turned off', async () => {
  const place = show()
  await seen()
  act(() => picturesAre(false))
  expect(place.querySelector('svg')).not.toBeNull()
  expect(place.querySelector('img')).toBeNull()
  await seen()
  expect(get).toHaveBeenCalledOnce()
})

it('keeps a tall one inside its frame', async () => {
  const styles = path.join(import.meta.dirname, '../styles/poe2-playing.css')
  const [, rules = ''] = (await readFile(styles, 'utf8')).split('\n  .pl-drawing {')
  expect(rules.slice(0, rules.indexOf('}'))).toContain('grid-template: 100% / 100%')
})

it('is never drawn larger than it is, whatever the room, and says no other size than its own', async () => {
  const place = show()
  await settle()
  await seen()
  const { container } = render(<ItemImage name="Sapphire_Ring" />)
  for (const img of [place.querySelector('img'), container.querySelector('img')]) {
    expect(img?.style.objectFit).toBe('scale-down')
    expect(img?.hasAttribute('srcset')).toBe(false)
  }
})
