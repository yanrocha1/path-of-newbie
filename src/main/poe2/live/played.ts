import type { Poe2Build, Poe2KeptBuild } from '../../../shared/poe2/build'
import type { CopiedFor } from '../../../shared/poe2/copied-item'
import {
  classOfBuild,
  playedBuild,
  type LiveState,
  type PlayedBuild
} from '../../../shared/poe2/live'
import type { SavedBuild } from '../build/build-files'
import type { Poe2BuildStore } from '../build/build-store'
import { rivalOf, type Rival } from '../leveling/marks-by-person'

/** What the person plays, and the text of the build it is played with. */
export type Played = {
  readonly who: PlayedBuild
  /** Null while it is not known which build that is. */
  readonly kept: Poe2KeptBuild | null
  readonly saved: SavedBuild | null
  /** The other character of that build who got further. */
  readonly rival?: Rival | null
}

/** Reads the build of the character in play, whichever one is on the screens. `missed`: it did not open,
 *  as when another program holds the file for a moment. That is not remembered: who asks next, tries. */
export function playedReader(
  store: Pick<Poe2BuildStore, 'getSaved' | 'listKept' | 'openKept'>,
  state: () => LiveState,
  missed: () => void = () => {}
): () => Promise<Played> {
  /** One that is not on the screens changes only after being there. */
  let last: { readonly key: string; readonly saved: Promise<SavedBuild | null> } | null = null
  const read = ({ id, current, usedAt, broughtAt }: Poe2KeptBuild): Promise<SavedBuild | null> => {
    if (current) {
      return store.getSaved()
    }
    const key = [id, usedAt, broughtAt].join('|')
    if (last?.key !== key) {
      const mine = { key, saved: store.openKept(id) }
      last = mine
      const settled = (saved: SavedBuild | null): void => {
        if (!saved) {
          last = last === mine ? null : last
          missed()
        }
      }
      mine.saved.then(settled, () => settled(null))
      return mine.saved
    }
    return last.saved
  }
  return async () => {
    const all = await store.listKept()
    const now = state()
    const who = playedBuild(now, all)
    const rival =
      who.is === 'build' ? rivalOf(who.character.id, who.build.id, all, now.characters) : null
    const kept =
      'build' in who
        ? who.build
        : who.is === 'open'
          ? (all.find(({ current }) => current) ?? null)
          : null
    return { who, kept, saved: kept && (await read(kept)), rival }
  }
}

const AGAIN_MS = 3_000
const MOST_AGAIN = 5

/** A build that did not open is tried again by itself, and not for ever if it is damaged. */
export function missedBuild(tryAgain: () => void) {
  /** In a row, since the build of the character last opened. */
  let misses = 0
  let again: NodeJS.Timeout | undefined
  return {
    missed(): void {
      misses += 1
      clearTimeout(again)
      if (misses <= MOST_AGAIN) {
        again = setTimeout(tryAgain, AGAIN_MS)
        again.unref()
      }
    },
    /** Whether it opened now, after not having done so. */
    isBack({ saved }: Pick<Played, 'saved'>, isSame: boolean): boolean {
      const isBack = misses > 0 && saved !== null
      misses = isBack ? 0 : isSame ? misses : Math.min(misses, 1)
      return isBack
    }
  }
}

/** Two of the same answer are the same character with the same build. */
export const playedKey = ({ who }: Pick<Played, 'who'>): string =>
  JSON.stringify([
    who.is,
    'character' in who ? who.character.id : null,
    'build' in who ? [who.build.id, who.build.broughtAt] : null
  ])

/** Whom an answer about an item is for. */
export function answerFor({ who, kept }: Played, build: Poe2Build | null): CopiedFor | null {
  if ('character' in who) {
    const { className, level } = who.character
    return { is: 'character', className, level }
  }
  if (who.is === 'said') {
    return { is: 'character', className: classOfBuild(who.build), level: null }
  }
  return who.is === 'open' && kept && build
    ? {
        is: 'build',
        name: kept.label || kept.name,
        className: kept.className,
        ascendancy: kept.ascendancy
      }
    : null
}
