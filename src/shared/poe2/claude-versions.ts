import { baseModelId } from '../agent-session/options/model-catalog/model-id-label'
import { CLAUDE_FULL_NAME } from './claude-family-row'

/** What Claude was asked to run: a name that follows the newest version, or none at all. */
const FOLLOWS_NEWEST = /^(?:default|(fable|opus|sonnet|haiku)(?:\[1m\])?)$/
export const NO_CLAUDE_PICK = 'default'

/** Fast mode may put these on another version than they run without it (code.claude.com, fast-mode). */
const MOVED_BY_FAST = /^(?:default|opus(?:\[1m\])?)$/

type Told = Readonly<Record<string, string>>
/** What one conversation ran at its last answer. */
export type ClaudeRun = { picked: string; isFast: boolean; model: string }
/** The version behind each name, as Claude's own program told it on this account. */
export type ClaudeVersions = {
  usual: Told
  fast: Told
  /** By conversation, only of those answered since the app opened. */
  chats: Readonly<Record<string, ClaudeRun>>
}
export type ClaudeTold = Pick<ClaudeVersions, 'usual' | 'fast'>

export const claudeFamily = (model: string): string | null =>
  (FOLLOWS_NEWEST.exec(model)?.[1] ?? CLAUDE_FULL_NAME.exec(model)?.[1] ?? null)?.toLowerCase() ??
  null

export const followsNewest = (model: string): boolean => FOLLOWS_NEWEST.test(model)

/** The version, whatever its date or window: `opus 5 6`. */
function versionIn(model: string): string | null {
  const found = CLAUDE_FULL_NAME.exec(model)
  return found && [found[1]!.toLowerCase(), found[2], found[3] ?? '0'].join(' ')
}

export const isSameClaudeVersion = (one: string, other: string): boolean =>
  versionIn(one) !== null && versionIn(one) === versionIn(other)

/** Only a full name of the family asked for says what that name runs. */
export function isVersionOf(picked: unknown, model: unknown): boolean {
  if (typeof picked !== 'string' || typeof model !== 'string' || !followsNewest(picked)) {
    return false
  }
  return (
    versionIn(model) !== null &&
    (picked === NO_CLAUDE_PICK || claudeFamily(picked) === claudeFamily(model))
  )
}

/** The list Claude's program gives when a conversation opens: each name with what it runs. */
export function toldByList(models: unknown, isFast: boolean): ClaudeTold {
  const rows = Array.isArray(models) ? models : []
  const usual = rows.flatMap((row: unknown) => {
    const { value, resolvedModel }: { value?: unknown; resolvedModel?: unknown } = Object(row)
    return typeof value === 'string' &&
      typeof resolvedModel === 'string' &&
      isVersionOf(value, resolvedModel) &&
      !(isFast && MOVED_BY_FAST.test(value))
      ? [[value, baseModelId(resolvedModel)] as const]
      : []
  })
  return { usual: Object.fromEntries(usual), fast: {} }
}

/** What an answer proves, or null: a pinned version tells nothing of its family's newest. */
export function runOf(
  picked: string | undefined,
  model: string,
  isFast: boolean
): ClaudeRun | null {
  const asked = picked ?? NO_CLAUDE_PICK
  return isVersionOf(asked, model) ? { picked: asked, isFast, model: baseModelId(model) } : null
}

export function toldByRun({ picked, isFast, model }: ClaudeRun): ClaudeTold {
  const told = { [picked]: model }
  return isFast && MOVED_BY_FAST.test(picked)
    ? { usual: {}, fast: told }
    : { usual: told, fast: {} }
}

/** The full name behind `picked`, or null while Claude has not told it. */
export function claudeVersionOf(
  versions: ClaudeTold | undefined,
  picked: string,
  isFast: boolean
): string | null {
  return versions?.[isFast && MOVED_BY_FAST.test(picked) ? 'fast' : 'usual'][picked] ?? null
}
