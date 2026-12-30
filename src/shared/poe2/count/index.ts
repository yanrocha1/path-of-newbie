export const POE2_COUNT_CHANNELS = {
  get: 'poe2Count:get',
  setOn: 'poe2Count:setOn',
  shown: 'poe2Count:shown',
  close: 'poe2Count:close',
  /** Only from main to the window. */
  changed: 'poe2Count:changed'
} as const

export type CountState = {
  /** False in a copy that never counts: a test, a development one, or a version without the address. */
  readonly isHere: boolean
  readonly on: boolean
  /** The person was not told yet, or did not answer the notice. */
  readonly notice: boolean
}

export type Poe2CountApi = {
  get: () => Promise<CountState>
  /** Off stops at once and erases the number kept on this PC. */
  setOn: (on: boolean) => Promise<CountState>
  /** The notice is on the screen: only from then on does anything leave. */
  shown: () => Promise<void>
  close: () => Promise<void>
  onChanged: (callback: (state: CountState) => void) => () => void
}
