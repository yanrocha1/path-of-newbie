import { beforeEach, describe, expect, it } from 'vitest'
import {
  activeTab,
  addBeside,
  addTab,
  beginPage,
  closeTab,
  dropQuestion,
  keepFile,
  showTab,
  takeWebEvent,
  useBrowser
} from './browser-store'
import { troubleOf } from './page-trouble'

const state = useBrowser.getState
const first = () => state().tabs[0]

beforeEach(() =>
  useBrowser.setState({
    tabs: [],
    active: null,
    beside: null,
    refused: null,
    finding: false,
    files: []
  })
)

describe('open pages', () => {
  it('shows the neighbour of a closed page, then the start page', () => {
    addTab('https://a.com/')
    addTab('https://b.com/')
    addTab('https://c.com/')
    const [a, b, c] = state().tabs
    showTab(b.id)
    closeTab(b.id)
    expect(state().active).toBe(c.id)
    closeTab(c.id)
    expect(state().active).toBe(a.id)
    closeTab(a.id)
    expect(activeTab(state())).toBeNull()
  })

  it('never shows the guide beside the first run in the place of a closed page', () => {
    addTab('https://a.com/')
    addBeside('https://guia.example/')
    const guide = addBeside('https://outro.example/')
    expect(state().tabs.map((tab) => tab.start)).toEqual([
      'https://a.com/',
      'https://outro.example/'
    ])
    closeTab(first().id)
    expect(state()).toMatchObject({ active: null, beside: guide })
    expect(state().tabs).toHaveLength(1)
  })

  it('keeps one question per page about new windows', () => {
    addTab('https://a.com/')
    for (const url of ['https://x.com/', 'https://y.com/']) {
      takeWebEvent({ kind: 'wants-page', page: 1, url }, first)
    }
    expect(first().questions).toEqual([{ kind: 'page', url: 'https://x.com/' }])
    dropQuestion(first(), first().questions[0])
    expect(first().questions).toEqual([])
  })

  it('keeps the question of a site that hops, and drops it when the person leaves', () => {
    addTab('https://a.com/')
    const { id } = first()
    const wants = (): void =>
      takeWebEvent({ kind: 'wants-page', page: 1, url: 'https://x.com/' }, first)
    const press = (): void => takeWebEvent({ kind: 'pressed', page: 1 }, first)
    wants()
    takeWebEvent({ kind: 'wants-copy', page: 1, id: 'q', site: 'a.com' }, first)
    const [asked] = first().questions
    beginPage(id)
    beginPage(id)
    expect(first().questions).toEqual([asked])
    expect(first().questions[0]).toBe(asked)
    press()
    beginPage(id)
    expect(first().questions).toEqual([])
    // The page they went to is on its own again.
    wants()
    beginPage(id)
    expect(first().questions).toHaveLength(1)
  })

  it('after an answer asks no more, however it hops, until the person presses something', () => {
    addTab('https://a.com/')
    const { id } = first()
    const wants = (): void =>
      takeWebEvent({ kind: 'wants-page', page: 1, url: 'https://x.com/' }, first)
    wants()
    dropQuestion(first(), first().questions[0])
    wants()
    beginPage(id)
    wants()
    expect(first().questions).toEqual([])
    takeWebEvent({ kind: 'wants-copy', page: 1, id: 'q', site: 'a.com' }, first)
    expect(first().questions).toHaveLength(1)
    takeWebEvent({ kind: 'pressed', page: 1 }, first)
    wants()
    expect(first().questions).toHaveLength(2)
  })

  it('ignores a page that is no longer open', () => {
    takeWebEvent({ kind: 'wants-page', page: 9, url: 'https://x.com/' }, () => null)
    expect(state().tabs).toEqual([])
  })

  it('takes back a question whose page left', () => {
    addTab('https://a.com/')
    takeWebEvent({ kind: 'wants-copy', page: 1, id: 'q', site: 'a.com' }, first)
    takeWebEvent({ kind: 'withdrawn', id: 'q' }, first)
    expect(first().questions).toEqual([])
  })

  it('follows a file until it is saved, and says when it was not', () => {
    keepFile({ id: 'f', name: 'a.txt' })
    takeWebEvent({ kind: 'file-moved', id: 'f', part: 0.5 }, first)
    expect(state().files[0].part).toBe(0.5)
    takeWebEvent({ kind: 'file-ended', id: 'f', saved: true }, first)
    expect(state().files[0].state).toBe('saved')
    keepFile({ id: 'g', name: 'b.txt' })
    takeWebEvent({ kind: 'file-ended', id: 'g', saved: false }, first)
    expect(state().files.map((file) => file.state)).toEqual(['saved', 'failed'])
  })
})

it('says in plain words why a page did not open', () => {
  expect(troubleOf(-3, true)).toBeNull()
  expect(troubleOf(-105, true)).toBe('notFound')
  expect(troubleOf(-105, false)).toBe('offline')
  expect(troubleOf(-106, true)).toBe('offline')
  expect(troubleOf(-118, true)).toBe('noAnswer')
  expect(troubleOf(-202, true)).toBe('unsafe')
  expect(troubleOf(-20, true)).toBe('internal')
  expect(troubleOf(-130, true)).toBe('wayDown')
  expect(troubleOf(-310, true)).toBe('other')
})
