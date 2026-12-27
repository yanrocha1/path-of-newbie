import type { FollowState, FollowTrouble } from '../../../shared/poe2/followed-build'
import type { KeptSwap } from '../swap/swap-history'
import type { Poe2BuildStore } from './build-store'
import type { FollowPace } from './file-look'
import type { KeptFollow } from './follow-file'
import { nameOf, type PendingBuild } from './follow-news'

export type FollowerParts = {
  readonly store: Pick<
    Poe2BuildStore,
    'folder' | 'getCurrent' | 'getCurrentXml' | 'getUserDataDir' | 'saveOver' | 'subscribe'
  >
  /** The accepted swaps that made the build with this text, newest first. */
  readonly behind: (xml: string) => Promise<readonly KeptSwap[]>
  readonly changed: (state: FollowState) => void
  readonly pace?: Partial<FollowPace>
}

/** What the window is told of the file being followed. */
export const followState = (
  { on, followed, left }: KeptFollow,
  trouble: FollowTrouble | null,
  pending: PendingBuild | null
): FollowState => ({
  on,
  notFollowed: left?.why ?? null,
  differs: Boolean(followed?.refused) && !pending && !trouble,
  file: followed && nameOf(followed.place),
  readAt: followed?.readAt ?? null,
  trouble: followed && trouble,
  news: pending?.news ?? null
})
