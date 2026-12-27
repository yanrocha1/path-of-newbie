import { buildOfKey, whyChatEnded } from '../../../../shared/poe2/companion-choices'
import type { CompanionChoices } from '../../../../shared/poe2/companion-choices'
import type { AiId } from '../ai/ai-registry'
import { isAiId } from '../ai/ai-registry'
import type { AtlasOwner } from '../atlas/atlas-owner'
import { isAtlasInDoubt, own, resolveOwned } from '../atlas/atlas-whose'
import type { Poe2KeptBuild } from '../../../../shared/poe2/build'
import { keptOwnerOf } from '../build/kept-builds'
import { savedTexts } from '../preferences/saved-texts'

// Which conversation is each build's. Whether two builds are the same is the Atlas's own rule.

export type BuildChats = {
  /** Whose they are, in words; empty for the conversation without a build. */
  readonly label: string
  /** The character's, the last time it was known. */
  readonly level?: number
  /** One with each AI: no program can go on with another's. */
  readonly main: Readonly<Partial<Record<AiId, string>>>
  /** The one the person last wrote in. */
  readonly latest?: string
}

export type ChatBuilds = {
  readonly builds: Readonly<Record<string, BuildChats>>
  /** The names each build is known by. */
  readonly of: Readonly<Record<string, string>>
  /** The build each conversation is about. */
  readonly whose: Readonly<Record<string, string>>
  /** The build of the last time: until this one is read, its conversation is the one to show. */
  readonly current: string
}

/** The conversation without a build. */
export const GENERAL = ''
export const NO_CHAT_BUILDS: ChatBuilds = { builds: {}, of: {}, whose: {}, current: GENERAL }

/** Whose conversation to show. `twins` has the ones to ask about, when only the person can say. */
export type ChatPlace = { readonly id: string; readonly twins: readonly string[] }

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? Object(value) : {}

export function savedChatBuilds(value: unknown): ChatBuilds {
  const saved = record(value)
  const builds = Object.entries(record(saved.builds)).map(([id, one]): [string, BuildChats] => {
    const { label, level, main, latest } = record(one)
    return [
      id,
      {
        label: typeof label === 'string' ? label : '',
        ...(typeof level === 'number' ? { level } : {}),
        main: Object.fromEntries(Object.entries(savedTexts(main)).filter(([ai]) => isAiId(ai))),
        ...(typeof latest === 'string' ? { latest } : {})
      }
    ]
  })
  return {
    builds: Object.fromEntries(builds),
    of: savedTexts(saved.of),
    whose: savedTexts(saved.whose),
    current: typeof saved.current === 'string' ? saved.current : GENERAL
  }
}

/** With what changed here before the file was read. */
export function withChatBuilds(file: ChatBuilds, changed: ChatBuilds): ChatBuilds {
  return {
    builds: { ...file.builds, ...changed.builds },
    of: { ...file.of, ...changed.of },
    whose: { ...file.whose, ...changed.whose },
    current: changed.current
  }
}

const isUsed = ({ main }: BuildChats): boolean => Object.keys(main).length > 0

/** `others`: the names of the other builds the person keeps, whose conversations are theirs. */
export function chatPlace(
  { builds, of }: ChatBuilds,
  owner: AtlasOwner | null,
  others: readonly string[] = []
): ChatPlace {
  const { id, twins } = resolveOwned({ atlases: builds, of }, owner, isUsed, others)
  return { id, twins }
}

/** With this build tied to these conversations: `id` is the build's own, or the one the person
 *  chose. Without one, a new place for a build nobody can tell from others. */
export function tiedTo(saved: ChatBuilds, owner: AtlasOwner | null, id: string): ChatBuilds {
  const name = isAtlasInDoubt(id) && owner ? freeId(saved, owner) : id
  const before = own(saved.builds, name) ?? { label: '', main: {} }
  const level = owner && Math.max(before.level ?? owner.level, owner.level)
  return {
    ...saved,
    builds: {
      ...saved.builds,
      [name]: {
        ...before,
        label: before.label || owner?.label || '',
        ...(level === null ? {} : { level })
      }
    },
    of: owner
      ? { ...saved.of, ...Object.fromEntries(owner.exact.map((one) => [one, name])) }
      : saved.of,
    current: name
  }
}

function freeId({ builds }: ChatBuilds, { key }: AtlasOwner): string {
  let id = key
  for (let count = 2; own(builds, id); count += 1) {
    id = `${key}#${count}`
  }
  return id
}

/** With this conversation as the build's own from now on. */
export function withMain(
  saved: ChatBuilds,
  owner: AtlasOwner | null,
  { id, ai, sessionId }: { id: string; ai: AiId; sessionId: string }
): ChatBuilds {
  const tied = tiedTo(saved, owner, id)
  const mine = tied.builds[tied.current]!
  return {
    ...tied,
    builds: {
      ...tied.builds,
      [tied.current]: { ...mine, main: { ...mine.main, [ai]: sessionId }, latest: sessionId }
    },
    whose: { ...tied.whose, [sessionId]: tied.current }
  }
}

/** The build, other than this one, whose conversation it is. `kept`: its id, while the person still
 *  has it. Of one they no longer have, only the last one is still its own. */
export function otherBuildOf(
  saved: ChatBuilds,
  { id, kept }: { id: string; kept: readonly Poe2KeptBuild[] },
  sessionId: string
): { label: string; kept: string | null } | null {
  const other = own(saved.whose, sessionId)
  const chats = other === undefined || other === id ? undefined : own(saved.builds, other)
  if (!chats?.label || other === undefined) {
    return null
  }
  const mine = keptOwnerOf(kept, other, (owner, others) => chatPlace(saved, owner, others).id)
  return mine || Object.values(chats.main).includes(sessionId)
    ? { label: chats.label, kept: mine?.id ?? null }
    : null
}

type Known = Pick<CompanionChoices, 'character' | 'build' | 'spoilers' | 'forgets'> & {
  readonly chatBuilds: ChatBuilds
  readonly chats: Readonly<Record<string, string>>
}

/** The conversation of this build with this AI. One from before the builds had theirs (0.3.0) is
 *  found by the choices it began with. */
export function mainChat<T extends { entityId: string }>(
  known: Known,
  id: string,
  ai: AiId,
  tabs: readonly T[]
): T | null {
  const { chatBuilds, chats } = known
  const pointed = own(chatBuilds.builds, id)?.main[ai]
  if (pointed !== undefined) {
    return tabs.find(({ entityId }) => entityId === pointed) ?? null
  }
  if (isAtlasInDoubt(id)) {
    return null
  }
  const build = known.character === 'build' ? known.build : null
  return (
    tabs.findLast(({ entityId }) => {
      const key = own(chats, entityId)
      return (
        key !== undefined &&
        own(chatBuilds.whose, entityId) === undefined &&
        buildOfKey(key) === build &&
        whyChatEnded(key, known) === null
      )
    }) ?? null
  )
}
