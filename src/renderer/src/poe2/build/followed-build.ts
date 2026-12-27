import { create } from 'zustand'
import type { FollowState, FollowTrouble } from '../../../../shared/poe2/followed-build'
import { holdAtlas } from '../atlas/atlas-store'
import { holdChat } from '../chat/chat-place'
import { usePlans } from '../plan/plan-store'
import { tellSwapsOfNewBuild } from '../swap/swap-store'
import { goingOnWith } from './current-build'

/** The new build came in. `plan`: a plan of small steps was of the one before. `isBack`: with it came
 *  a swap that was undone here. */
export type BuildUpdated = {
  readonly at: number
  readonly plan: boolean
  readonly isBack: boolean
}

type Followed = {
  /** As main says it. Null until it did. */
  state: FollowState | null
  updated: BuildUpdated | null
  /** What the person already read and closed. */
  closed: FollowTrouble | null
  busy: boolean
  /** The new build was not kept by this PC. */
  failed: boolean
}

export const useFollowed = create<Followed>(() => ({
  state: null,
  updated: null,
  closed: readClosed(),
  busy: false,
  failed: false
}))

const CLOSED_KEY = 'poe2.follow.closed'

/** A file deleted on purpose is said once, and not every time the app opens. */
function readClosed(): FollowTrouble | null {
  try {
    const closed = localStorage.getItem(CLOSED_KEY)
    return closed === 'gone' || closed === 'unreadable' || closed === 'damaged' ? closed : null
  } catch {
    return null
  }
}

function keepClosed(closed: FollowTrouble | null): void {
  useFollowed.setState({ closed })
  try {
    if (closed) {
      localStorage.setItem(CLOSED_KEY, closed)
    } else {
      localStorage.removeItem(CLOSED_KEY)
    }
  } catch {
    // It is said again the next time.
  }
}

export function toldFollowed(state: FollowState): void {
  const { state: before, closed } = useFollowed.getState()
  // The notice was about the build of the other file.
  const isOther = before !== null && before.file !== state.file
  useFollowed.setState(isOther ? { state, updated: null } : { state })
  // Solved, and only then: at the start the file was not looked at yet.
  const isSolved = before && (before.trouble || before.readAt !== state.readAt)
  if (closed && (isOther || (!state.trouble && (state.news || isSolved)))) {
    keepClosed(null)
  }
  if (state.news && state.news.id !== before?.news?.id) {
    useFollowed.setState({ failed: false })
  }
}

export function closeFollowNotice(): void {
  const { state } = useFollowed.getState()
  useFollowed.setState({ updated: null })
  if (state?.trouble) {
    keepClosed(state.trouble)
  }
}

const isPlanInUse = (): boolean =>
  Object.values(usePlans.getState()).some(
    ({ state }) =>
      state?.status === 'working' ||
      (state?.status === 'ready' && state.place === 'here' && state.taken < state.steps.length)
  )

/** Puts the file's build on the screen. The Atlas stays the one of this character. */
export async function takeFollowed(id: string): Promise<void> {
  if (useFollowed.getState().busy) {
    return
  }
  const { news } = useFollowed.getState().state ?? {}
  const gone = news?.id === id ? news.missing.map((swap) => swap.id) : []
  const isBack = news?.id === id && news.isBack
  useFollowed.setState({ busy: true })
  const plan = isPlanInUse()
  try {
    let refused = false
    const keepAtlas = holdAtlas()
    const keepChat = holdChat()
    const taken = await goingOnWith(async () => {
      const answer = await window.api.poe2Follow.take(id)
      refused = answer === 'not-saved'
      return answer === 'done'
    })
    if (taken) {
      keepAtlas()
      keepChat()
      tellSwapsOfNewBuild(gone)
      useFollowed.setState({ updated: { at: Date.now(), plan, isBack } })
    }
    useFollowed.setState({ failed: refused })
  } catch (error) {
    console.error('[poe2] the build of the file was not taken', error)
    useFollowed.setState({ failed: true })
  } finally {
    useFollowed.setState({ busy: false })
  }
}

/** The build on the screen stays until the file is saved again. */
export async function keepMine(id: string): Promise<void> {
  try {
    await window.api.poe2Follow.keep(id)
    useFollowed.setState({ failed: false })
  } catch (error) {
    console.error('[poe2] the choice of the build was not kept', error)
    useFollowed.setState({ failed: true })
  }
}

async function ask(what: () => Promise<FollowState>): Promise<FollowState | null> {
  try {
    const state = await what()
    toldFollowed(state)
    return state
  } catch (error) {
    console.error('[poe2] the followed file did not answer', error)
    return null
  }
}

export const turnFollowing = async (on: boolean): Promise<boolean> =>
  (await ask(() => window.api.poe2Follow.setOn(on))) !== null

/** Asked for by the person, so a trouble they closed is said again. */
export function readFollowedNow(): Promise<FollowState | null> {
  keepClosed(null)
  return ask(() => window.api.poe2Follow.readNow())
}

/** The person wants the file's build after all: they were told what leaves when they kept this one. */
export async function takeTheFile(): Promise<boolean> {
  const state = await readFollowedNow()
  if (state?.news) {
    await takeFollowed(state.news.id)
  }
  return state !== null
}

export const loadFollowed = (): Promise<FollowState | null> =>
  ask(() => window.api.poe2Follow.get())
