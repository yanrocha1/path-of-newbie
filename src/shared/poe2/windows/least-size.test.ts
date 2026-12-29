import { describe, expect, it } from 'vitest'
import { fitWindow, leastWindow } from './least-size'

const NO_FRAME = { width: 0, height: 0 }
const area = (width: number, height: number, x = 0, y = 0) => ({ x, y, width, height })

describe('the smallest the window gets', () => {
  it.each([
    // monitor (free area), enlarged by, smallest window
    ['Full HD', area(1920, 1040), 1, 1093, 614],
    ['Full HD', area(1920, 1040), 1.2, 1312, 737],
    ['Full HD', area(1920, 1040), 1.3, 1421, 799],
    ['4K at 100%', area(3840, 2120), 1.3, 1421, 799],
    ['a small app', area(1920, 1040), 0.7, 766, 430],
    ['1366 by 768', area(1366, 728), 1, 1093, 614],
    ['1366 by 768', area(1366, 728), 1.3, 1366, 728],
    ['Full HD at 150%', area(1280, 680), 1, 1093, 614],
    ['Full HD at 150%', area(1280, 680), 1.3, 1280, 680],
    ['1366 by 768 at 150%', area(910, 472), 1, 910, 472],
    ['on its side', area(1080, 1880), 1, 1080, 614]
  ])('%s %o at %f', (_name, room, factor, width, height) => {
    expect(leastWindow(factor, room, NO_FRAME)).toEqual({ width, height })
  })

  it('leaves the page its size inside a window with a frame', () => {
    const least = leastWindow(1, area(1920, 1040), { width: 16, height: 39 })
    expect(least).toEqual({ width: 1109, height: 653 })
  })
})

describe('the window made to fit', () => {
  const LEAST = { width: 1093, height: 614 }

  it('grows from its place, and comes back into the monitor when it would leave it', () => {
    expect(fitWindow(area(700, 500, 100, 80), LEAST, area(1920, 1040))).toEqual(
      area(1093, 614, 100, 80)
    )
    expect(fitWindow(area(700, 500, 1200, 520), LEAST, area(1920, 1040))).toEqual(
      area(1093, 614, 827, 426)
    )
  })

  it('stays inside a monitor at the left, and gives way to a small one', () => {
    const left = area(1280, 680, -1280, 200)
    expect(fitWindow(area(600, 420, -700, 700), LEAST, left)).toEqual(area(1093, 614, -1093, 266))
    expect(fitWindow(area(1920, 1040, 0, 0), { width: 910, height: 472 }, area(910, 472))).toEqual(
      area(910, 472)
    )
  })

  it('leaves alone a window the person put partly outside', () => {
    const put = area(1200, 700, 1000, 600)
    expect(fitWindow(put, LEAST, area(1920, 1040))).toEqual(put)
    expect(fitWindow(put, LEAST, area(1920, 1040), true)).toEqual(area(1200, 700, 720, 340))
  })

  it('does not fight the border Windows hides past the edge of a snapped window', () => {
    const half = area(1293, 1047, -7, 0)
    expect(fitWindow(half, LEAST, area(2560, 1040), true)).toEqual(half)
  })
})
