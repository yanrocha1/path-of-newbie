import { create } from 'zustand'

/** Which of the two trees is on the screen, kept while the app is open. */
export const useTreeView = create<{ mine: boolean }>(() => ({ mine: true }))
