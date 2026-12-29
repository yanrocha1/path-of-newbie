import type { NameBox } from '../draw-names'
import type { Camera, Size } from '../tree-camera'
import type { NextSide } from './next-word'

export type Spot = { x: number; y: number }

/** What is kept from one drawing to the next, so that a name does not jump while the map is moved. */
export type WordsKept = {
  scale: number
  /** The scale the map opened at. */
  opened: number
  readonly places: Map<number | string, Kept>
  next: NextSide | null
  size: Size | null
  /** The next one, where only the names of what is near are said, once its own was. */
  said: number | null
  /** Its place is no longer the first one. */
  hasMoved: boolean
  /** The last drawing with every name in its place, until something changes. */
  settled: {
    readonly camera: Camera
    readonly of: Settled
    readonly boxes: readonly NameBox[]
  } | null
}
export type Settled = readonly unknown[]
export type Kept = { dx: number; dy: number; turn: Spot; apart: number; isSmall: boolean }
export const nothingKept = (): WordsKept => ({
  scale: 0,
  opened: 0,
  places: new Map(),
  next: null,
  size: null,
  said: null,
  hasMoved: false,
  settled: null
})
