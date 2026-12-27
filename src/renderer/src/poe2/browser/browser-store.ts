import { create } from 'zustand'
import type { WebEvent } from '../../../../shared/poe2/web'
import type { PageTrouble } from './page-trouble'

export type PageQuestion =
  | { kind: 'page'; url: string }
  | { kind: 'copy'; id: string; site: string }
  | { kind: 'file'; id: string; site: string; name: string; program: boolean }

export type WebTab = {
  id: number
  /** Where it began. The page is opened with it once; later addresses never reopen it. */
  start: string
  address: string
  title: string
  loading: boolean
  canBack: boolean
  canForward: boolean
  trouble: PageTrouble | null
  /** The site itself answered with an error, or wants to be sure a person is there; its page shows. */
  refusedWith: number | 'person' | null
  questions: readonly PageQuestion[]
  /** The person pressed something, so the next page is where they go, not where the site hops. */
  pressed: boolean
  /** They answered a site that wants another page. It asks no more until they press something. */
  answered: boolean
}

export type SavedFile = {
  id: string
  name: string
  part: number | null
  state: 'coming' | 'saved' | 'failed'
}

type BrowserState = {
  tabs: readonly WebTab[]
  /** Null shows the start page. */
  active: number | null
  /** The page of the guide open beside the first run. It is not one of the Browser tab's. */
  beside: number | null
  /** Why the last address did not open here. */
  refused: 'unreadable' | 'internal' | 'trade' | null
  finding: boolean
  files: readonly SavedFile[]
}

/** Nothing of this is kept: with the app closed no page comes back by itself. */
export const useBrowser = create<BrowserState>(() => ({
  tabs: [],
  active: null,
  beside: null,
  refused: null,
  finding: false,
  files: []
}))

/** Each page takes memory from the game. */
export const PAGE_LIMIT = 8
let lastId = 0

export function activeTab(state: BrowserState): WebTab | null {
  return state.tabs.find((tab) => tab.id === state.active) ?? null
}

function newTab(url: string): WebTab {
  return {
    id: ++lastId,
    start: url,
    address: url,
    title: '',
    loading: true,
    canBack: false,
    canForward: false,
    trouble: null,
    refusedWith: null,
    questions: [],
    pressed: false,
    answered: false
  }
}

export function addTab(url: string): void {
  const tab = newTab(url)
  useBrowser.setState(({ tabs }) => ({
    tabs: [...tabs, tab],
    active: tab.id,
    refused: null,
    finding: false
  }))
}

/** One at a time: another address takes the place of the one before. */
export function addBeside(url: string): number {
  const tab = newTab(url)
  useBrowser.setState(({ tabs, beside }) => ({
    tabs: [...tabs.filter(({ id }) => id !== beside), tab],
    beside: tab.id,
    refused: null
  }))
  return tab.id
}

/** The pages of the Browser tab. */
export function ownTabs({
  tabs,
  beside
}: Pick<BrowserState, 'tabs' | 'beside'>): readonly WebTab[] {
  return beside === null ? tabs : tabs.filter(({ id }) => id !== beside)
}

export function patchTab(id: number, change: Partial<Omit<WebTab, 'id' | 'start'>>): void {
  useBrowser.setState(({ tabs }) => ({
    tabs: tabs.map((tab) => (tab.id === id ? { ...tab, ...change } : tab))
  }))
}

export function showTab(id: number | null): void {
  useBrowser.setState({ active: id, refused: null, finding: false })
}

/** The page beside it takes its place. */
export function closeTab(id: number): void {
  useBrowser.setState(({ tabs, active, beside }) => {
    if (id === beside) {
      return { tabs: tabs.filter((tab) => tab.id !== id), beside: null, refused: null }
    }
    const own = ownTabs({ tabs, beside })
    const place = own.findIndex((tab) => tab.id === id)
    const left = own.filter((tab) => tab.id !== id)
    const next = left[Math.min(place, left.length - 1)]?.id ?? null
    return {
      tabs: tabs.filter((tab) => tab.id !== id),
      active: active === id ? next : active,
      refused: null,
      finding: false
    }
  })
}

export function closeAllTabs(): void {
  useBrowser.setState({ tabs: [], active: null, beside: null, refused: null, finding: false })
}

const sameQuestion = (a: PageQuestion, b: PageQuestion): boolean =>
  a.kind === 'page' ? b.kind === 'page' : b.kind !== 'page' && a.id === b.id

/** The person answered it. */
export function dropQuestion(tab: WebTab, question: PageQuestion): void {
  patchTab(tab.id, {
    questions: tab.questions.filter((other) => !sameQuestion(other, question)),
    ...(question.kind === 'page' ? { answered: true } : {})
  })
}

export function pressPage(id: number): void {
  patchTab(id, { pressed: true, answered: false })
}

/** Another page begins in the tab. A site that hops by itself keeps its question on the screen, or
 *  the person would never have the time to answer it. */
export function beginPage(id: number): void {
  useBrowser.setState(({ tabs }) => ({
    tabs: tabs.map((tab) =>
      tab.id === id
        ? {
            ...tab,
            trouble: null,
            refusedWith: null,
            pressed: false,
            questions: tab.pressed ? [] : tab.questions.filter(({ kind }) => kind === 'page')
          }
        : tab
    )
  }))
}

function addQuestion(tab: WebTab, question: PageQuestion): void {
  // A page asking for window after window gets one question, not a pile.
  if (!tab.questions.some((other) => sameQuestion(other, question))) {
    patchTab(tab.id, { questions: [...tab.questions, question] })
  }
}

/** What main told about a page or a file. `tabOf` finds the tab of a page's number. */
export function takeWebEvent(event: WebEvent, tabOf: (page: number) => WebTab | null): void {
  switch (event.kind) {
    case 'wants-page':
    case 'wants-copy':
    case 'wants-file': {
      const tab = tabOf(event.page)
      if (!tab || (event.kind === 'wants-page' && tab.answered)) {
        return
      }
      addQuestion(
        tab,
        event.kind === 'wants-page'
          ? { kind: 'page', url: event.url }
          : event.kind === 'wants-copy'
            ? { kind: 'copy', id: event.id, site: event.site }
            : {
                kind: 'file',
                id: event.id,
                site: event.site,
                name: event.name,
                program: event.program
              }
      )
      return
    }
    case 'pressed': {
      const tab = tabOf(event.page)
      if (tab) {
        pressPage(tab.id)
      }
      return
    }
    case 'site-refused': {
      const tab = tabOf(event.page)
      if (tab) {
        patchTab(tab.id, { refusedWith: event.person ? 'person' : event.status })
      }
      return
    }
    case 'file-moved':
      useBrowser.setState(({ files }) => ({
        files: files.map((file) => (file.id === event.id ? { ...file, part: event.part } : file))
      }))
      return
    case 'file-ended':
      useBrowser.setState(({ files }) => ({
        // A file the person gave up on already left the list, so what ends unsaved here failed.
        files: files.map((file) =>
          file.id === event.id ? { ...file, state: event.saved ? 'saved' : 'failed' } : file
        )
      }))
      withdraw(event.id)
      return
    case 'withdrawn':
      withdraw(event.id)
      break
    // These act on the page or on the app: web-views.ts.
    case 'way-refused':
    case 'trade-outside':
    case 'way-lost':
    case 'key':
  }
}

function withdraw(id: string): void {
  useBrowser.setState(({ tabs }) => ({
    tabs: tabs.map((tab) => ({
      ...tab,
      questions: tab.questions.filter((question) => question.kind === 'page' || question.id !== id)
    }))
  }))
}

export function keepFile(file: { id: string; name: string }): void {
  useBrowser.setState(({ files }) => ({
    files: [...files, { id: file.id, name: file.name, part: null, state: 'coming' }]
  }))
}

export function dropFile(id: string): void {
  useBrowser.setState(({ files }) => ({ files: files.filter((file) => file.id !== id) }))
}
