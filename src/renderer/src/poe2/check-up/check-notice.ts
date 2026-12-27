import type { Poe2CheckUpBasis } from '../../../../shared/poe2/engine'
import type { ItemSlot, StatId } from '../../../../shared/poe2/highlight-targets'
import type { Poe2Texts } from '../i18n/use-text'
import type { IconName } from '../shell/Icon'

/** What a notice can light on the Build tab. */
export type CheckTarget =
  | `item:${ItemSlot}`
  | `stat:${StatId}`
  | 'mana'
  | 'spirit'
  | 'strength'
  | 'dexterity'
  | 'intelligence'
  /** By its name in English. */
  | `gem:${string}`
  | 'tree'

export type CheckNotice = {
  readonly key: string
  readonly basis: Poe2CheckUpBasis
  readonly icon: IconName
  readonly targets: readonly CheckTarget[]
  /** Where pressing it leads; without it, to the first it lights. */
  readonly goesTo?: CheckTarget
  /** The point of the tree, when it leads there. */
  readonly point?: number
  readonly title: string
  /** Why it comes now, in a few words. */
  readonly why: string
  /** For whoever never heard of it. Never how much it is worth. */
  readonly text: string
  /** Ready for the conversation; only the person sends it. */
  readonly question: string
}

export type CheckWords = Pick<Poe2Texts, 't' | 'n'> & {
  /** The place as the inventory calls it. */
  readonly slotName: (slot: ItemSlot) => string
  /** The gem as its card calls it. */
  readonly gemName: (gem: string) => string
  readonly isEmpty: (slot: ItemSlot) => boolean
}
