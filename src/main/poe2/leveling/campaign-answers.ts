import {
  hasEnded,
  mayBeOver,
  type LevelingPerson,
  type SaidCampaign
} from '../../../shared/poe2/leveling'
import type { Poe2KeptBuild } from '../../../shared/poe2/build'
import { ownerOfBuild, pileOf } from '../live/piece-piles'
import type { Played } from '../live/played'
import type { Rival } from './marks-by-person'

type Answer = Exclude<SaidCampaign, null>
type Answers = Readonly<Record<string, Answer>>

export type CampaignFile = {
  readonly version: 1
  /** From before each character had its own: of whoever there was `at` that moment. */
  readonly answer?: Answer
  readonly at?: string
  /** By character, or by build where the game told of none. */
  readonly of?: Answers
  /** The last one said with each build on the screens, for while its character is not in play. */
  readonly last?: Answers
}

/** Whose answer the screens show. Null is what nobody told. */
export type CampaignOwner = {
  readonly character: string | null
  readonly build: string | null
  readonly broughtAt: string | null
  /** The other character of that build who got further. */
  readonly rival?: Rival | null
  /** The character in play while the app asks which build is theirs: the tabs are already of them. */
  readonly asked?: { readonly character: string; readonly isOver: boolean } | null
}
export const NO_OWNER: CampaignOwner = { character: null, build: null, broughtAt: null }

const isAnswer = (value: unknown): value is Answer => value === 'done' || value === 'not-yet'

const answersIn = (raw: unknown): Answers | undefined =>
  typeof raw === 'object' && raw !== null
    ? Object.fromEntries(
        Object.entries(raw).filter((one): one is [string, Answer] => isAnswer(one[1]))
      )
    : undefined

export function campaignIn(raw: unknown): CampaignFile | null {
  const { version, answer, at, of, last } = (raw ?? {}) as Record<string, unknown>
  const [mine, before] = [answersIn(of), answersIn(last)]
  return version === 1 && (isAnswer(answer) || mine)
    ? {
        version,
        ...(isAnswer(answer) && { answer }),
        ...(typeof at === 'string' && { at }),
        ...(mine && { of: mine }),
        ...(before && { last: before })
      }
    : null
}

/** Whoever plays the build on the screens; only the build, when another one is being played. The keys
 *  tell nothing of the game's log, which the person can have forgotten. */
export function ownerOf(
  { who, kept, rival = null }: Pick<Played, 'who' | 'kept' | 'rival'>,
  all: readonly Poe2KeptBuild[],
  inPlay: Pick<LevelingPerson, 'level' | 'act'>
): CampaignOwner {
  const shown = all.find(({ current }) => current)
  const isPlayed = kept?.current === true && who.is === 'build'
  return {
    character: isPlayed ? pileOf(who.character.id) : null,
    build: shown ? pileOf(ownerOfBuild(shown.id)) : null,
    broughtAt: shown?.broughtAt ?? null,
    ...(isPlayed && rival && { rival }),
    asked:
      who.is === 'which-build'
        ? { character: pileOf(who.character.id), isOver: hasEnded(inPlay) }
        : null
  }
}

/** Apart while it is asked, or the answer to it would look like the end of the campaign just now. */
export const nameOf = ({ character, build, asked }: CampaignOwner): string =>
  `${asked ? `?${asked.character}` : (character ?? '')}|${build ?? ''}`

export function answerFor(
  file: CampaignFile | null,
  { character, build, broughtAt, asked }: CampaignOwner,
  person: LevelingPerson
): SaidCampaign {
  const askedSaid = asked ? (file?.of?.[asked.character] ?? (asked.isOver ? 'done' : null)) : null
  if (askedSaid || !file) {
    return askedSaid
  }
  const { answer = null, at, of = {}, last = {} } = file
  const own = character === null ? undefined : of[character]
  if (own) {
    return own
  }
  // A build brought after it was said may be of a character that did not begin yet.
  const isAfter = person.level === null && at !== undefined && (broughtAt ?? '') > at
  const before = isAfter ? null : answer
  const [byBuild, lastSaid] = build === null ? [] : [of[build], last[build]]
  const said = character === null ? (lastSaid ?? before) : (before ?? byBuild ?? null)
  return said === 'done' && !mayBeOver(person) ? null : said
}

export function withAnswer(
  file: CampaignFile | null,
  { character, build, asked }: CampaignOwner,
  answer: Answer
): CampaignFile {
  const whose = character ?? asked?.character ?? build
  return whose === null
    ? { ...file, version: 1, answer }
    : {
        ...file,
        version: 1,
        of: { ...file?.of, [whose]: answer },
        ...(build !== null && { last: { ...file?.last, [build]: answer } })
      }
}
