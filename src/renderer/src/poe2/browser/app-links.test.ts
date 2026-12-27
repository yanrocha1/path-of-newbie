import { expect, it, vi } from 'vitest'
import {
  buildHttpLinkActions,
  httpLinkActionDestinationsFor
} from '@/lib/browser/navigation/http-link-destinations'
import { openHttpLink } from '@/lib/browser/navigation/http-link-routing'
import { nameLinkPlaces, openLinksWith } from './app-links'

const openUrl = vi.fn(async () => true)
vi.stubGlobal('window', { api: { shell: { openUrl } } })

it('opens a link of the conversation here, and in the own browser only when chosen', async () => {
  const opened: string[] = []
  openLinksWith((url) => opened.push(url))
  nameLinkPlaces({ orca: 'Abrir aqui', system: 'Abrir no meu navegador' })

  const places = httpLinkActionDestinationsFor({ openLinksInApp: false }, { kind: 'local' }, false)
  const { primary, alternate } = buildHttpLinkActions(places, () => {})
  expect([primary.label, alternate?.label]).toEqual(['Abrir aqui', 'Abrir no meu navegador'])

  openHttpLink('https://www.poe2wiki.net/', { forceInApp: true })
  expect(opened).toEqual(['https://www.poe2wiki.net/'])
  openHttpLink('https://www.poe2wiki.net/', { forceSystemBrowser: true })
  await vi.waitFor(() => expect(openUrl).toHaveBeenCalledOnce())
  expect(opened).toHaveLength(1)
})

it('offers the trade site only in the own browser', () => {
  openLinksWith(() => {})
  const places = (url: string): unknown =>
    httpLinkActionDestinationsFor({ openLinksInApp: true }, { kind: 'local' }, false, url)
  expect(places('https://pathofexile2.com/trade/search/poe2/A/b')).toEqual({ primary: 'system' })
  // The address the searches had before, as an old conversation still has it.
  expect(places('https://www.pathofexile.com/trade2/search/poe2/A/b')).toEqual({
    primary: 'system'
  })
  expect(places('https://www.pathofexile.com/forum')).toMatchObject({ primary: 'orca' })
})
