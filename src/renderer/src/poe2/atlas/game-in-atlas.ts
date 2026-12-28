import { create } from 'zustand'

/** Whose the points of the Atlas on the screen are, as `follow-game` read it last. */
export type League = {
  /** The Atlas on the screen: what is here is of no other. */
  readonly id: string
  /** The other Atlases of the same league, the last one whose route was chosen first. */
  readonly others: readonly string[]
  /** The characters who play this build, and those who have another Atlas. */
  readonly mine: readonly string[]
  readonly strangers: readonly string[]
  /** Of the strangers, the league of the one played last. */
  readonly last: readonly string[]
  /** Somebody else of the league took points, or marked them. */
  readonly isShared: boolean
  /** By their points, or by what the person said, the others who took some have another one. */
  readonly isAlone: boolean
}

export const NO_LEAGUE: League = {
  id: '',
  others: [],
  mine: [],
  strangers: [],
  last: [],
  isShared: false,
  isAlone: false
}

export const useLeague = create<League>(() => NO_LEAGUE)

export function tellLeague(next: League = NO_LEAGUE): void {
  if (JSON.stringify(next) !== JSON.stringify(useLeague.getState())) {
    useLeague.setState(next)
  }
}
