import { createContext, useContext } from 'react'

/** What the writing box may ask of the app around the conversation. */
export type ChatActions = {
  /** Opens the first-run step where the person picks an AI and gets it ready. */
  setUpAi: () => void
  /** Begins again from zero; the conversation there was stays in the history. */
  startNew: () => void
  /** The open conversation cannot take another message: it goes on in one that has its summary. */
  followUp: () => void
  /** The open conversation is there to read: why, and the ways out; null while it can go on. */
  reading: {
    text: string
    /** To the build it is of. */
    switchBuild: (() => void) | null
    goOnHere: (() => void) | null
    goBack: () => void
  } | null
}

export const ChatActionsContext = createContext<ChatActions>({
  setUpAi: () => {},
  startNew: () => {},
  followUp: () => {},
  reading: null
})

export function useChatActions(): ChatActions {
  return useContext(ChatActionsContext)
}
