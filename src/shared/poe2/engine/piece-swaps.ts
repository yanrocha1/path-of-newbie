export type Poe2ItemSwapParams = {
  readonly slot: string
  readonly itemId?: number
  readonly raw?: string
}

/** Several at once: the numbers are worked out only with all of them on. */
export type Poe2PiecesToWear = {
  readonly items: readonly { readonly slot: string; readonly raw: string }[]
}
