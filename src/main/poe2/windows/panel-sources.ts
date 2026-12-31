import type { LastValue } from '../../../shared/poe2/copied-item'
import type { Prices } from '../../../shared/poe2/prices'
import type { PanelUnsought } from '../../../shared/poe2/windows/panel'

/** What the panel reads from the rest of the app, only while it is open. Nothing here asks anybody. */
type PanelSources = {
  readonly prices: () => Prices
  readonly values: () => readonly LastValue[]
  readonly copies: () => boolean
  readonly unsought: () => PanelUnsought | null
  /** The item the person has a value of their own for. */
  readonly adjusted: () => string | null
}

let sources: PanelSources = {
  prices: () => ({ is: 'off' }),
  values: () => [],
  copies: () => false,
  unsought: () => null,
  adjusted: () => null
}
let changed: () => void = () => {}

export const panelSources = {
  now: (): PanelSources => sources,
  feed(some: Partial<PanelSources>): void {
    sources = { ...sources, ...some }
  },
  /** One of them has something new. */
  changed: (): void => changed(),
  onChanged(listener: () => void): void {
    changed = listener
  }
}
