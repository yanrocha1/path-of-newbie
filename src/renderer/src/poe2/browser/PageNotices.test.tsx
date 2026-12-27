// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { activeTab, addTab, beginPage, takeWebEvent, useBrowser } from './browser-store'
import { PageNotices } from './PageNotices'

const answer = vi.fn(async (_id: string, _answer: string) => undefined)
let root: Root
let place: HTMLElement

function Notices(): React.JSX.Element {
  return <PageNotices tab={useBrowser(activeTab)} />
}

const pass = (ms: number): void => act(() => void vi.advanceTimersByTime(ms))
const press = (): void =>
  act(() => {
    const button = place.querySelector<HTMLButtonElement>('button')
    // happy-dom presses buttons of a disabled group; a browser does not.
    if (!button?.closest('fieldset')?.disabled) {
      button?.click()
    }
  })
const wants = (id: string, name: string): void =>
  act(() =>
    takeWebEvent(
      { kind: 'wants-file', page: 1, id, site: 'a.com', name, program: false },
      () => useBrowser.getState().tabs[0]
    )
  )

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  Object.assign(window, { api: { poe2Web: { answer } } })
  answer.mockClear()
  useBrowser.setState({ tabs: [], active: null, refused: null, finding: false, files: [] })
  addTab('https://a.com/')
  place = document.body.appendChild(document.createElement('div'))
  root = createRoot(place)
  act(() => root.render(<Notices />))
})
afterEach(() => {
  act(() => root.unmount())
  place.remove()
  vi.useRealTimers()
})

it('a double click answers one question, not the one that came after it', () => {
  wants('guia', 'guia.txt')
  wants('virus', 'virus.exe')
  pass(1000)
  press()
  press()
  expect(answer.mock.calls).toEqual([['guia', 'yes']])
  pass(1000)
  press()
  expect(answer.mock.calls.at(-1)).toEqual(['virus', 'yes'])
})

it('a question that takes the place of another waits before it can be pressed', () => {
  wants('guia', 'guia.txt')
  wants('virus', 'virus.exe')
  pass(1000)
  act(() => takeWebEvent({ kind: 'withdrawn', id: 'guia' }, () => null))
  expect(place.textContent).toContain('virus.exe')
  press()
  expect(answer).not.toHaveBeenCalled()
})

it('nothing pushes a question to another place while the person reads it', () => {
  wants('guia', 'guia.txt')
  act(() => useBrowser.setState({ refused: 'internal' }))
  expect(place.querySelector('.page-notice')?.textContent).toContain('guia.txt')
})

it('a site that changes page all the time still lets the person answer', () => {
  const { id } = useBrowser.getState().tabs[0]
  const insist = (at: number): void =>
    act(() => {
      beginPage(id)
      const url = `https://www.pathofexile.com/trade2/search/${at}`
      takeWebEvent({ kind: 'wants-page', page: 1, url }, () => useBrowser.getState().tabs[0])
    })
  for (let at = 0; at < 10; at += 1) {
    insist(at)
    pass(100)
  }
  const buttons = [...place.querySelectorAll('button')]
  expect(place.querySelector('fieldset')?.disabled).toBe(false)
  act(() => buttons.at(-1)?.click())
  insist(11)
  expect(place.querySelector('.page-notice')).toBeNull()
})

it('asks before a site leads to the trade site, and says that it opens outside', () => {
  const openUrl = vi.fn(async () => undefined)
  Object.assign(window, { api: { poe2Web: { answer }, shell: { openUrl } } })
  const url = 'https://www.pathofexile.com/trade2'
  act(() => takeWebEvent({ kind: 'wants-page', page: 1, url }, () => useBrowser.getState().tabs[0]))
  expect(place.textContent).toContain('no seu navegador')
  expect(place.querySelector('button')?.textContent).toBe('Abrir no meu navegador')
  pass(1000)
  press()
  expect(openUrl).toHaveBeenCalledExactlyOnceWith(url)
  expect(useBrowser.getState().tabs).toHaveLength(1)
})
