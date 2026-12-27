import type { Poe2MeasuredChange } from './upgrade-values'

export type Poe2AscendancyRequest = {
  readonly goal: 'damage' | 'toughness' | 'both'
  /** The other ascendancies of the class too, which take giving back every point. */
  readonly others?: boolean
}

export type Poe2AscendancyNotable = { readonly name: string; readonly stats: readonly string[] }

/** Another way to spend the ascendancy points. It changes how the character plays, so it is a choice
 *  to show, with what it takes away in `worse`, and never part of a plan. */
export type Poe2AscendancyOption = Poe2MeasuredChange & {
  readonly ascendancy: string
  readonly points: number
  readonly in: readonly Poe2AscendancyNotable[]
  readonly out: readonly Poe2AscendancyNotable[]
  /** Of the ones that go away, those PoB2 does not see whole: the numbers hide part of the loss. */
  readonly outUnseen: readonly string[]
}

export type Poe2AscendancyOptions = {
  /** Best first for the goal; only the ones that give more than today. */
  readonly options: readonly Poe2AscendancyOption[]
  /** Notables PoB2 cannot put in numbers, so none of the options has them. */
  readonly notMeasured: readonly (Poe2AscendancyNotable & { readonly ascendancy: string })[]
}
