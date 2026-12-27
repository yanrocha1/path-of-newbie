import { useEffect, useState } from 'react'
import type {
  AddFolderResult,
  GameFilesMode,
  GameFilesState
} from '../../../../shared/poe2/game-files'
import type { TextKey } from '../i18n/use-text'

const REFUSALS: Record<Exclude<AddFolderResult, { ok: true }>['reason'], TextKey | null> = {
  cancelled: null,
  'too-wide': 'gameFilesTooWide',
  system: 'gameFilesSystem',
  private: 'gameFilesPrivate',
  network: 'gameFilesNetwork',
  'not-found': 'gameFilesMissing',
  'too-many': 'gameFilesTooMany'
}

export type GameFilesControl = {
  /** Null until main answers. */
  state: GameFilesState | null
  /** Why the last click changed nothing, in the player's words. */
  problem: TextKey | null
  /** Both say whether the AI may read after the click. */
  setMode: (mode: GameFilesMode) => Promise<boolean>
  addFolder: () => Promise<boolean>
  removeFolder: (folder: string) => Promise<boolean>
}

/** What the AI may read, kept by main; any screen may show and change it with this. */
export function useGameFiles(): GameFilesControl {
  const [state, setState] = useState<GameFilesState | null>(null)
  const [problem, setProblem] = useState<TextKey | null>(null)
  useEffect(() => {
    let told = false
    const stop = window.api.poe2GameFiles.onChanged((next) => {
      told = true
      setState(next)
    })
    void window.api.poe2GameFiles.getState().then((first) => {
      // A change that arrived meanwhile is newer.
      if (!told) {
        told = true
        setState(first)
      }
    })
    return () => {
      told = true
      stop()
    }
  }, [])

  const run = async (action: () => Promise<TextKey | null | void>, ok = true): Promise<boolean> => {
    try {
      const refused = await action()
      setProblem(refused ?? null)
      return refused === undefined && ok
    } catch {
      setProblem('gameFilesFailed')
      return false
    }
  }
  return {
    state,
    problem,
    setMode: (mode) => run(() => window.api.poe2GameFiles.setMode(mode), mode !== 'off'),
    addFolder: () =>
      run(async () => {
        const added = await window.api.poe2GameFiles.addFolder()
        return added.ok ? undefined : REFUSALS[added.reason]
      }),
    removeFolder: (folder) => run(() => window.api.poe2GameFiles.removeFolder(folder))
  }
}
