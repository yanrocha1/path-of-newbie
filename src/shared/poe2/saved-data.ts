// poe2: what the person saved is copied before a new version opens it, and what does not open is kept.

export const POE2_SAVED_DATA_CHANNELS = {
  get: 'poe2-saved-data:get',
  /** Takes nothing: main knows which parts and which copy. The app closes and opens again. */
  goBack: 'poe2-saved-data:go-back',
  /** The person goes on without them. Their files stay where they were put. */
  leave: 'poe2-saved-data:leave'
} as const

export type SavedPart = 'build' | 'atlas' | 'game' | 'choices' | 'chats' | 'accounts'

export type SavedProblem = {
  readonly part: SavedPart
  /** When the copy it can go back to was made; null without one. */
  readonly copyFrom: string | null
  /** The app does not open without this one, so it already went back. */
  readonly isBack: boolean
}

export type Poe2SavedDataApi = {
  get: () => Promise<readonly SavedProblem[]>
  goBack: () => Promise<boolean>
  leave: () => Promise<void>
}
