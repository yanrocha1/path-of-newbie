/** Resistance stat calculated live by PoB2. Missing values are always null, never invented. */
export type Poe2ResistanceStat = {
  readonly value: number | null
  readonly overCap: number | null
  readonly max: number | null
}

export type Poe2SkillDpsEntry = {
  readonly name: string
  readonly dps: number | null
  readonly count: number
}
