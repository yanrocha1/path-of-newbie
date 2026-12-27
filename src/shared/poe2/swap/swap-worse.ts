/** What a swap can make worse, beside the numbers every card shows. In the card's order. */
export const SWAP_WORSE_IDS = [
  'damage',
  'moveSpeed',
  'skillMoveSpeed',
  'area',
  'duration',
  'spirit',
  'freeSpirit',
  'effectiveLife',
  'life',
  'shield',
  'fire',
  'cold',
  'lightning',
  'chaos',
  'mana',
  'lifeRegen',
  'shieldRegen',
  'manaRegen',
  'shieldRecharge',
  'shieldDelay',
  'block',
  'spellBlock',
  'projectiles',
  'pierce',
  'cooldown',
  'revival',
  'presence',
  'stun',
  'ailment',
  'charms'
] as const

export type SwapWorseId = (typeof SWAP_WORSE_IDS)[number]

export type SwapWorse = {
  readonly what: SwapWorseId
  /** Of the minion, not of the person's character. */
  readonly minion: boolean
  /** Whose number it is, when it belongs to one skill. */
  readonly skill: string | null
  readonly before: number
  readonly after: number
}
