/** What main says when something of Antigravity ends a chat; the screens put each in plain words. */
export const ANTIGRAVITY_WENT_AHEAD = 'Antigravity used a tool without the answer of the app.'
export const ANTIGRAVITY_SIGNED_OUT = 'Nobody is signed in to Antigravity in this app.'
export const ANTIGRAVITY_BUSY = 'Another chat with Antigravity is still answering.'
export const ANTIGRAVITY_NO_GEMINI = 'Antigravity offered no Gemini model.'

/** Only Google's own models come in this way; the program also lists others'. */
export const isGeminiModel = (id: string): boolean => /^(?:models\/)?gemini\b/i.test(id.trim())

export type Poe2AntigravityApi = {
  /** Opens Google's page by the official program, and answers when the person is in. */
  signIn: () => Promise<void>
  cancel: () => Promise<void>
}

export const POE2_ANTIGRAVITY_CHANNELS = {
  signIn: 'poe2Antigravity:signIn',
  cancel: 'poe2Antigravity:cancel'
} as const
