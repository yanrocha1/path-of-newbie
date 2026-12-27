/** What the build has and PoB2 leaves out because it does not know it. */
export type Poe2Unrecognised = {
  /** By PoB2's name of the place, or "Jewel 123" in the tree, and the item's id in the file. */
  readonly pieces: readonly { readonly place: string; readonly id: string }[]
  /** As the file writes them, so anyone's text. */
  readonly gems: readonly string[]
  /** Ids that are in no tree the app has, so without a name. */
  readonly points: readonly number[]
}
