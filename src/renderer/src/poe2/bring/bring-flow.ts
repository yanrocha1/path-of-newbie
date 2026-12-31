import type { Poe2Build, Poe2KeptBuild } from '../../../../shared/poe2/build'
import { buildOwner, isNamedAlike } from '../../../../shared/poe2/build/build-owner'
import { BUILD_ERRORS } from '../build/build-error-text'
import { forgetImportError, switchToBuild, useBuild } from '../build/current-build'
import { useKeptBuilds } from '../build/kept-builds'
import { markByHand, useLive } from '../playing/live-character'
import { ownerOf } from '../playing/live-owner'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useShellPlace } from '../shell/shell-place'
import { add, EMPTY, say, useBring, type Line, type Talk, type Wait } from './bring-state'

export function begin(lines: readonly Line[], behind: Talk | null = null): void {
  useBring.setState({ ...EMPTY, open: true, lines, behind })
  showBring()
}

const SETTLED: ReadonlySet<Wait> = new Set<Wait>(['link', 'later', 'next', 'kept'])
/** Something of the person's would be lost with it. */
export const holdsMore = ({ open, wait, tray, changed, unseen }: Talk): boolean =>
  open && (unseen || !SETTLED.has(wait) || tray.length > 0 || changed !== null)

/** It still waits for the person. The level, and the place, are asked of one build, and the game may
 *  have told the level. */
export function isWaiting(talk: Talk): boolean {
  if (talk.wait !== 'level' && talk.wait !== 'place') {
    return holdsMore(talk)
  }
  const { build } = useBuild.getState()
  return (
    talk.open &&
    build !== null &&
    ownerOf(build) === talk.levelOf &&
    (talk.wait === 'place' || !useLive.getState().game?.level)
  )
}

/** The one that waits for the person: when the last is over, the one that was behind it. */
export const waitingTalk = (talk: Talk): Talk | null =>
  isWaiting(talk) ? talk : talk.behind && waitingTalk(talk.behind)

const isOnScreen = (): boolean => useShellPlace.getState().bringing && useBring.getState().open

/** On the screen, or left for later with something in it. */
export const isGoingOn = (): boolean => isOnScreen() || waitingTalk(useBring.getState()) !== null

/** Shows what was going on, as it was; false when there is nothing. */
export function goBackToIt(): boolean {
  const talk = isOnScreen() ? useBring.getState() : waitingTalk(useBring.getState())
  if (talk) {
    useBring.setState(talk)
    showBring()
  }
  return talk !== null
}

/** The one way in for whatever brings a build: what was going on is never begun again. */
export function goOnOrBegin(): void {
  if (!goBackToIt()) {
    begin([])
  }
}

/** For what is done to a kept build from its own screen: what waited comes back after it. */
export function beginBeside(): void {
  const { written: _w, asking: _a, askedAlone: _l, ...talk } = useBring.getState()
  if (!isOnScreen()) {
    begin([], waitingTalk(talk))
  }
}

/** Also back to one already going on. */
export const showBring = (): void => useShellPlace.setState({ bringing: true, chatting: false })

export function endBring(): void {
  useBring.setState(({ behind }) => ({ ...(behind ?? EMPTY), written: null }))
  useShellPlace.setState({ bringing: false })
}

/** Off the screen, what waits for the person stays as it was, and the rest is over. */
function letGo(): void {
  if (!isWaiting(useBring.getState())) {
    useBring.setState(({ behind, wait, written }) => ({
      ...(behind ?? EMPTY),
      written: wait === 'next' ? null : written
    }))
  }
}

/** The answers to what the person handed over, one after the other. */
let answers: Promise<void> = Promise.resolve()
let coming = 0

/** A build handed over while another is being read waits for its turn. */
export function answerInTurn(answer: () => Promise<void>): Promise<void> {
  coming += 1
  answers = answers
    .then(isFree)
    .then(answer)
    .catch((error: unknown) => {
      console.error('[poe2] what was handed over had no answer', error)
    })
    .then(() => {
      coming -= 1
      if (coming === 0 && !useShellPlace.getState().bringing) {
        letGo()
      }
    })
  return answers
}

useShellPlace.subscribe((now, before) => {
  if (now.bringing === before.bringing) {
    return
  }
  if (now.bringing) {
    useBring.setState({ unseen: false })
  } else if (coming > 0 && useBring.getState().open) {
    useBring.setState({ unseen: true })
  } else {
    letGo()
  }
})

/** Says why the last build did not come, once. */
export function tellError(): boolean {
  const { error } = useBuild.getState()
  if (error) {
    forgetImportError()
    add(say({ key: BUILD_ERRORS[error] }))
  }
  return error !== null
}

const NO_PHASES = {
  tray: [],
  out: [],
  said: {},
  picked: [],
  listed: [],
  groups: [],
  draft: [],
  drop: [],
  changed: null,
  into: null,
  placed: null
}

/** What the person did to the phases, while the talk goes back to bringing others. */
export function setAside(): Partial<Talk> {
  const { wait, draft, drop, into, changed } = useBring.getState()
  return {
    draft: [],
    drop: [],
    groups: [],
    changed: draft.length > 0 ? { of: into, draft, drop } : changed,
    // Only asked about, and not answered.
    into: wait === 'target' ? null : into
  }
}

/** The person's own build on the screens now: what a new one would take the place of. */
export const buildInUse = (): Poe2KeptBuild | null =>
  (usePoe2Preferences.getState().character === 'build' &&
    useKeptBuilds.getState().kept.find(({ current }) => current)) ||
  null

type InUse = { readonly kept: Poe2KeptBuild; readonly build: Poe2Build | null }

/** Asked before the new one comes. */
export function inUseNow(): InUse | null {
  const kept = buildInUse()
  return kept && { kept, build: useBuild.getState().build }
}

/** What they said of their level in this talk is of them, and the new one of the same name asks nothing. */
function goOnAsAlike(old: Poe2Build, now: Poe2Build): void {
  const level = useLive.getState().byHand[ownerOf(old)]?.level
  const isSaid = useBring.getState().lines.some(({ who }) => who === 'next')
  if (isSaid && level && !useLive.getState().byHand[ownerOf(now)]) {
    markByHand(ownerOf(now), { level })
  }
}

/** The guide beside gave what it had, and leaves its room to the build. `was`: the one that was in use,
 *  which the new one did not grow out of. */
export async function arrived(isKnown = false, was: InUse | null = null): Promise<void> {
  const before = was?.kept ?? null
  const { build: now } = useBuild.getState()
  const { placed } = useBring.getState()
  const isOther = before !== null && before.id !== buildInUse()?.id
  const isAlike =
    isOther && now && was?.build ? isNamedAlike(buildOwner(was.build), buildOwner(now)) : false
  // After others of this same talk the way back is still to the one from before it.
  const isAnother = isOther && (isAlike || !hasBuildCome())
  if (isAlike) {
    goOnAsAlike(was!.build!, now!)
  }
  add({ who: 'build' }, { ...NO_PHASES, guide: null, ...(isAnother && { before: before.id }) })
  if (!isAnother || !usePoe2Preferences.getState().setupDone) {
    askLevel(isKnown)
  } else if (placed === 'keep') {
    await backToBefore()
  } else if (placed === 'use' || isAlike) {
    askLevel()
  } else {
    add(say({ key: 'placeAsk', params: { build: nameOf(before) } }), {
      wait: 'place',
      levelOf: now && ownerOf(now)
    })
  }
}

export const nameOf = ({ label, name }: Poe2KeptBuild): string => label || name

/** The build that was in use goes back on the screens; the new one is only kept, and nothing of either
 *  is lost. */
export async function backToBefore(): Promise<void> {
  const { before } = useBring.getState()
  const now = buildInUse()
  if (before === null || !(await switchToBuild(before))) {
    forgetImportError()
    add(say({ key: 'switchFailed' }))
    return
  }
  add(say({ key: 'placeKept', params: { build: now ? nameOf(now) : '' } }), {
    wait: 'kept',
    before: now?.id ?? null,
    levelOf: null
  })
}

/** The new one after all, from where it was kept. */
export async function takeNewOne(): Promise<void> {
  const { before } = useBring.getState()
  const now = buildInUse()
  if (before !== null && (await switchToBuild(before))) {
    useBring.setState({ before: now?.id ?? null })
    askLevel(true)
  } else {
    forgetImportError()
    add(say({ key: 'switchFailed' }))
  }
}

/** The game may have told it, or the person: in this same talk, about another version, or before the
 *  app closed. */
export function askLevel(isReopened = false): void {
  const { build } = useBuild.getState()
  const { game, byHand } = useLive.getState()
  const said = isReopened || useBring.getState().lines.some(({ who }) => who === 'next')
  const level = game?.level ?? (said && build ? byHand[ownerOf(build)]?.level : null)
  if (level) {
    goOn()
  } else {
    add(say({ key: 'bringLevel' }), { wait: 'level', levelOf: build && ownerOf(build) })
  }
}

/** The phases that came are let go, for the build that is in the app. */
export function backToBuild(): void {
  useBring.setState(NO_PHASES)
  askLevel()
}

export const hasBuildCome = (): boolean =>
  useBring.getState().lines.some(({ who }) => who === 'build')

const withoutLevel = (talk: Talk | null, of: string | null): Talk | null =>
  talk && (talk.wait === 'level' && talk.levelOf === of ? talk.behind : talk)

export function goOn(): void {
  const { build } = useBuild.getState()
  const behind = withoutLevel(useBring.getState().behind, build && ownerOf(build))
  add({ who: 'next' }, { wait: 'next', levelOf: null, behind, unseen: false })
}

export async function take(bring: () => Promise<boolean>): Promise<void> {
  const before = inUseNow()
  if (await bring()) {
    await arrived(false, before)
  } else {
    tellError()
  }
}

async function isFree(): Promise<void> {
  if (!useBuild.getState().reading) {
    return
  }
  await new Promise<void>((done) => {
    const stop = useBuild.subscribe(({ reading }) => {
      if (!reading) {
        stop()
        done()
      }
    })
  })
}

export const isReading = (): boolean => coming > 0 || useBuild.getState().reading

/** A build that comes while another is being read would be refused without a word. */
export async function readingEnds(): Promise<void> {
  await isFree()
  await answers
}
