// Notices that something new was copied. Windows is asked for the number it counts up at every copy, so
// nothing is read until that number changes, and whether the copy is marked as one not to be looked at.
// The number also moves when the very same text is copied again, which is how a second press is known.
// No key is listened to nor made, and no window or program is opened, read or touched.
import { createRequire } from 'node:module'
import { clipboard } from 'electron'

export type Copies = {
  /** Counts up at every copy, by any program. */
  readonly count: () => number
  /** Marked by who copied it, such as a password manager, as not for programs that look at copies. */
  readonly isPrivate: () => boolean
  readonly read: () => Promise<string>
}

/** Only whether the mark is there is asked, never what comes with it. */
const PRIVATE_MARKS = ['ExcludeClipboardContentFromMonitorProcessing', 'Clipboard Viewer Ignore']

type Load = (library: string) => {
  func: (signature: string) => (...input: readonly unknown[]) => unknown
}

/** Null where the app cannot know of new copies. */
export function windowsCopies(): Copies | null {
  if (process.platform !== 'win32') {
    return null
  }
  try {
    // The same bridge that already runs the engine.
    const { load } = createRequire(__filename)('koffi') as { load: Load }
    const user32 = load('user32.dll')
    const count = user32.func('uint32_t __stdcall GetClipboardSequenceNumber()')
    const idOf = user32.func('uint32_t __stdcall RegisterClipboardFormatW(str16 name)')
    const has = user32.func('int __stdcall IsClipboardFormatAvailable(uint32_t format)')
    const marks = PRIVATE_MARKS.map((name) => Number(idOf(name)))
    // Without a way to know what is private, nothing is read.
    if (marks.some((mark) => !mark)) {
      throw new Error('Windows did not name the marks')
    }
    return {
      count: () => Number(count()),
      isPrivate: () => marks.some((mark) => has(mark) !== 0),
      read: () => clipboard.readText()
    }
  } catch (error) {
    console.error('[poe2] new copies cannot be known', error)
    return null
  }
}

/** Whoever copies may still hold the clipboard: then it reads as empty, or not at all. Most let it go in
 *  an instant, so the first ones come soon. */
const TRY_AGAIN_MS = [30, 60, 100, 200, 300] as const

/** Soon enough to seem at once. */
const EVERY_MS = 300
/** With the game open behind another window: the first copy after coming back to it is not late. */
const EVERY_GAME_BEHIND_MS = 90
/** With the game in front: often enough to tell two presses apart, and asking for the number costs
 *  nothing that can be measured. */
const EVERY_IN_GAME_MS = 30
/** One copy may move the number more than once, and held keys copy about thirty times a second: what
 *  comes this close belongs to the same press. Nobody presses twice this fast. */
const SAME_COPY_MS = 100
/** From one press to the other. */
const TWICE_MS = 2000
/** The keys held down copy without stopping, and that is nobody saying anything. Held for only an
 *  instant longer than Windows waits to repeat them, the second copy still moves the number further
 *  than one press does. */
const HELD_MS = 150
const isHeld = (of: Press): boolean =>
  of.movedAt - of.at > HELD_MS || of.moves >= 2 * of.movesBefore

/** One press of the keys. */
type Press = {
  readonly at: number
  movedAt: number
  /** How far it moved the number. */
  moves: number
  /** The number stood still at least once since it moved. */
  hasRested: boolean
  /** What was handed over of it. */
  text: string | null
  /** The same text as the press before, still to be told once the number rests. */
  twice: string | null
  /** How far the press before moved the number. */
  movesBefore: number
}

/** Hands over each text copied from now on; what was there before is never read. `takeTwice`: the same
 *  text, copied again within two seconds, which is not handed over the other way. What is not `isWanted`
 *  may be a password without a mark: it goes no further, and nothing of it is kept, not even to tell it
 *  from the next copy. */
export function watchCopies(
  copies: Copies,
  take: (text: string) => void,
  isGameInFront: () => boolean = () => false,
  takeTwice: (text: string) => void = take,
  isWanted: (text: string) => boolean = () => true,
  isGameOpen: () => boolean = () => false
): () => void {
  let seen = copies.count()
  let press: Press | null = null
  let last: { readonly text: string; readonly of: Press } | null = null
  /** Of the reads of this press; null once there is nothing more to read. */
  let tries: number | null = null
  let tryAt = 0
  let reading = false
  let stopped = false

  function moved(now: number, by: number): void {
    const isSame =
      press !== null && (reading || !press.hasRested || now - press.movedAt < SAME_COPY_MS)
    if (press && isSame) {
      press.movedAt = now
      press.moves += by
      press.hasRested = false
    } else {
      // Another copy came between, even if there was no time to read it.
      if (last?.of !== press) {
        last = null
      }
      press = {
        at: now,
        movedAt: now,
        moves: by,
        hasRested: false,
        text: null,
        twice: null,
        movesBefore: press?.moves ?? by
      }
    }
    tries = 0
    tryAt = now
    reading = false
  }

  function heard(of: Press, text: string): void {
    tries = null
    if (!isWanted(text)) {
      of.text = null
      of.twice = null
      last = null
      return
    }
    if (of.text === text || of.twice === text) {
      return
    }
    if (last?.text === text && of.at - last.of.at <= TWICE_MS) {
      of.twice = text
      return
    }
    of.text = text
    of.twice = null
    last = { text, of }
    take(text)
  }

  function rested(of: Press, now: number): void {
    of.hasRested = true
    if (of.twice !== null && now - of.movedAt >= SAME_COPY_MS) {
      const text = of.twice
      of.twice = null
      of.text = text
      last = null
      if (!isHeld(of)) {
        takeTwice(text)
      }
    }
  }

  const look = (): void => {
    const now = performance.now()
    const count = copies.count()
    if (count !== seen) {
      // It starts over after the highest number of 32 bits.
      const by = (count - seen) >>> 0
      seen = count
      moved(now, by)
    } else if (press) {
      rested(press, now)
    }
    // Nothing copied is kept for longer than it takes to know.
    if (last && now - last.of.at > TWICE_MS && !press?.twice) {
      last = null
    }
    if (!press || tries === null || reading || now < tryAt) {
      return
    }
    if (copies.isPrivate()) {
      tries = null
      return
    }
    const next = TRY_AGAIN_MS[tries]
    tryAt = now + (next ?? 0)
    tries = next === undefined ? null : tries + 1
    reading = true
    const of = press
    copies
      .read()
      // Never the text itself, nor an error that could hold it.
      .catch(() => {
        console.error('[poe2] the copy could not be read')
        return ''
      })
      .then((text) => {
        // A newer copy is read on its own turn.
        if (stopped || count !== seen) {
          return
        }
        reading = false
        // Marked, or copied over, while it was being read.
        if (copies.count() !== count || copies.isPrivate()) {
          return
        }
        if (text) {
          heard(of, text)
        }
      })
  }
  let timer: ReturnType<typeof setTimeout>
  const wait = (): void => {
    timer = setTimeout(
      () => {
        wait()
        look()
      },
      isGameInFront() ? EVERY_IN_GAME_MS : isGameOpen() ? EVERY_GAME_BEHIND_MS : EVERY_MS
    )
    timer.unref()
  }
  wait()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}
