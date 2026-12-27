import { expect, it, vi } from 'vitest'
import { addTab, useBrowser } from '../browser/browser-store'
import { leaveSites } from './leave-sites'

const forgetSites = vi.fn(async () => true)
vi.stubGlobal('window', { api: { poe2Web: { forgetSites } } })

it('closes the pages before it erases, and says when something may have stayed', async () => {
  addTab('https://a.com/')
  forgetSites.mockImplementationOnce(async () => {
    expect(useBrowser.getState().tabs).toEqual([])
    return true
  })
  expect(await leaveSites()).toBe(true)
  forgetSites.mockResolvedValueOnce(false)
  expect(await leaveSites()).toBe(false)
  forgetSites.mockRejectedValueOnce(new Error('closed'))
  expect(await leaveSites()).toBe(false)
})
