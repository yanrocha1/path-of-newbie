import { create } from 'zustand'
import { ORIGINAL_PATH, type BuildPath } from '../../../../shared/poe2/paths'
import { holdAtlas } from '../atlas/atlas-store'
import { switchToPath } from '../build/current-build'
import { useKeptBuilds } from '../build/kept-builds'
import { holdChat } from '../chat/chat-place'

type Paths = {
  /** Of which kept build they are; null until they are read. */
  readonly build: string | null
  readonly paths: readonly BuildPath[]
}

const NONE: Paths = { build: null, paths: [] }

/** The paths of the build on the screens. */
export const usePaths = create<Paths>(() => NONE)

const currentBuild = (): string | null =>
  useKeptBuilds.getState().kept.find(({ current }) => current)?.id ?? null

let asked = 0

export async function loadPaths(): Promise<void> {
  asked += 1
  const mine = asked
  const build = currentBuild()
  if (build === null) {
    usePaths.setState(NONE)
    return
  }
  try {
    const paths = await window.api.poe2Path.list(build)
    if (mine === asked) {
      usePaths.setState({ build, paths })
    }
  } catch (error) {
    console.error('[poe2] the paths of the build were not listed', error)
  }
}

/** Follows the build on the screens, and what main says changed. */
export function watchPaths(): () => void {
  const stops = [
    window.api.poe2Path.onChanged(() => void loadPaths()),
    useKeptBuilds.subscribe(() => {
      if (currentBuild() !== usePaths.getState().build) {
        void loadPaths()
      }
    })
  ]
  void loadPaths()
  return () => stops.forEach((stop) => stop())
}

/** Why the path is not on the screens, in words that say what to do. */
export type NotFollowed = 'pathNotUsed' | 'pathTooMany'

/** Puts a path on every screen. The points, the pieces, the level and the conversation are of the
 *  build, whichever path it goes by. */
export async function followPath(build: string, path: string): Promise<NotFollowed | null> {
  const isSameBuild = build === currentBuild()
  // Another ascendancy is another name for both of them.
  const [keepAtlas, keepChat] = [holdAtlas(), holdChat()]
  const answer = await switchToPath(build, path)
  if (answer === 'done' && isSameBuild) {
    keepAtlas()
    keepChat()
  }
  await loadPaths()
  return answer === 'done' ? null : answer === 'full' ? 'pathTooMany' : 'pathNotUsed'
}

export const backToOriginal = (build: string): Promise<NotFollowed | null> =>
  followPath(build, ORIGINAL_PATH)

/** The one in use, when there is more than the original to choose from. */
export function usePathInUse(): { build: string; path: BuildPath } | null {
  const { build, paths } = usePaths()
  const path = paths.find(({ current }) => current)
  return build !== null && path && paths.length > 1 ? { build, path } : null
}
