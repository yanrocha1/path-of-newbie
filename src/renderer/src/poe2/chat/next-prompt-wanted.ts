import { create } from 'zustand'

/** The one conversation whose next message is suggested: each suggestion costs the person a request, so
 *  none is made for one that is off the screen, only read, or read by the app itself. */
export const useNextPromptWanted = create<{ sessionId: string | null }>(() => ({ sessionId: null }))

export const wantsNextPrompt = (sessionId: string): boolean =>
  useNextPromptWanted.getState().sessionId === sessionId
