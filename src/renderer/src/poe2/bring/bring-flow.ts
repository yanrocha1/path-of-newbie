import { BUILD_ERRORS } from '../build/build-error-text'
import { forgetImportError, useBuild } from '../build/current-build'
import { useLive } from '../playing/live-character'
import { ownerOf } from '../playing/live-owner'
import { useShellPlace } from '../shell/shell-place'
import { add, EMPTY, say, useBring, type Line, type Wait } from './bring-state'

export function begin(lines: readonly Line[]): void {
  useBring.setState({ ...EMPTY, open: true, lines })
  showBring()
}

/** Also back to one already going on. */
export const showBring = (): void => useShellPlace.setState({ bringing: true, chatting: false })

export function endBring(): void {
  useBring.setState(EMPTY)
  useShellPlace.setState({ bringing: false })
}

const NOTHING_TO_LOSE: ReadonlySet<Wait> = new Set<Wait>(['link', 'later', 'level', 'next'])
// Left for a tab: what waits for the person stays as it was, and the rest is over.
useShellPlace.subscribe((now, before) => {
  if (before.bringing && !now.bringing && NOTHING_TO_LOSE.has(useBring.getState().wait)) {
    useBring.setState(EMPTY)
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

/** The guide beside gave what it had, and leaves its room to the build. */
export function arrived(isKnown = false): void {
  add({ who: 'build' }, { guide: null, tray: [], draft: [], drop: [], into: null })
  askLevel(isKnown)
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
    add(say({ key: 'bringLevel' }), { wait: 'level' })
  }
}

export const goOn = (): void => add({ who: 'next' }, { wait: 'next' })

export async function take(bring: () => Promise<boolean>): Promise<void> {
  if (await bring()) {
    arrived()
  } else {
    tellError()
  }
}

/** A build that comes while another is being read would be refused without a word. */
export async function readingEnds(): Promise<void> {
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
