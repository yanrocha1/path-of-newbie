import type { Poe2KeptBuild } from '../../../shared/poe2/build'
import { characterOfBuild, type LiveOption, type LiveState } from '../../../shared/poe2/live'
import type { PersonAnswer } from './person-answer'
import type { Rebuilt } from './rebuilt'
import type { Picked } from './state-of-desk'

/** The kept build the person put on the screens by hand, or said they are on: it counts as the one of
 *  the character in play until the game shows anything newer. */
export type SaidBuild = {
  readonly build: string
  /** Whom of the known ones it is played with; null when the game never told of them. */
  readonly character: string | null
  /** What the game had shown by then. */
  readonly seen: string
}

/** Who only levels up beside the person changes nothing here, nor does opening the game. */
const seenNow = ({ characters, current, doubt }: Rebuilt): string =>
  JSON.stringify([
    current,
    characters.find(({ key }) => key === current)?.at ?? null,
    doubt?.id ?? null
  ])

export const isSaidBuild = (raw: unknown): raw is SaidBuild => {
  const { build, character, seen } = (raw ?? {}) as Partial<Record<keyof SaidBuild, unknown>>
  return (
    typeof build === 'string' &&
    typeof seen === 'string' &&
    (character === null || typeof character === 'string')
  )
}

/** How a build says who plays it: the person answered that it is this one, put it on the screens, or
 *  only brought it. */
export type SaidBy = 'answer' | 'used' | 'brought'

const isAsked = ({ doubt }: Rebuilt): boolean => doubt?.about === 'characters'

export const stillHolds = (said: SaidBuild, now: Rebuilt): boolean =>
  said.character === null
    ? said.seen === seenNow(now)
    : said.character === now.current && !isAsked(now)

/** What to keep, and the character to go on with when it is not the one shown. */
export function sayBuild(
  build: string,
  kept: readonly Poe2KeptBuild[],
  options: readonly LiveOption[],
  now: Rebuilt,
  by: SaidBy
): {
  readonly said: SaidBuild | undefined
  readonly pick: PersonAnswer | null
  /** Null when this says nothing new of who is in play. */
  readonly picked: Picked | null
} {
  const whose = characterOfBuild(build, kept, options)
  const key = whose?.character ?? null
  const isShown = key === now.current && now.isToldNow && !isAsked(now)
  const isPicked = !isShown && key !== null && now.now && now.characters.length > 0
  return {
    // Nothing to say against a game that told of nobody, nor of who has only this build.
    said:
      options.length === 0 || whose?.isKnown
        ? undefined
        : { build, character: key, seen: seenNow(now) },
    pick: isPicked ? { about: 'characters', id: now.now, key } : null,
    // Of who is already shown, only an answer is news: it levelled where the app did not see it.
    picked:
      isPicked || (isShown && key !== null && by === 'answer')
        ? { opened: now.opened, key, isSupposed: by === 'brought' }
        : null
  }
}

export const saidPart = (said: SaidBuild | undefined): Partial<LiveState> =>
  !said
    ? {}
    : said.character !== null
      ? { saidBuild: said.build }
      : {
          saidBuild: said.build,
          character: null,
          className: null,
          missing: null,
          question: null,
          // The acts are of the character the game showed, not of who begins this build.
          campaign: undefined
        }
