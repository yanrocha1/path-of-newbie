// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { showAtlas } from '../atlas/atlas-place'
import '../bring/bring-flow'
import { useBring } from '../bring/bring-state'
import { openPage } from '../browser/open-page'
import { openPlace } from '../playing/open-place'
import { openTab, showPiece, tabsShowing, useShellPlace } from './shell-place'
import type { TabId } from './tabs'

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

it.each<[string, TabId, () => void]>([
  ['the door itself', 'build', () => openTab('build')],
  ['a button of the panel', 'tree', () => openPlace('tree')],
  ['the last values', 'shop', () => openPlace('values')],
  ['a page', 'web', () => openPage('https://a.com/')],
  ['a route of the Atlas', 'atlas', () => showAtlas(undefined)]
])('takes the screen that brings a build away for %s, already on its tab', (_, tab, press) => {
  for (const wait of ['link', 'order'] as const) {
    useBring.setState({ open: true, wait })
    useShellPlace.setState({ tab, view: 'tabs', bringing: true })
    press()
    expect(useShellPlace.getState()).toMatchObject({ tab, view: 'tabs', bringing: false })
    // What waits for the person is still there to go back to.
    expect(useBring.getState().open).toBe(wait === 'order')
  }
})
