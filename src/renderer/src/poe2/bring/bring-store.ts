import type {
  DroppedFile,
  LeftOut,
  LeftOutWhy,
  Poe2BroughtNews
} from '../../../../shared/poe2/build'
import { buildsInPage, MAX_PAGE_BYTES } from '../../../../shared/poe2/build/page-builds'
import { phasesInPage, type PagePhases } from '../../../../shared/poe2/build/page-variants'
import { BUILD_ERRORS } from '../build/build-error-text'
import {
  forgetImportError,
  importBuild,
  importDroppedBuild,
  linkIn,
  useBuild
} from '../build/current-build'
import { giveFilesTo } from '../build/several-files'
import { markByHand } from '../playing/live-character'
import { ownerOf } from '../playing/live-owner'
import { updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import {
  answerInTurn,
  arrived,
  askLevel,
  begin,
  backToBuild,
  inUseNow,
  endBring,
  goBackToIt,
  goOn,
  goOnOrBegin,
  hasBuildCome,
  readingEnds,
  setAside,
  take,
  tellError
} from './bring-flow'
import { NO_LIST, openGuide, saysToSave } from './bring-guide'
import { trayTakes } from './bring-parts'
import { add, say, useBring, type Choice, type Say, type Wait } from './bring-state'
import { isVideoLink, linkInWords } from './build-in-text'

const FIRST_LEVEL = 1
const LAST_LEVEL = 100

/** Opens the screen that brings a build. One already going on stays where it is. */
export function startBring(): void {
  if (goBackToIt()) {
    return
  }
  const { setupDone, character } = usePoe2Preferences.getState()
  if (!setupDone && character === 'build' && useBuild.getState().build) {
    // The app closed in the middle of the first run, or the file was dropped before this step.
    begin([{ who: 'build' }])
    askLevel(true)
    return
  }
  begin([])
  tellError()
}

export const closeBring = endBring

const MIDWAY: ReadonlySet<Wait> = new Set<Wait>(['choose', 'group', 'target', 'place'])

async function readLink(link: string): Promise<void> {
  if (isVideoLink(link)) {
    const { wait, tray, draft, changed, levelOf } = useBring.getState()
    const isMidway = tray.length + draft.length > 0 || changed || levelOf || MIDWAY.has(wait)
    // What waits stays: there is nothing to open.
    add(say({ key: 'bringVideo' }), isMidway ? {} : { wait: 'link', page: null, guide: null })
    return
  }
  const before = inUseNow()
  if (await importBuild(link)) {
    await arrived(false, before)
    return
  }
  if (useBuild.getState().error !== 'link-not-accepted') {
    tellError()
    return
  }
  forgetImportError()
  if (!openGuide(link, false)) {
    add(saysToSave('bringOtherSite'), { ...setAside(), wait: 'page', page: link, written: null })
  }
}

export const isCode = (text: string): boolean => /^<|^[\w+/=-]{80,}$/.test(text)
const MOST_SHOWN = 120
/** Only a level: said again, it corrects the one before. */
const LONE_LEVEL = /^(?:n[i\u00ed]vel|level|lvl|nv)?\.?\s*\d{1,3}$/i
const isQuestion = (text: string): boolean => text.includes('?') || text.split(/\s+/).length > 3

const inLine = new Set<string>()

/** What the person wrote in one of the fields. */
export async function answerBring(written: string): Promise<void> {
  const text = written.trim()
  if (!text || inLine.has(text)) {
    return
  }
  inLine.add(text)
  add({ who: 'me', text: text.length > MOST_SHOWN ? `${text.slice(0, MOST_SHOWN)}\u2026` : text })
  await answerInTurn(() => answerTo(text).finally(() => inLine.delete(text)))
}

async function answerTo(text: string): Promise<void> {
  const { wait } = useBring.getState()
  const link = linkInWords(text)
  const code = !link || text.startsWith('<') ? isCode(text) : false
  if (code) {
    await take(() => importBuild(text))
  } else if (link) {
    await readLink(link)
  } else if (wait === 'level' || (wait === 'next' && LONE_LEVEL.test(text))) {
    const level = Number(/(?<!\d|(?:^|\s)-)\d+/.exec(text)?.[0])
    if (level >= FIRST_LEVEL && level <= LAST_LEVEL) {
      keepLevel(level)
    } else {
      add(say({ key: 'bringLevelOdd' }))
    }
  } else {
    add(say({ key: 'bringOdd' }, ...(isQuestion(text) ? [{ key: 'bringOddAsk' } as const] : [])))
  }
}

/** What hands over a build outside this screen, or in its own field: a talk already begun goes on. */
export function bringWritten(text: string): void {
  goOnOrBegin()
  void answerBring(text)
}

function keepLevel(level: number): void {
  const { build } = useBuild.getState()
  if (build) {
    markByHand(ownerOf(build), { level })
  }
  goOn()
}

export function notStarted(): void {
  add({ who: 'me', say: { key: 'bringNotStarted' } })
  keepLevel(FIRST_LEVEL)
}

export function notChosen(): void {
  add({ who: 'me', say: { key: 'bringNotYet' } })
  add(say({ key: 'bringLater' }), { wait: 'later' })
}

export function takeExample(): void {
  updatePreferences({ character: 'example' })
  add(say({ key: 'bringExampleOn' }))
}

/** As many, and as heavy, as the main process takes. */
const MOST_FILES = 20
const MOST_FILE_BYTES = 4 * 1024 * 1024

const isPage = (name: string): boolean => /\.x?html?$/i.test(name)
const isPhase = (name: string): boolean => /\.(?:build|zip)$/i.test(name)
/** What a drop or a paste may bring. */
export const isBuildFile = (name: string): boolean =>
  /\.xml$/i.test(name) || isPhase(name) || isPage(name)

const whyNot = ({ name, size }: File): LeftOutWhy | null =>
  !isPhase(name)
    ? /\.xml$/i.test(name)
      ? 'program'
      : 'not-build'
    : size > MOST_FILE_BYTES
      ? 'too-large'
      : null

/** What the person dropped or chose: the phases of a guide in one file each or in a zip, with the page of
 *  the guide or without it; or, alone, a build of Path of Building or a page they saved. */
export async function bringFiles(files: readonly File[]): Promise<void> {
  const [first] = files
  if (first && files.length === 1 && !isPhase(first.name)) {
    await bringFile(first)
    return
  }
  goOnOrBegin()
  const names = files.map(({ name }) => name).join(', ')
  add({
    who: 'me',
    text: names.length > MOST_SHOWN ? `${names.slice(0, MOST_SHOWN)}\u2026` : names
  })
  const [page, ...pages] = files.filter(({ name }) => isPage(name))
  if (page && pages.length > 0) {
    add(say({ key: 'bringPagesFirst', params: { name: page.name.slice(0, MOST_SHOWN) } }))
  }
  if (page && files.length === pages.length + 1) {
    await answerInTurn(() => readFile(page))
    return
  }
  const phases = files.filter(({ name }) => !isPage(name))
  const fine: DroppedFile[] = []
  const left: LeftOut[] = []
  for (const [at, file] of phases.entries()) {
    const why = at < MOST_FILES ? whyNot(file) : 'many'
    const bytes = why ? null : await file.arrayBuffer().catch(() => null)
    if (bytes) {
      fine.push({ name: file.name, bytes: new Uint8Array(bytes), made: file.lastModified })
    } else {
      left.push({ name: file.name.slice(0, MOST_SHOWN), why: why ?? 'broken' })
    }
  }
  const pageText = page && page.size <= MAX_PAGE_BYTES ? await textOf(page) : null
  await inTurn(async () => {
    const kept = fine.length > 0 ? await window.api.poe2Build.keepFiles(fine) : { ids: [], out: [] }
    await trayTakes({ ids: kept.ids, out: [...left, ...kept.out] })
    const guide = pageText === null ? null : phasesInPage(pageText, useBring.getState().tray)
    if (guide?.is === 'list') {
      takeList(guide)
    } else if (page) {
      add(say({ key: NO_LIST[guide?.is ?? 'unread'] }), { listed: [] })
    }
  })
}

const textOf = (file: File): Promise<string> => file.text().catch(() => '')

/** The phases the guide has, by the page they saved: only their names, to say which did not come. */
function takeList({ guide, names }: Extract<PagePhases, { is: 'list' }>): void {
  useBring.setState({ ...setAside(), listed: names, page: guide, wait: 'guide' })
}

/** A file the person dropped or chose: a build, or a page of a guide they saved. */
async function bringFile(file: File): Promise<void> {
  goOnOrBegin()
  add({ who: 'me', text: file.name.slice(0, MOST_SHOWN) })
  await answerInTurn(() => readFile(file))
}

async function readFile(file: File): Promise<void> {
  if (!isPage(file.name)) {
    await take(() => importDroppedBuild(file))
    return
  }
  if (file.size > MAX_PAGE_BYTES) {
    add(say({ key: 'bringPageLarge' }))
    return
  }
  const page = await textOf(file)
  const found = buildsInPage(page)
  const guide =
    found.length === 0 || useBring.getState().tray.length > 0
      ? phasesInPage(page, useBring.getState().tray)
      : null
  const [first] = found
  if (guide?.is === 'list') {
    takeList(guide)
  } else if (guide && !first) {
    const isAlone = useBring.getState().tray.length === 0
    const isNone = isAlone && guide.is === 'none'
    add(say({ key: isNone ? 'bringPageNoPhases' : NO_LIST[guide.is] }), { listed: [] })
  } else if (!first) {
    if (useBring.getState().noButton) {
      // The button and the page were both tried: what is left is another link.
      add(say({ key: 'bringNoButtonEnd' }), { wait: 'link' })
    } else {
      add(say({ key: 'bringPageNone' }))
    }
  } else if (found.length === 1 && !linkIn(first.source)) {
    await take(() => importBuild(first.source))
  } else {
    // A link is only followed when the person presses it.
    add(say(pageSays(found)), {
      ...setAside(),
      wait: 'choose',
      choices: found.map(({ name, source }, at) => ({
        id: String(at),
        name: name || null,
        source
      }))
    })
  }
}

/** What to say of the builds a saved page mentions. */
export const pageSays = (found: readonly { readonly source: string }[]): Say => {
  const link = found.length === 1 && linkIn(found[0]!.source)
  return link
    ? { key: 'bringPageOne', params: { site: new URL(link).hostname } }
    : { key: 'bringPageMany', params: { n: found.length } }
}

export async function choose(choice: Choice, name: string): Promise<void> {
  if (!useBuild.getState().reading) {
    add({ who: 'me', text: name })
    await answerInTurn(() => take(() => importBuild(choice.source)))
  }
}

/** None of the new ones. Where the talk already brought one, or has nowhere to go back to, it goes on. */
export function keepOwn(): void {
  if (!hasBuildCome() && usePoe2Preferences.getState().setupDone) {
    closeBring()
    return
  }
  add({ who: 'me', say: { key: 'bringKeep' } })
  backToBuild()
}

/** Shows the versions again, to change. */
export const chooseAgain = (): void => {
  const { choices } = useBring.getState()
  add(say(pageSays(choices)), { wait: 'choose' })
}

/** What a guide's export button gave: one phase, which waits for the others. Nothing takes the place
 *  of a build without the person saying so. */
async function fromSite(news: Poe2BroughtNews): Promise<void> {
  if (!('error' in news)) {
    await trayTakes({ ids: [news.id], out: [] })
    return
  }
  await readingEnds()
  goOnOrBegin()
  add(say({ key: news.error === 'site-unreachable' ? 'bringCutShort' : BUILD_ERRORS[news.error] }))
}

/** One at a time, or the versions pressed in a row would answer each other's questions. */
let turn: Promise<void> = Promise.resolve()

function inTurn(work: () => Promise<void>): Promise<void> {
  turn = turn.then(work).catch((error: unknown) => {
    console.error('[poe2] the build that came was not shown', error)
  })
  return turn
}

export function watchBrought(): () => void {
  giveFilesTo((files) => void inTurn(() => trayTakes(files)))
  return window.api.poe2Build.onBrought((news) => void inTurn(() => fromSite(news)))
}

/** The one message to the AI. It goes only because the person pressed for it. */
export function askAboutBuild(text: string): void {
  endBring()
  useBring.setState({ asking: text, askedAlone: false })
}

/** Hands the question over once, to the conversation that will send it. */
export function takeAsking(): string | null {
  const { asking } = useBring.getState()
  if (asking !== null) {
    useBring.setState({ asking: null, askedAlone: false })
  }
  return asking
}
