import { ipcMain } from 'electron'
import {
  isItemText,
  POE2_COPIED_ITEM_CHANNELS,
  type CopiedItemState,
  type CopiedItemWanted
} from '../../../shared/poe2/copied-item'
import { sendToTrustedUIRenderer } from '../../ipc/ui'
import type { Poe2BuildStore } from '../build/build-store'
import type { PobEngineService } from '../engine/pob-engine-service'
import { itemInEnglish } from '../item-language'
import { gameFront, type GameFront } from '../live/game-front'
import { onlyApp } from '../live/live-ipc-guards'
import type { LiveForCopied } from '../live/live-for-copied'
import type { PriceDesk } from '../prices/price-desk'
import type { TradeValueDesk } from '../trade-value'
import { showApp } from '../windows/glance-window'
import { onCopiedItemAct, showCopiedItem, showServedLate } from '../windows/poe2-windows'
import { asTheAppSaysIt } from './adjusted-lines'
import { registerAdjusting } from './adjusting-ipc'
import { createCopiedItemDesk } from './copied-item-desk'
import { registerCopiedList } from './copied-list-ipc'
import { readCopiedItemSaved, saveCopiedItem } from './copied-item-setting'
import { knownId } from './known-id'
import { openLastValues, registerLastValues } from './last-values-ipc'
import { moreFrom } from './more-about'
import { watchCopies, windowsCopies, type Copies } from './copy-watch'
import { pricesAtHand } from './prices-at-hand'
import { readyInGame } from './ready-in-game'
import { createSiteChoice } from './site-choice'

/** Looks at new copies unless the person turned it off. What an item is and what it is worth need no
 *  build; only the engine waits for one. */
export function registerPoe2CopiedItem(
  store: Pick<Poe2BuildStore, 'subscribe' | 'getCurrent' | 'getUserDataDir'>,
  service: Pick<PobEngineService, 'onPhase'> & {
    readonly inGame: Pick<PobEngineService['inGame'], 'warmUp' | 'awaitItems'>
  },
  own: LiveForCopied | null = null,
  findCopies: () => Copies | null = windowsCopies,
  prices: Pick<PriceDesk, 'of' | 'ofStack' | 'forCopy'> | null = null,
  values: TradeValueDesk | null = null,
  front: GameFront = gameFront
): { readonly forgetValues: () => Promise<boolean> } {
  let on = false
  /** On by itself, and the person was not told yet. */
  let untold = false
  let knowsGesture = false
  let broken = false
  /** Null until the first answer about it. */
  let hasBuild: boolean | null = null
  let copies: Copies | null = null
  let stop: (() => void) | null = null
  let stopFront: (() => void) | null = null

  const site = createSiteChoice({
    folder: () => store.getUserDataDir(),
    stopped: () => {
      desk.forgetWorth()
      lastValues.stop()
    }
  })
  const atHand = pricesAtHand(prices)
  const lastValues = openLastValues({
    folder: () => store.getUserDataDir(),
    asksSite: site.mayAsk,
    values,
    prices: atHand
  })
  const list = registerCopiedList({
    live: own?.list,
    store,
    card: () => desk.card(),
    lastValues: () => lastValues.state(),
    ready: () => ready
  })
  const desk = createCopiedItemDesk({
    judge: async (text, signal, head) => {
      const { reading = null, ...about } = (await own?.judge(text, signal, head)) ?? {}
      return { ...about, reading }
    },
    ...(own && {
      wear: async (text, head, compared) => {
        const kept = await own.wear(text, head, compared)
        if (kept.is === 'kept' && !knowsGesture) {
          knowsGesture = true
          keep().catch((error: NodeJS.ErrnoException) =>
            console.error('[poe2] the gesture was not remembered', error.code)
          )
        }
        return kept
      }
    }),
    ...(own?.soon && { soon: own.soon }),
    ...(own?.others && { others: own.others }),
    more: moreFrom(() => (own?.buildNow ? own.buildNow() : store.getCurrent())),
    servesLate: (card) => {
      lastValues.noteLate(card)
      showServedLate(card)
    },
    teaches: () => own !== null && !knowsGesture,
    build: () => store.getCurrent(),
    inEnglish: itemInEnglish,
    ...atHand,
    asksWorth: () => values !== null && site.mayAsk(),
    worthOf: async (text, signal, tell, missed) => {
      if (site.mayAsk()) {
        await values?.of(text, signal, tell, missed)
      }
    },
    closerOf: async (...asked) => (site.mayAsk() && values ? values.closer(...asked) : null),
    adjustedOf: async (...asked) => (site.mayAsk() && values ? values.adjusted(...asked) : null),
    ...(values && { paidFor: values.paidFor }),
    ...(list && { taken: list.taken, measured: list.measured }),
    changed: () => {
      sendToTrustedUIRenderer(POE2_COPIED_ITEM_CHANNELS.changed, state())
      showCopiedItem(asTheAppSaysIt(desk.card()))
      lastValues.note(desk.card())
      list?.noted(desk.card())
      own?.noted?.(desk.card())
    }
  })
  const state = (): CopiedItemState => ({
    on,
    broken,
    ...(values && { asksSite: site.isOn() }),
    card: desk.card(),
    ...(untold && { untold }),
    ...(values && site.isUntold() && { siteUntold: true })
  })

  const warm = readyInGame(
    service.inGame,
    () => own?.isFollowing?.() === true,
    () => own?.makeReady?.()
  )

  let taken = 0
  /** Where it was copied is known at once, except just after another program came to the front. */
  function takeOne(text: string): void {
    taken += 1
    const mine = taken
    if (front.isNow()) {
      desk.take(text)
      return
    }
    front
      .find()
      .catch(() => false)
      .then((isInFront) => (stop && mine === taken ? desk.take(text, isInFront) : undefined))
      .catch((error: NodeJS.ErrnoException) =>
        console.error('[poe2] the copy was not used', error.code)
      )
  }
  /** Copying something twice in another program says nothing of what is worn in the game. */
  function takeTwice(text: string): void {
    front
      .find()
      .catch(() => false)
      .then((isInFront) =>
        stop ? (isInFront ? desk.wearing(text) : desk.take(text, false)) : undefined
      )
      .catch((error: NodeJS.ErrnoException) =>
        console.error('[poe2] the second copy was not used', error.code)
      )
  }

  function follow(): void {
    const wanted = on && hasBuild !== null
    service.inGame.awaitItems(wanted && hasBuild === true)
    if (wanted && !stop) {
      copies ??= findCopies()
      broken = copies === null
      if (copies) {
        stop = watchCopies(copies, takeOne, front.isNow, takeTwice, isItemText, front.isOpen)
      }
    } else if (!wanted) {
      stop?.()
      stop = null
      desk.clear()
    }
    // The engine has nothing to get ready for without a build.
    if (stop && hasBuild === true) {
      stopFront ??= front.onEntered(warm.entered)
    } else {
      stopFront?.()
      stopFront = null
      warm.forget()
    }
  }

  const ready = Promise.all([
    readCopiedItemSaved(store.getUserDataDir()),
    store.getCurrent(),
    lastValues.load(),
    site.load()
  ]).then(([saved, build]) => {
    // A test launch would look at the person's real copies.
    on = saved.on ?? own?.isTest !== true
    untold = saved.on === null && on
    knowsGesture = saved.knowsGesture
    hasBuild ??= build !== null
    follow()
  })
  ready.catch((error: unknown) => console.error('[poe2] the copied item did not start', error))
  store.subscribe((build) => {
    hasBuild = build !== null
    desk.buildChanged(hasBuild)
    list?.standingChanged()
    follow()
  })
  service.onPhase((phaseKey) => desk.phaseShown(phaseKey))
  own?.onPieces(desk.piecesChanged)
  own?.onPlayed(desk.playedChanged)

  let asked = 0
  let saving: Promise<void> = Promise.resolve()
  /** One write at a time. */
  function keep(): Promise<void> {
    saving = saving
      .catch(() => {})
      .then(() => saveCopiedItem(store.getUserDataDir(), { on: untold ? null : on, knowsGesture }))
    return saving
  }
  /** One write at a time, and only of what was asked last. */
  async function turn(wanted: boolean): Promise<void> {
    asked += 1
    const mine = asked
    // Off at once, and on only when it is sure to be known the next time.
    on &&= wanted
    if (!wanted) {
      list?.clear()
    }
    follow()
    const isLast = (): boolean => mine === asked
    // Whoever asked for the write before hears of its failure.
    saving = saving
      .catch(() => {})
      .then(() =>
        isLast() ? saveCopiedItem(store.getUserDataDir(), { on: wanted, knowsGesture }) : undefined
      )
    await saving
    if (isLast()) {
      on = wanted
      untold = false
      follow()
    }
  }

  ipcMain.handle(POE2_COPIED_ITEM_CHANNELS.get, async (event) => {
    onlyApp(event)
    await ready
    return state()
  })
  ipcMain.handle(POE2_COPIED_ITEM_CHANNELS.setOn, async (event, raw: unknown) => {
    onlyApp(event)
    if (typeof raw !== 'boolean') {
      throw new Error('Blocked by Path of Newbie: invalid choice')
    }
    await ready
    await turn(raw)
    return state()
  })
  ipcMain.handle(POE2_COPIED_ITEM_CHANNELS.setAsksSite, async (event, raw: unknown) => {
    onlyApp(event)
    if (typeof raw !== 'boolean' || !values) {
      throw new Error('Blocked by Path of Newbie: invalid choice')
    }
    await ready
    await site.turn(raw)
    return state()
  })
  ipcMain.handle(POE2_COPIED_ITEM_CHANNELS.siteTold, async (event, raw: unknown) => {
    onlyApp(event)
    if ((raw !== 'shown' && raw !== 'closed') || !values) {
      throw new Error('Blocked by Path of Newbie: invalid choice')
    }
    await ready
    await site.tell(raw)
    if (raw === 'closed') {
      // The item copied while the notice waited has its value now, without another copy.
      desk.askHeld()
    }
    return state()
  })
  ipcMain.handle(POE2_COPIED_ITEM_CHANNELS.dismiss, (event, raw: unknown) => {
    onlyApp(event)
    desk.dismiss(knownId(raw))
  })
  // Not in the small window: over the game nothing asks the site again.
  ipcMain.handle(POE2_COPIED_ITEM_CHANNELS.checkCloser, async (event, raw: unknown) => {
    onlyApp(event)
    const id = knownId(raw)
    await ready
    await desk.checkCloser(id)
  })

  registerAdjusting(desk, ready, () => (site.mayAsk() ? values : null))
  registerLastValues(lastValues, ready, { copies: () => on, site: values && site, card: desk.card })

  // The small window only says what was pressed; the app's own window writes and opens.
  onCopiedItemAct((act) => {
    const { name, id } = act
    if (name === 'item-dismiss') {
      desk.dismiss(id)
    } else if (desk.card()?.id === id) {
      const wanted: CopiedItemWanted =
        name === 'item-wear'
          ? { id, what: 'wear', slot: act.slot }
          : { id, what: name === 'item-ask' ? 'ask' : 'search' }
      // A search opens the person's browser, and the app would come over it. A piece kept as worn
      // leaves the person in the game.
      if (wanted.what === 'ask') {
        showApp()
      }
      sendToTrustedUIRenderer(POE2_COPIED_ITEM_CHANNELS.wanted, wanted)
    }
  })
  return {
    forgetValues: async () => {
      await ready.catch(() => {})
      desk.stopOthers()
      list?.clear()
      return lastValues.forget()
    }
  }
}
