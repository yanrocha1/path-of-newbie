import type { CopiedListState } from '../../../shared/poe2/copied-item'

/** `not-allowed`: the person does not let the AI know of what they play. */
export type AskCopiedOrder = (signal: AbortSignal) => Promise<CopiedListState | 'not-allowed'>

let current: AskCopiedOrder | null = null

export function setCopiedOrder(ask: AskCopiedOrder): void {
  current = ask
}

/** The order the person sees, for the tool of the AI. Null while the app is still starting. */
export const askCopiedOrder = async (
  signal: AbortSignal
): Promise<CopiedListState | 'not-allowed' | null> => (current ? current(signal) : null)
