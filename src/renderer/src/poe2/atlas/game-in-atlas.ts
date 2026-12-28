import { create } from 'zustand'
import { pathTo, type AtlasGraph } from '../../../../shared/poe2/atlas'

// What the game's log says of the Atlas on the screen and only the person can settle.

export type AtlasQuestion = {
  /** `one-atlas`: by their points, `who` and `mine` have the same one. `taken-again`: `who` took points
   *  that are here already, and nothing of theirs is marked until it is answered. */
  readonly is: 'one-atlas' | 'taken-again'
  readonly who: readonly string[]
  /** The characters whose points are here. */
  readonly mine: readonly string[]
}

type GameInAtlas = {
  readonly question: AtlasQuestion | null
  /** By tree, while the question waits: the points another character took. The route does not ask for
   *  them, and they are not marked either. */
  readonly held: Readonly<Record<string, readonly number[]>>
}

const NOTHING: GameInAtlas = { question: null, held: {} }
const NONE: readonly number[] = []

export const useGameInAtlas = create<GameInAtlas>(() => NOTHING)

export function tellGameInAtlas(next: GameInAtlas = NOTHING): void {
  if (JSON.stringify(next) !== JSON.stringify(useGameInAtlas.getState())) {
    useGameInAtlas.setState(next)
  }
}

const heldIn = ({ held }: GameInAtlas, tree: string): readonly number[] =>
  Object.hasOwn(held, tree) ? (held[tree] ?? NONE) : NONE

export const heldByOther = (tree: string): readonly number[] =>
  heldIn(useGameInAtlas.getState(), tree)
export const useHeldByOther = (tree: string): readonly number[] =>
  useGameInAtlas((state) => heldIn(state, tree))

/** What is still to place to have this point, the ones another character took left out. */
export const wayBeside = (
  tree: AtlasGraph,
  placed: readonly number[],
  held: readonly number[],
  point: number
): readonly number[] | null =>
  pathTo(tree, [...placed, ...held.filter((id) => id !== point)], point)
