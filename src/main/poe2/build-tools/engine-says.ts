import type { Failed } from './measure-build'
import { ToolRefused } from './tool-refused'

export const OUT_OF_TIME =
  'There was no time to calculate it all: the engine gives way to the items the player copies. Nothing was changed. Call the same tool again; what is already calculated is kept.'
export const STOPPED =
  'The player pressed Stop. Nothing was changed. Wait for what they write next.'

/** In plain words for the AI, with what to do about it. */
const ENGINE_SAYS: Readonly<Record<Failed['reason'], string>> = {
  'out-of-time': OUT_OF_TIME,
  'low-memory':
    'There is not enough free memory on this PC to calculate now. Tell the player that closing something helps.',
  'engine-disabled': 'The calculation engine is not in this copy of the app.',
  'no-build': 'There is no build to calculate.',
  timeout: 'The engine took too long with this build. Try fewer changes at once.',
  'engine-error':
    'The engine could not calculate this build. Try the changes one by one to find which one it is.'
}

/** What the engine answered, or a refusal that says why there is no answer. */
export function measuredOr<T extends object>(found: T | Failed): T {
  if ('reason' in found) {
    throw new ToolRefused(ENGINE_SAYS[found.reason])
  }
  return found
}
