import { ipcMain } from 'electron'
import { POE2_LAST_VALUES_CHANNELS, type CopiedItemCard } from '../../../shared/poe2/copied-item'
import type { PanelUnsought } from '../../../shared/poe2/windows/panel'
import { sendToTrustedUIRenderer } from '../../ipc/ui'
import type { TradeValueDesk } from '../trade-value'
import { onlyApp } from '../live/live-ipc-guards'
import { panelSources } from '../windows/panel-sources'
import type { PricesAtHand } from './asking-worth'
import { knownId } from './known-id'
import { createLastValues } from './last-values-desk'

type LastValues = ReturnType<typeof createLastValues>

export function openLastValues(of: {
  readonly folder: () => string
  readonly asksSite: () => boolean
  readonly values: TradeValueDesk | null
  readonly prices: Required<Pick<PricesAtHand, 'priceOf' | 'priceOfStack' | 'isFixed'>>
}): LastValues {
  const { folder, asksSite, values, prices } = of
  const lastValues = createLastValues({
    folder,
    asksSite,
    isFixed: prices.isFixed,
    worthOf: values?.of ?? null,
    priceOf: ({ head: { name, base, rarity }, text }) =>
      rarity === 'unique'
        ? name && base
          ? prices.priceOf(name, base)
          : null
        : prices.priceOfStack(text),
    ...(values && { forgetSeen: values.forgetSeen }),
    changed: () => {
      sendToTrustedUIRenderer(POE2_LAST_VALUES_CHANNELS.changed, lastValues.state())
      panelSources.changed()
    }
  })
  panelSources.feed({ values: () => lastValues.state().values })
  return lastValues
}

export function registerLastValues(
  lastValues: Pick<LastValues, 'state' | 'searchAgain'>,
  ready: Promise<unknown>,
  /** For the panel over the game. */
  ofPanel: {
    /** The app looks at what is copied. */
    readonly copies: () => boolean
    /** Null in a version that never asks the site. */
    readonly site: { readonly unsought: () => PanelUnsought | null } | null
    readonly card: () => CopiedItemCard | null
  }
): void {
  const { copies, site, card } = ofPanel
  panelSources.feed({
    copies,
    unsought: () => site?.unsought() ?? null,
    adjusted: () => (card()?.adjusted?.found ? (card()?.id ?? null) : null)
  })
  ipcMain.handle(POE2_LAST_VALUES_CHANNELS.get, async (event) => {
    onlyApp(event)
    await ready
    return lastValues.state()
  })
  ipcMain.handle(POE2_LAST_VALUES_CHANNELS.searchAgain, async (event, raw: unknown) => {
    onlyApp(event)
    const id = knownId(raw)
    await ready
    await lastValues.searchAgain(id)
  })
}
