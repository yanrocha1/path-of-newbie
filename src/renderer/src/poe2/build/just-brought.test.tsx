// @vitest-environment happy-dom
import { act, useRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { watchMotion } from '../motion/motion'
import { useLivingSymbols } from '../motion/use-motion'
import { tellBrought, useBroughtBuild } from './just-brought'

// The build builds itself up first; the symbols, which tell of nothing, go round after it.
let began: { at: number; what: string }[] = []
let stop = (): void => {}
let root: Root

function Page({ isCovered }: { isCovered: boolean }): React.JSX.Element {
  const screen = useRef<HTMLDivElement>(null)
  const brought = useBroughtBuild(screen, isCovered)
  useLivingSymbols(screen, `build ${brought}`, isCovered)
  return (
    <div ref={screen}>
      <div className="screen-title" />
      <div data-gesture="life">
        <span className="living">
          <svg />
        </span>
      </div>
    </div>
  )
}
const show = (isCovered: boolean): void => act(() => root.render(<Page isCovered={isCovered} />))
const wait = (time: number) => act(() => vi.advanceTimersByTimeAsync(time))

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers({ now: 0 })
  began = []
  document.body.innerHTML = '<div></div>'
  root = createRoot(document.body.firstElementChild!)
  Element.prototype.animate = function (this: Element, _frames: unknown, options: unknown) {
    const { duration, delay = 0 } = options as { duration: number; delay?: number }
    began.push({ at: Date.now(), what: this.closest('[data-gesture]') ? 'symbol' : 'page' })
    const move = { playState: 'running', finish: () => {}, finished: Promise.resolve() }
    move.finished = new Promise((done) => {
      move.finish = () => {
        move.playState = 'finished'
        done()
      }
      setTimeout(move.finish, delay + duration)
    })
    return move
  } as unknown as Element['animate']
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  document.elementFromPoint = () => document.querySelector('[data-gesture]')
  stop = watchMotion(true)
})
afterEach(async () => {
  act(() => root.unmount())
  stop()
  // Past what was still moving, which ends by itself.
  await vi.advanceTimersByTimeAsync(3000)
  expect(vi.getTimerCount()).toBe(0)
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('goes round the symbols again once the build brought has shown up', async () => {
  show(false)
  await wait(8000)
  began = []
  act(() => tellBrought())
  await wait(2000)
  expect(began.map(({ what }) => what)).toEqual(['page', 'symbol'])
  expect(began[1]!.at - began[0]!.at).toBeGreaterThanOrEqual(320)
})

it('keeps no turn under the steps that bring it, and begins when they leave', async () => {
  show(true)
  await wait(60_000)
  act(() => tellBrought())
  expect(began).toEqual([])
  expect(vi.getTimerCount()).toBe(0)
  show(false)
  await wait(2000)
  expect(began.map(({ what }) => what)).toEqual(['page', 'symbol'])
})
