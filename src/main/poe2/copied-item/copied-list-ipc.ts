import { ipcMain } from 'electron'
import {
  NO_COPIES,
  POE2_COPIED_LIST_CHANNELS,
  sameItem,
  type CopiedItemCard,
  type LastValuesState
} from '../../../shared/poe2/copied-item'
import { COPIED_LIST_ON } from '../../../shared/poe2/copied-item/copied-list-on'
import { sendToTrustedUIRenderer } from '../../ipc/ui'
import type { Poe2BuildStore } from '../build/build-store'
import type { LiveForCopied } from '../live/live-for-copied'
import { onlyApp } from '../live/live-ipc-guards'
import { createCopiedList } from './copied-list-desk'
import { setCopiedOrder } from './copied-list-door'
import { knownId } from './known-id'

type List = ReturnType<typeof createCopiedList>

/** The list of what was copied, for the app's own window and for the AI. Null without anybody to
 *  compare the items for, and in a version without it: the window then hears of no items. */
export function registerCopiedList(of: {
  readonly live: LiveForCopied['list']
  readonly store: Pick<Poe2BuildStore, 'getCurrent'>
  readonly card: () => CopiedItemCard | null
  readonly lastValues: () => LastValuesState
  readonly ready: () => Promise<unknown>
}): List | null {
  const { store, card, lastValues, ready } = of
  const live = COPIED_LIST_ON ? of.live : undefined
  const list =
    live &&
    createCopiedList({
      stand: live.stand,
      judge: async (text, signal) => {
        const { reading = null, ...about } = await live.judge(text, signal)
        return { ...about, reading }
      },
      build: () => store.getCurrent(),
      valueOf: (text) =>
        lastValues().values.find((one) => sameItem(one.card.text, text))?.card ?? null,
      isBusy: (id) => card()?.id === id && card()?.result === null,
      changed: () =>
        sendToTrustedUIRenderer(POE2_COPIED_LIST_CHANNELS.changed, list?.state() ?? NO_COPIES)
    })
  if (list) {
    live.onStanding(list.standingChanged)
    setCopiedOrder(async (signal) => {
      const order = live.mayTellAi() ? await list.ordered(signal) : null
      // They may have turned it off meanwhile.
      return order && live.mayTellAi() ? order : 'not-allowed'
    })
  }

  const windowsAsked = new WeakSet<object>()
  ipcMain.handle(POE2_COPIED_LIST_CHANNELS.get, async (event) => {
    onlyApp(event)
    await ready()
    // The window that asks has just opened, and its list has not.
    list?.watch(false)
    return list?.state() ?? NO_COPIES
  })
  ipcMain.handle(POE2_COPIED_LIST_CHANNELS.watch, (event, raw: unknown) => {
    onlyApp(event)
    if (typeof raw !== 'boolean') {
      throw new Error('Blocked by Path of Newbie: invalid choice')
    }
    list?.watch(raw)
    if (!windowsAsked.has(event.sender)) {
      // Closed or fallen, the window never says that nobody looks any more.
      windowsAsked.add(event.sender)
      event.sender.once('destroyed', () => list?.watch(false))
    }
  })
  ipcMain.handle(POE2_COPIED_LIST_CHANNELS.drop, (event, raw: unknown) => {
    onlyApp(event)
    list?.drop(knownId(raw))
  })
  ipcMain.handle(POE2_COPIED_LIST_CHANNELS.restart, (event) => {
    onlyApp(event)
    list?.restart()
  })
  return list ?? null
}
