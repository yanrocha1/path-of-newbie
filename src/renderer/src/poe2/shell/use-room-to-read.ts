import { useLayoutEffect, useState, type RefObject } from 'react'

/** The conversation is what matters in its column. This is the only place that says how much of it
 *  goes to what the app has to say above the field where the person writes. */
const SHARE = 1 / 3
/** With messages on the screen: one line with its margins, and nothing taller. */
const LINE_PX = 56
/** An item in two rows, and the line that tells how many more wait. */
const TWO_ROWS_PX = 104
const MORE_PX = 32

export type RoomToRead = {
  /** What it says does not fit, so only its title is there and a press shows the rest. */
  readonly isFolded: boolean
  /** Even an item copied now has a single line. */
  readonly isLine: boolean
  /** Between the top line of the conversation and the field: how tall it may be once opened. */
  readonly free: number
  /** Of the notice on the screen, for its line. */
  readonly title: string
  /** The word of its button marked `data-quick`, or the shorter one in its `data-short`, which the
   *  line has too: one press is enough. */
  readonly quick: string | null
}
const WHOLE: RoomToRead = { isFolded: false, isLine: false, free: 0, title: '', quick: null }

const isSame = (one: RoomToRead, other: RoomToRead): boolean =>
  one.isFolded === other.isFolded &&
  one.isLine === other.isLine &&
  one.free === other.free &&
  one.title === other.title &&
  one.quick === other.quick

/** The notices are measured where they are, seen or not. */
export function useRoomToRead(
  notices: RefObject<HTMLElement | null>,
  of: {
    /** The number of the notice on the screen. */
    shown: number | null
    isItem: boolean
    hasMore: boolean
    /** There are messages, or the first one was sent now. */
    isTalking: boolean
    isOpen: boolean
  }
): RoomToRead {
  const { shown, isItem, hasMore, isTalking, isOpen } = of
  const [room, setRoom] = useState(WHOLE)
  useLayoutEffect(() => {
    const column = notices.current?.closest<HTMLElement>('.chat-column')
    const slot = notices.current?.querySelector<HTMLElement>(`[data-notice="${shown}"]`)
    if (!column || !slot) {
      setRoom(WHOLE)
      return
    }
    const heightOf = (part: HTMLElement | undefined | null): number => part?.offsetHeight ?? 0
    const fieldNow = (): HTMLElement | undefined =>
      [...column.querySelectorAll<HTMLElement>('.poe2-compose')].at(-1)
    const measure = (): void => {
      const top = heightOf(column.querySelector<HTMLElement>('.chat-top'))
      const free = Math.max(0, column.clientHeight - top - heightOf(fieldNow()))
      const most = isTalking ? LINE_PX : free * SHARE - (hasMore ? MORE_PX : 0)
      const quick = slot.querySelector<HTMLElement>('button[data-quick]')
      const next = {
        isFolded: isItem || slot.scrollHeight > most,
        isLine: most < TWO_ROWS_PX,
        free,
        title: (slot.querySelector('h2, p') ?? slot).textContent?.trim() ?? '',
        quick: quick ? (quick.dataset.short ?? quick.textContent) : null
      }
      setRoom((before) => (isSame(before, next) ? before : next))
    }
    measure()
    const sizes = new ResizeObserver(measure)
    const field = fieldNow()
    ;[column, slot, ...(field ? [field] : [])].forEach((part) => sizes.observe(part))
    const words = new MutationObserver(measure)
    words.observe(slot, { childList: true, characterData: true, subtree: true })
    return () => {
      sizes.disconnect()
      words.disconnect()
    }
  }, [notices, shown, isItem, hasMore, isTalking, isOpen])
  return room
}
