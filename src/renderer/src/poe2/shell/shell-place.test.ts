// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { showPiece, tabsShowing } from './shell-place'

it('opens the tab where the piece is', () => {
  expect(tabsShowing('item:ring1')).toEqual(['build'])
  expect(tabsShowing('stat:chaos')).toEqual(['build'])
  expect(tabsShowing('gem:despair')).toEqual(['build'])
  expect(tabsShowing('tree:3215')).toEqual(['tree'])
  expect(tabsShowing('atlas:1621')).toEqual(['atlas'])
})

it('goes to a piece that its tab draws only a little later, once', async () => {
  const frame = (): Promise<unknown> => new Promise((next) => requestAnimationFrame(next))
  showPiece('gem:late', 2)
  await frame()
  await frame()
  const mark = document.createElement('mark')
  mark.dataset.pieceNumber = '2'
  mark.scrollIntoView = vi.fn()
  document.body.append(mark)
  await vi.waitFor(() => expect(mark.scrollIntoView).toHaveBeenCalledOnce())
  await frame()
  await frame()
  expect(mark.scrollIntoView).toHaveBeenCalledOnce()
  mark.remove()
})
