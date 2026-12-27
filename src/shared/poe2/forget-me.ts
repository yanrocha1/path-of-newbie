// poe2: "Forget what I wrote about me". The words live in the preferences the screen writes; the
// copies made for each AI's program are main's, so only main can stop its reader and erase them.

export const POE2_FORGET_CHANNELS = {
  /** Takes nothing. Also empties the window's localStorage, which the screen puts back. True once no
   *  conversation runs and no copy is left in the app's data. */
  eraseCopies: 'poe2-forget:erase-copies'
} as const

export type Poe2ForgetApi = {
  eraseCopies: () => Promise<boolean>
}
