// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { WebEvent } from '../../../../shared/poe2/web'
import { activeTab, addTab, ownTabs, patchTab, useBrowser } from './browser-store'
import { GuideBeside } from './GuideBeside'
import { NOTICE_WAITS_MS } from './PageNotices'

const GUIDE = 'https://guia.example/monk'
const openUrl = vi.fn(async (_url: string) => undefined)
const heard = new Set<(event: WebEvent) => void>()
const closed = vi.fn()
const noButton = vi.fn()
const outside = vi.fn()
let root: Root
let place: HTMLElement

const show = (address: string | null): void =>
  act(() =>
    root.render(
      <div className="setup">
        <main>
          <GuideBeside address={address} onClose={closed} onNoButton={noButton} onOutside={outside}>
            <textarea />
          </GuideBeside>
        </main>
      </div>
    )
  )
const pane = (): HTMLElement | null => place.querySelector('.setup > .guide-pane')
const button = (label: RegExp): HTMLButtonElement | undefined =>
  [...place.querySelectorAll('button')].find((one) =>
    label.test(one.getAttribute('aria-label') ?? one.textContent ?? '')
  )
const beside = (): number => useBrowser.getState().beside as number

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  Object.assign(window, {
    api: {
      shell: { openUrl },
      poe2Web: {
        onEvent: (hear: (event: WebEvent) => void) => {
          heard.add(hear)
          return () => heard.delete(hear)
        }
      }
    }
  })
  for (const spy of [openUrl, closed, noButton, outside]) {
    spy.mockClear()
  }
  useBrowser.setState({ tabs: [], active: null, beside: null, refused: null, files: [] })
  place = document.body.appendChild(document.createElement('div'))
  root = createRoot(place)
})
afterEach(() => {
  act(() => root.unmount())
  place.remove()
  vi.useRealTimers()
})

it('opens beside what the person was writing, without starting it again', () => {
  show(null)
  expect(pane()).toBeNull()
  const writing = place.querySelector('textarea')
  show(GUIDE)
  expect(pane()?.querySelector('webview')?.getAttribute('src')).toBe(GUIDE)
  expect(place.querySelector('textarea')).toBe(writing)
})

it('is no page of the Browser tab, and closing it leaves those as they were', () => {
  addTab('https://a.example/')
  const before = useBrowser.getState().active
  show(GUIDE)
  expect(ownTabs(useBrowser.getState()).map((tab) => tab.start)).toEqual(['https://a.example/'])
  expect(activeTab(useBrowser.getState())?.id).toBe(before)
  show(null)
  expect(useBrowser.getState()).toMatchObject({ beside: null, active: before })
  expect(useBrowser.getState().tabs).toHaveLength(1)
  expect(heard.size).toBe(0)
})

it.each([
  'http://guia.example/',
  'https://192.168.0.1/',
  'file:///C:/a.html',
  'https://www.pathofexile.com/trade2/search/poe2/Standard'
])('does not open %s', (address) => {
  show(address)
  expect(pane()).toBeNull()
  expect(place.querySelector('[role=alert]')).not.toBeNull()
})

it('says what to look for on each site, and in words of its own on any other', () => {
  show('https://maxroll.gg/poe2/build-guides/x')
  expect(pane()?.textContent).toContain('Export Build Planner (GGG)')
  show('https://mobalytics.gg/poe-2/builds/x')
  expect(pane()?.textContent).toContain('Build Planner Export')
  expect(pane()?.textContent).toContain('Download Build File')
  show(GUIDE)
  expect(pane()?.querySelector('.guide-hint')?.textContent).not.toMatch(/[“”]/)
  act(() => button(/botão$|button$/)?.click())
  expect(noButton).toHaveBeenCalledOnce()
})

it('tells a check that a person is there from a site that failed, and leads out of the app', () => {
  show(GUIDE)
  act(() => patchTab(beside(), { refusedWith: 'person' }))
  const notice = (): string => pane()?.querySelector('.page-notice')?.textContent ?? ''
  const person = notice()
  expect(person).not.toContain('403')
  act(() => patchTab(beside(), { refusedWith: 403 }))
  expect(notice()).toContain('403')
  act(() => patchTab(beside(), { refusedWith: 'person' }))
  act(() => void vi.advanceTimersByTime(NOTICE_WAITS_MS))
  act(() => pane()?.querySelector<HTMLButtonElement>('.page-notice .action')?.click())
  expect(openUrl).toHaveBeenCalledWith(GUIDE)
  expect(outside).toHaveBeenCalledOnce()
})

it('closes when the page leaves for the trade site before anything showed', () => {
  show(GUIDE)
  act(() => useBrowser.setState({ tabs: [], beside: null }))
  expect(closed).toHaveBeenCalledOnce()
})
