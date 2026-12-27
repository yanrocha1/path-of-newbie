import { create } from 'zustand'
import { POE2_APP_IDENTITY } from '../../../../shared/poe2/app-identity'
import type { PictureKey, PicturesDoor } from '../../../../shared/poe2/game-pictures'

/** Whether the pictures show; main has the last word. */
export const usePictures = create<{ on: boolean }>(() => ({ on: POE2_APP_IDENTITY.gamePictures }))

/** The app's window and the two small ones have it in different places. */
const door = (): PicturesDoor | undefined =>
  globalThis.poe2Glance?.pictures ?? globalThis.window?.api?.poe2Pictures

/** So that coming back to a screen does not show the symbols again. */
const MOST_AT_HAND = 120
const atHand = new Map<PictureKey, string>()
const asked = new Map<PictureKey, Promise<string | null>>()

export function picturesAre(on: boolean): void {
  atHand.clear()
  asked.clear()
  usePictures.setState({ on })
}

let isListening = false
function listen(): void {
  if (!isListening) {
    isListening = true
    door()?.onChanged(picturesAre)
  }
}

export const pictureAtHand = (key: PictureKey): string | null => atHand.get(key) ?? null

async function bring(key: PictureKey): Promise<string | null> {
  try {
    const address = (await door()?.get(key)) ?? null
    if (address) {
      // Ready to be painted before it takes the symbol's place.
      const image = new Image()
      image.src = address
      await image.decode()
    }
    return address
  } catch {
    return null
  }
}

/** Null: the symbol stays. */
export function askPicture(key: PictureKey): Promise<string | null> {
  listen()
  const same = asked.get(key)
  if (same) {
    return same
  }
  const coming = bring(key).then((address) => {
    // Turned off, or off and on, on its way.
    if (asked.get(key) !== coming) {
      return null
    }
    asked.delete(key)
    if (address) {
      atHand.set(key, address)
      for (const oldest of [...atHand.keys()].slice(0, -MOST_AT_HAND)) {
        atHand.delete(oldest)
      }
    }
    return address
  })
  asked.set(key, coming)
  return coming
}

/** Calls once `element` is really in front of the person: not in a hidden window, nor out of the
 *  part of a list that shows. */
export function whenSeen(element: Element, seen: () => void): () => void {
  const observer = new IntersectionObserver((entries) => {
    if (!document.hidden && entries.some((entry) => entry.isIntersecting)) {
      stop()
      seen()
    }
  })
  const look = (): void => {
    observer.disconnect()
    if (!document.hidden) {
      observer.observe(element)
    }
  }
  const stop = (): void => {
    observer.disconnect()
    document.removeEventListener('visibilitychange', look)
  }
  document.addEventListener('visibilitychange', look)
  look()
  return stop
}
