import path from 'node:path'
import { isUseId, type BuildToUse } from '../../../shared/poe2/use-build'
import { isMissing, readText, writeWhole } from '../saved-data/held-files'

/** What was put in use from the conversations, so that a card still goes back after the app closes. */
export const USED_BUILDS_FILE = 'poe2-used-builds.json'
const MOST = 60

export type UsedBuild = Pick<
  BuildToUse,
  'id' | 'name' | 'character' | 'level' | 'stages' | 'before' | 'isNewer'
> & {
  readonly sessionId: string
  readonly to: string
  readonly from: string | null
  /** The game's character that goes from one to the other. */
  readonly plays: string | null
  /** `using` and `undoing` are written before the build changes: a stop between the two is read again. */
  readonly state: 'using' | 'used' | 'undoing' | 'undone'
  /** The window gave the conversation to the build that is in use. */
  readonly isMoved: boolean
}

const isText = (value: unknown): value is string => typeof value === 'string'
const isTextOrNull = (value: unknown): value is string | null => value === null || isText(value)

function isUsed(raw: unknown): raw is UsedBuild {
  const one: Partial<Record<keyof UsedBuild, unknown>> = raw && typeof raw === 'object' ? raw : {}
  return (
    isUseId(one.id) &&
    [one.name, one.character, one.sessionId, one.to].every(isText) &&
    [one.before, one.from, one.plays].every(isTextOrNull) &&
    (one.level === null || typeof one.level === 'number') &&
    typeof one.stages === 'number' &&
    typeof one.isNewer === 'boolean' &&
    typeof one.isMoved === 'boolean' &&
    ['using', 'used', 'undoing', 'undone'].includes(String(one.state))
  )
}

export async function readUsed(root: string): Promise<readonly UsedBuild[]> {
  try {
    const { used }: { used?: unknown } = JSON.parse(
      await readText(path.join(root, USED_BUILDS_FILE))
    )
    return Array.isArray(used) ? used.filter(isUsed) : []
  } catch (error) {
    // Damaged, only the ways back are lost; one that is held by another program is not written over.
    if (error instanceof SyntaxError || error instanceof TypeError || isMissing(error)) {
      return []
    }
    throw error
  }
}

export const writeUsed = (root: string, used: readonly UsedBuild[]): Promise<void> =>
  writeWhole(
    path.join(root, USED_BUILDS_FILE),
    JSON.stringify({ version: 1, used: used.slice(-MOST) })
  )
