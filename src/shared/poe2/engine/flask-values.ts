import type { Poe2MeasuredChange, Poe2NodeValues } from './upgrade-values'

export type Poe2FlaskRecovery = {
  readonly kind: 'life' | 'mana'
  /** All that one use gives back, with the bonuses of the build. */
  readonly amount: number
  /** The part of it that comes at once. */
  readonly instant: number
  readonly seconds: number
}

/** A flask or charm by what it changes while it lasts, against its place empty. It is worth nothing
 *  the rest of the time, so it never adds to a plan. */
export type Poe2FlaskValue = Pick<Poe2MeasuredChange, 'gain' | 'worse'> & {
  readonly slot: string
  readonly kind: 'flask' | 'charm'
  readonly from: 'worn' | 'pasted' | 'plain'
  /** Its place among the pasted ones; null for the others. */
  readonly candidate: number | null
  readonly name: string
  /** What sets a charm off, in the game's words; null for a flask. */
  readonly trigger: string | null
  /** What it does while it lasts, even what no number shows, such as an immunity. */
  readonly buffs: readonly string[]
  readonly unread: readonly string[]
  readonly recovery: readonly Poe2FlaskRecovery[]
  readonly seconds: number
  /** Uses from full, before the build gains more charges. */
  readonly uses: number | null
  /** Marked as active in the file, so the numbers of the build already count it all the time. */
  readonly active: boolean
}

export type Poe2FlaskValues = {
  readonly measured: Poe2NodeValues['measured']
  /** The worn ones, the pasted ones that fit, and the plain ones the person has the level for. */
  readonly values: readonly Poe2FlaskValue[]
}
