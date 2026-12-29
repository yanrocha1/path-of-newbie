import { expect, it, vi } from 'vitest'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useShellPlace } from '../shell/shell-place'
import { addBeside, patchTab, useBrowser } from './browser-store'
import { goToWritten, openBeside, openPage } from './open-page'

const openOutside = vi.hoisted(() => vi.fn())
vi.mock('../screens/open-outside', () => ({ openOutside }))

it('shows the page even when only the conversation was on the screen', () => {
  usePoe2Preferences.setState({ panelHidden: true })
  useShellPlace.setState({ tab: 'playing', view: 'second', chatting: true })
  openPage('https://a.com/')
  expect(usePoe2Preferences.getState().panelHidden).toBe(false)
  expect(useShellPlace.getState()).toMatchObject({ tab: 'web', view: 'tabs', chatting: false })
  expect(useBrowser.getState().tabs.map((tab) => tab.address)).toEqual(['https://a.com/'])
})

it('sends the official trade site to the own browser and opens no page for it', () => {
  useBrowser.setState({ tabs: [], active: null, refused: null })
  useShellPlace.setState({ tab: 'build' })
  // A link of the conversation leaves the app where it is.
  openPage('https://www.pathofexile.com/trade2')
  expect(useShellPlace.getState().tab).toBe('build')
  expect(useBrowser.getState()).toMatchObject({ tabs: [], refused: null })
  useShellPlace.setState({ tab: 'web' })
  expect(goToWritten('pathofexile2.com/pt/trade')).toBe(true)
  expect(useBrowser.getState()).toMatchObject({ tabs: [], refused: 'trade' })
  expect(openOutside.mock.calls).toEqual([
    ['https://www.pathofexile.com/trade2'],
    ['https://pathofexile2.com/pt/trade']
  ])
})

it('keeps in the guide’s place what the guide leads to', () => {
  useBrowser.setState({ tabs: [], active: null, refused: null })
  useShellPlace.setState({ tab: 'build' })
  openOutside.mockClear()
  const id = addBeside('https://guia.example/')
  openBeside(id, 'https://guia.example/planejador')
  expect(useBrowser.getState().tabs).toMatchObject([
    { id, address: 'https://guia.example/planejador' }
  ])
  openBeside(id, 'https://www.pathofexile.com/trade2')
  openBeside(id, 'http://192.168.0.1/')
  expect(useBrowser.getState().tabs[0].address).toBe('https://guia.example/planejador')
  expect(openOutside.mock.calls).toEqual([['https://www.pathofexile.com/trade2']])
  expect(useShellPlace.getState().tab).toBe('build')
})

it('tries again an address that is open and did not come', () => {
  useBrowser.setState({ tabs: [], active: null, refused: null })
  openPage('https://a.com/')
  const id = useBrowser.getState().active!
  patchTab(id, { trouble: 'offline', loading: false })
  openPage('https://a.com/')
  expect(useBrowser.getState().tabs).toMatchObject([{ id, trouble: null, loading: true }])
})
