import type { Poe2Build } from '../../../shared/poe2/build'
import type { GemLevels, LevelDone, LevelNews } from '../../../shared/poe2/live/level-news'
import { levelSettled, levelsLookedAt, newsOf, withDone } from './level-seen'
import type { LiveMemory } from './live-memory'
import type { PassivePoints } from './passive-points'
import { withSets } from './set-costs'
import type { Rebuilt, RebuiltCharacter } from './rebuilt'

/** A character of the game and its build; null when it has none. */
export type PlayedWith = { readonly of: string; readonly build: Poe2Build | null }

export type LevelFollower = {
  /** Undefined while it is not known which build is played. `of`: the only character it is of. */
  readonly buildChanged: (build: Poe2Build | null | undefined, of?: string) => void
  /** Once. They take a moment, and what the game says does not wait for them. */
  readonly readGems: (load: () => Promise<GemLevels>, thenTell: () => Promise<void>) => void
  /** Nothing while it is being asked which character this is. */
  readonly news: (memory: LiveMemory, rebuilt: Rebuilt) => LevelNews | null
  /** The memory after what the game told: the very same when no level changed anything. */
  readonly follow: (memory: LiveMemory, rebuilt: Rebuilt, points: PassivePoints) => LiveMemory
  /** Null when the mark is of a level or a character that is no longer on the screen. */
  readonly done: (memory: LiveMemory, rebuilt: Rebuilt, did: LevelDone) => LiveMemory | null
}

const shownIn = ({ characters, current }: Rebuilt): RebuiltCharacter | undefined =>
  characters.find(({ key }) => key === current)

/** What each new level changes in the build, from the levels the person already did. */
export function levelFollower(): LevelFollower {
  /** Undefined until it is known whether there is one. */
  let known: Poe2Build | null | undefined
  let owner: string | undefined
  /** What another character's build asks is no news of this one. */
  const buildOf = (one: RebuiltCharacter | undefined): Poe2Build | null | undefined =>
    owner === undefined || owner === one?.key ? known : undefined
  let gems: GemLevels | null = null
  let areGemsAsked = false
  let made: { of: string; build: Poe2Build; news: LevelNews | null } | null = null

  function news({ levels }: LiveMemory, rebuilt: Rebuilt): LevelNews | null {
    const one = shownIn(rebuilt)
    const seen = one && levels?.[one.key]
    const build = buildOf(one)
    if (!one || !seen || !build || !gems || rebuilt.doubt) {
      return null
    }
    // Asked for with each thing the game writes.
    const of = JSON.stringify([one.key, one.className, seen])
    if (made?.of !== of || made.build !== build) {
      made = { of, build, news: newsOf(seen, one, build, gems) }
    }
    return made.news
  }

  return {
    news,
    buildChanged: (next, of) => {
      known = next
      owner = of
    },
    readGems: (load, thenTell) => {
      if (areGemsAsked) {
        return
      }
      areGemsAsked = true
      load()
        .then((read) => {
          gems = read
          return thenTell()
        })
        // Without them the build still says its points and numbers.
        .catch((error: NodeJS.ErrnoException) =>
          console.error('[poe2] the levels of the gems were not read', error.code)
        )
    },
    follow: (memory, rebuilt, points) => {
      if (rebuilt.doubt || memory.place === null) {
        return memory
      }
      const one = shownIn(rebuilt)
      const build = buildOf(one)
      const costed = withSets(points, build ?? null, one?.level ?? null, one?.enteredAt)
      const levels = levelsLookedAt(memory.levels, rebuilt.characters, costed, memory.counts)
      const seen = one && levels[one.key]
      const isNewLevel = one && seen?.level !== memory.levels?.[one.key]?.level
      // Between two builds there may be none for a moment: what waits is not lost by that.
      const isReady = build ? gems !== null : build === null && isNewLevel
      const looked = { ...memory, levels }
      const next =
        one && seen && isReady
          ? {
              ...looked,
              levels: { ...levels, [one.key]: levelSettled(seen, news(looked, rebuilt)) }
            }
          : looked
      return JSON.stringify(next.levels) === JSON.stringify(memory.levels) ? memory : next
    },
    done: (memory, rebuilt, did) => {
      const now = news(memory, rebuilt)
      const seen = now && memory.levels?.[now.of]
      return seen && now.of === did.of && now.level === did.level
        ? { ...memory, levels: { ...memory.levels, [now.of]: withDone(seen, now, did) } }
        : null
    }
  }
}
