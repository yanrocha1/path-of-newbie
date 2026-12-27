// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { addTab, useBrowser } from './browser-store'
import { goTo, loseWay, refuseWay, watchView } from './web-views'

it('the bar follows the page on the screen, and a failure says its reason', () => {
  const view = Object.assign(document.createElement('div'), {
    getURL: () => 'https://a.com/pagina',
    canGoBack: () => false,
    canGoForward: () => false,
    loadURL: async () => undefined
  })
  addTab('https://a.com/pagina')
  const tab = (): { address: string; loading: boolean } => useBrowser.getState().tabs[0]
  const { id } = useBrowser.getState().tabs[0]
  const stop = watchView(id, view as never)
  goTo(id, 'https://banco.com/vazio')
  expect(tab().address).toBe('https://banco.com/vazio')
  view.dispatchEvent(new Event('did-stop-loading'))
  expect(tab()).toMatchObject({ address: 'https://a.com/pagina', loading: false })
  const fail = (): void =>
    void view.dispatchEvent(
      Object.assign(new Event('did-fail-load'), {
        isMainFrame: true,
        errorCode: -120,
        validatedURL: 'https://nao-existe.com/'
      })
    )
  loseWay(useBrowser.getState().tabs[0])
  fail()
  expect(tab()).toMatchObject({ address: 'https://nao-existe.com/', trouble: 'notFound' })
  view.dispatchEvent(Object.assign(new Event('did-start-navigation'), { isMainFrame: true }))
  fail()
  expect(tab()).toMatchObject({ trouble: 'noAnswer' })
  // Refused right after a failure: no page to stay on, so the tab says why.
  view.dispatchEvent(Object.assign(new Event('did-start-navigation'), { isMainFrame: true }))
  refuseWay(useBrowser.getState().tabs[0])
  expect(tab()).toMatchObject({ trouble: 'internal' })
  stop()
})

it('a page that went out leaves no empty tab, and one already open stays', () => {
  const pressed = vi.fn(async () => undefined)
  Object.assign(window, { api: { poe2Web: { pressed } } })
  useBrowser.setState({ tabs: [], active: null, refused: null })
  let at = 'about:blank'
  addTab('https://curto.com/a')
  const [tab] = useBrowser.getState().tabs
  const view = Object.assign(document.createElement('div'), {
    getURL: () => at,
    getWebContentsId: () => 7,
    loadURL: async () => undefined
  })
  const stop = watchView(tab.id, view as never)
  at = 'https://a.com/'
  goTo(tab.id, 'https://curto.com/b')
  expect(pressed).toHaveBeenCalledExactlyOnceWith(7)
  refuseWay(tab, 'trade')
  expect(useBrowser.getState()).toMatchObject({ refused: 'trade', tabs: [{ address: at }] })
  at = 'about:blank'
  refuseWay(tab, 'trade')
  expect(useBrowser.getState()).toMatchObject({ refused: 'trade', tabs: [], active: null })
  stop()
})
