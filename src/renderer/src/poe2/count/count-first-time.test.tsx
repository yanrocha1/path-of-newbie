// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { useCount } from './count-store'
import { CountFirstTime } from './CountSetting'

const told: string[] = []
let look: (ratio: number) => void = () => {}

beforeEach(() => {
  cleanup()
  told.length = 0
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(tell: (entries: { intersectionRatio: number }[]) => void) {
        look = (intersectionRatio) => tell([{ intersectionRatio }])
      }
      observe(): void {}
      disconnect(): void {}
    }
  )
  Reflect.set(window, 'api', {
    poe2Count: {
      shown: async () => void told.push('shown'),
      close: async () => void told.push('close')
    }
  })
  useCount.setState({ state: { isHere: true, on: true, notice: true }, failed: null })
})

it('says nothing to main while the box is out of sight, even after the person leaves', () => {
  const { unmount } = render(<CountFirstTime />)
  act(() => look(0))
  act(() => look(0.5))
  unmount()
  expect(told).toEqual([])
})

it('says it was seen once it is in sight, and answered when the person leaves', () => {
  const { unmount } = render(<CountFirstTime />)
  act(() => look(0.95))
  expect(told).toEqual(['shown'])
  unmount()
  expect(told).toEqual(['shown', 'close'])
})
