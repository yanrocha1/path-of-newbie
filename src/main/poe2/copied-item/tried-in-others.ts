import type { CopiedItemCard, CopiedResult, CopiedServes } from '../../../shared/poe2/copied-item'
import type { OtherBuilds } from '../live/other-builds'

/** Of several copied in a row, the older ones are let go: by then the person has decided. */
const MOST_WAITING = 3
/** Sooner than this after the one before, the person goes through many and stops at none. */
const IN_A_ROW_MS = 4_000

/** It goes on the person as it is, or already is there. */
const FOR_THEM: readonly CopiedResult['answer'][] = ['better', 'with-runes', 'same']

/** Whether the answer leaves something to ask of the other builds. */
function isLeftOver({ missed, kept }: CopiedItemCard, { answer, why }: CopiedResult): boolean {
  if (kept?.is === 'kept' || missed.length > 0 || FOR_THEM.includes(answer)) {
    return false
  }
  // Without the engine no build answers, and without knowing who plays, any of them may be theirs.
  return answer !== 'not-measured' || why === 'character-without-build'
}

type Waiting = {
  readonly card: CopiedItemCard
  readonly stop: AbortController
  readonly since: number
  readonly isInARow: boolean
}

/** Nobody looks at that one any more. */
const leftForLater = (one: Waiting): Waiting => ({ ...one, isInARow: true })

/** Tries what does not serve the one in play in their other builds, one item after the other and the last
 *  copied first: that is the one the person looks at. It only begins after the answer is on the card, and
 *  no answer ever waits for it. */
export function triedInOthers(outside: {
  readonly of: OtherBuilds | undefined
  readonly card: () => CopiedItemCard | null
  readonly show: (card: CopiedItemCard) => void
  /** Its card is no longer there. */
  readonly late: ((card: CopiedItemCard) => void) | undefined
}) {
  let waiting: readonly Waiting[] = []
  let now: Waiting | null = null
  /** The one being tried makes room for a newer one, and is tried again after it. */
  let makeRoom = new AbortController()
  let copiedAt = -Infinity
  let isInARow = false

  function stop(id?: string): void {
    const isIt = ({ card }: Waiting): boolean => id === undefined || card.id === id
    waiting = waiting.filter((one) => !isIt(one))
    if (now && isIt(now)) {
      now.stop.abort()
    }
  }

  function tell(tried: CopiedItemCard, serves: CopiedServes): void {
    const card = outside.card()
    if (card?.id === tried.id) {
      outside.show({ ...card, serves })
    } else {
      outside.late?.({ ...tried, serves })
    }
  }

  async function next(): Promise<void> {
    const [one, ...rest] = waiting
    if (now || !one || !outside.of) {
      return
    }
    waiting = rest
    now = one
    makeRoom = new AbortController()
    const { card, stop: stopped, since, isInARow } = one
    let serves: CopiedServes | null = null
    try {
      const signal = AbortSignal.any([stopped.signal, makeRoom.signal])
      serves = await outside.of.find(card.text, { since, isInARow, signal })
      if (serves && !stopped.signal.aborted) {
        tell(card, serves)
      }
    } catch (error) {
      console.error('[poe2] the item was not tried in another build', error)
    }
    now = null
    if (makeRoom.signal.aborted && !serves && !stopped.signal.aborted) {
      waiting = [...waiting, leftForLater(one)]
        .toSorted((a, b) => b.since - a.since)
        .slice(0, MOST_WAITING)
    }
    void next()
  }

  return {
    stop,
    /** Those it may be tried in; none when the question itself fails. */
    among: async ({ text }: CopiedItemCard): Promise<CopiedItemCard['among']> => {
      const found = await outside.of?.among(text).catch((error: unknown) => {
        console.error('[poe2] the other builds were not read', error)
        return []
      })
      return found && found.length > 0 ? found : undefined
    },
    isLeftOver,
    copied(): void {
      const at = performance.now()
      isInARow = at - copiedAt < IN_A_ROW_MS
      copiedAt = at
    },
    ask(card: CopiedItemCard): void {
      stop(card.id)
      const one = { card, stop: new AbortController(), since: performance.now(), isInARow }
      waiting = [one, ...waiting.map(leftForLater)].slice(0, MOST_WAITING)
      makeRoom.abort()
      void next()
    }
  }
}
