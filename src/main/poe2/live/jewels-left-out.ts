import { jewelsOf, type JewelLeftOut, type WornPiece } from '../../../shared/poe2/live'
import { readPieces, type SendToEngine } from '../engine/pob-engine-readings'

type LeftOut = Omit<JewelLeftOut, 'slot'>

/** What the engine knows of a jewel does not change with the person. */
const known = new Map<string, LeftOut | null>()
const MOST_KNOWN = 200

/** What of these jewels is not in the numbers, for the person to know. */
export async function jewelsLeftOut(
  send: SendToEngine,
  pieces: readonly WornPiece[]
): Promise<readonly JewelLeftOut[]> {
  const jewels = jewelsOf(pieces)
  const asked = jewels.filter(
    ({ text }, at) => !known.has(text) && jewels.findIndex((one) => one.text === text) === at
  )
  if (asked.length > 0) {
    if (known.size + asked.length > MOST_KNOWN) {
      known.clear()
    }
    const read = await readPieces(
      send,
      asked.map(({ text }) => text)
    ).catch((error: unknown) => {
      console.error('[poe2] what the engine leaves out of the jewels was not read', error)
      return []
    })
    read.forEach(({ name, unread, places }, at) => {
      const { slot: own, text } = asked[at]!
      // In the other places it may be the one worn there that is refused.
      const isAround = places.some(
        ({ slot, refused }) => slot === own && refused === 'changes-tree'
      )
      known.set(
        text,
        name === null
          ? { what: 'whole', lines: [] }
          : unread.length > 0
            ? { what: isAround ? 'around' : 'lines', lines: unread }
            : isAround
              ? { what: 'around', lines: [] }
              : null
      )
    })
  }
  return jewels.flatMap(({ slot, text }) => {
    const left = known.get(text)
    return left ? [{ slot, ...left }] : []
  })
}
