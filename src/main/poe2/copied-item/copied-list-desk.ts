import { randomUUID } from 'node:crypto'
import type { Poe2Build } from '../../../shared/poe2/build'
import {
  NO_COPIES,
  orderCopies,
  sameItem,
  type CopiedItemCard,
  type CopiedListState,
  type CopiedWhose
} from '../../../shared/poe2/copied-item'
import type { JudgedCopy } from './copied-result'
import { judgedWhole } from './judged-whole'
import { resultOfCopy, type FoundOfCopy } from './result-of-copy'

export const MOST_COPIES = 60
/** Of this many builds, or pieces worn, what was measured is kept: going back measures nothing. */
const MOST_STANDINGS = 6
/** How long until it is tried again when there was no memory for it. */
const MEMORY_AGAIN_MS = 10_000

/** Who is in play, as they are now. */
export type Standing = {
  /** Changes with whatever changes a number: the build, its stage and main skill, the level, the points
   *  and the pieces worn. Null while there is nobody to measure for. */
  readonly key: string | null
  /** The character. Null while the app knows of none. */
  readonly owner: string | null
  readonly level: number | null
}
export type StandingNow = Standing & { readonly why: CopiedWhose | null }

type Copy = Pick<CopiedItemCard, 'id' | 'head' | 'text' | 'missed' | 'price' | 'worth'> & {
  readonly owner: string | null
  /** Theirs when it was copied: what the game wrote of not being able to use it is of that level. */
  readonly level: number | null
  readonly found: ReadonlyMap<string, FoundOfCopy>
}

/** What the person copied in the game since the app opened, never written to the disk. Each one is
 *  measured once for each standing of the person, one at a time, and only while somebody looks. */
export function createCopiedList(outside: {
  readonly stand: () => Promise<StandingNow>
  /** What can wait: a copied item and the screens go first. */
  readonly judge: (text: string, signal: AbortSignal) => Promise<JudgedCopy>
  readonly build: () => Promise<Poe2Build | null>
  /** A value already looked for. Nothing is ever looked for because of the list. */
  readonly valueOf: (text: string) => Pick<CopiedItemCard, 'price' | 'worth'> | null
  /** Its own card is measuring it now. */
  readonly isBusy: (id: string) => boolean
  readonly changed: () => void
}) {
  let copies: readonly Copy[] = []
  let now: StandingNow = { key: null, owner: null, level: null, why: null }
  let isOpen = false
  /** How many questions of the AI wait for the order. */
  let asked = 0
  let asking: AbortController | null = null
  let running: Promise<void> | null = null
  let again: NodeJS.Timeout | undefined
  let looks = 0

  const isWanted = (): boolean => isOpen || asked > 0
  const mine = (): readonly Copy[] => copies.filter(({ owner }) => owner === now.owner)
  const foundOf = ({ found }: Copy): FoundOfCopy | null =>
    now.key === null ? null : (found.get(now.key) ?? null)
  const change = (id: string, next: (copy: Copy) => Copy): void => {
    copies = copies.map((copy) => (copy.id === id ? next(copy) : copy))
  }

  function state(): CopiedListState {
    if (copies.length === 0) {
      return NO_COPIES
    }
    const items = orderCopies(
      mine().map((copy) => {
        const { id, head, text, missed, price, worth } = copy
        const known = price?.is === 'price' || worth ? { price, worth } : outside.valueOf(text)
        return {
          id,
          head,
          text,
          missed,
          ...(known?.price?.is === 'price' && { price: known.price }),
          ...(known?.worth?.is === 'range' && { worth: known.worth }),
          found: foundOf(copy)
        }
      })
    )
    return { items, waiting: items.filter(({ group }) => group === 'waiting').length, why: now.why }
  }

  /** Who is in play now. What was being measured for somebody else stops. False when a later look is
   *  still to say it. */
  async function look(): Promise<boolean> {
    const mineLook = (looks += 1)
    const next = await outside.stand()
    if (mineLook !== looks) {
      return false
    }
    const before = JSON.stringify([now, copies.map(({ owner }) => owner)])
    if (next.key !== now.key) {
      asking?.abort()
    }
    now = next
    if (now.owner !== null && copies.some(({ owner }) => owner === null)) {
      // Copied before the app knew of any character: they are of the first one it hears of.
      copies = onceEach(
        copies.map((copy) =>
          copy.owner === null ? { ...copy, owner: now.owner, level: copy.level ?? now.level } : copy
        )
      )
    }
    if (JSON.stringify([now, copies.map(({ owner }) => owner)]) !== before) {
      outside.changed()
    }
    return true
  }
  const lookAgain = (): void => {
    look()
      .then(run)
      .catch((error: NodeJS.ErrnoException) =>
        console.error('[poe2] who plays was not known for the copied items', error.code)
      )
  }

  function keep(id: string, key: string, found: FoundOfCopy): void {
    change(id, (copy) => {
      const others = [...copy.found].filter(([one]) => one !== key).slice(1 - MOST_STANDINGS)
      return { ...copy, found: new Map([...others, [key, found]]) }
    })
  }

  const next = (): Copy | undefined =>
    now.key === null || now.why
      ? undefined
      : mine().find((copy) => !foundOf(copy) && !outside.isBusy(copy.id))

  async function work(): Promise<void> {
    for (let copy = next(); copy && isWanted(); copy = next()) {
      const { id, text, head, missed, level: then } = copy
      const { signal } = (asking = new AbortController())
      const from = now.key
      const before = looks
      const judged = await judgedWhole(() => outside.judge(text, signal), signal).catch(
        (error: unknown): JudgedCopy => {
          console.error('[poe2] an item of the list was not measured', error)
          return { reading: { status: 'not-calculated', reason: 'engine-error' } }
        }
      )
      if (signal.aborted) {
        continue
      }
      if (judged.why) {
        now = { ...now, why: judged.why }
        outside.changed()
        return
      }
      const isMoved = judged.standing !== undefined && judged.standing.key !== now.key
      // Gone and back while it was measured is not standing still.
      const isSure = !isMoved || (looks === before && (await look()))
      const level = judged.level ?? null
      const unusable = head.unusable && (level === null || level === then)
      const found = resultOfCopy(
        judged,
        { text, head: { ...head, unusable }, missed },
        { build: judged.build ?? (await outside.build()), shownPhase: null }
      )
      if (found.result.why === 'low-memory') {
        again = setTimeout(run, MEMORY_AGAIN_MS)
        again.unref()
        return
      }
      const { key } = judged.standing ?? now
      if (key !== null) {
        keep(id, key, found)
      }
      // Measured for somebody else, and nobody moved: never the same one for ever.
      if (isSure && from !== null && from === now.key && key !== from) {
        keep(id, from, { ...found, result: { ...found.result, ...NOT_NOW } })
      }
      outside.changed()
    }
  }

  function run(): void {
    if (running || !isWanted()) {
      return
    }
    clearTimeout(again)
    running = work()
      .catch((error: unknown) => console.error('[poe2] the copied items were not ordered', error))
      .finally(() => (running = null))
  }

  function rest(): void {
    if (!isWanted()) {
      clearTimeout(again)
      asking?.abort()
    }
  }

  /** What failed is tried again when the person comes back to the list. */
  function forgetFailures(): void {
    copies = copies.map((copy) => ({
      ...copy,
      found: new Map([...copy.found].filter(([, { result }]) => result.answer !== 'not-measured'))
    }))
  }

  return {
    state,
    /** Something copied in the game. What nobody wears has a card of its own, and no place here. */
    taken({ id, head, text, missed, price, about }: CopiedItemCard): void {
      if (about) {
        return
      }
      const before = copies.find((copy) => sameItem(copy.text, text) && copy.owner === now.owner)
      const copy: Copy = {
        id,
        head,
        text,
        missed,
        price: price ?? before?.price,
        worth: before?.worth,
        owner: now.owner,
        level: now.level,
        found: before?.found ?? new Map()
      }
      copies = [copy, ...copies.filter((one) => one !== before)].slice(0, MOST_COPIES)
      outside.changed()
      lookAgain()
    },
    /** Its card was measured, so the list has nothing to measure. */
    measured(id: string, found: FoundOfCopy, standing: Standing | undefined): void {
      if (standing?.key && found.result.answer !== 'not-measured') {
        // The item itself may have told which character is in play.
        const { owner, level } = standing
        copies = onceEach(
          copies.flatMap((copy): readonly Copy[] => {
            if (copy.id !== id || (copy.owner === owner && copy.found.size > 0)) {
              return [copy]
            }
            const theirs = { ...copy, owner, level: level ?? copy.level }
            // Measured before for the other one, who copied it too.
            return copy.found.size > 0 && copy.owner !== null
              ? [
                  { ...theirs, found: new Map() },
                  { ...copy, id: randomUUID() }
                ]
              : [theirs]
          })
        )
        keep(id, standing.key, found)
        outside.changed()
      }
      lookAgain()
    },
    /** What the card knows of its value. */
    noted(card: CopiedItemCard | null): void {
      const copy = card && copies.find(({ id }) => id === card.id)
      const worth = card?.worth?.is === 'range' ? card.worth : copy?.worth
      const price = card?.price ?? copy?.price
      if (copy && (worth !== copy.worth || price !== copy.price)) {
        change(copy.id, (one) => ({ ...one, worth, price }))
        outside.changed()
      }
      run()
    },
    /** The build, the pieces, the level or the character may be another. */
    standingChanged: (): void => {
      if (copies.length > 0) {
        lookAgain()
      }
    },
    watch(open: boolean): void {
      if (open && !isOpen) {
        forgetFailures()
      }
      isOpen = open
      rest()
      if (open) {
        lookAgain()
      }
    },
    /** The order for the AI, with what could be measured until it must answer. */
    async ordered(signal: AbortSignal): Promise<CopiedListState> {
      asked += 1
      try {
        await look()
        run()
        const ended = new Promise<void>((done) => {
          signal.addEventListener('abort', () => done(), { once: true })
        })
        while (running && !signal.aborted) {
          await Promise.race([running, ended])
        }
        return state()
      } finally {
        asked -= 1
        rest()
      }
    },
    drop(id: string): void {
      if (copies.some((copy) => copy.id === id)) {
        copies = copies.filter((copy) => copy.id !== id)
        outside.changed()
      }
    },
    /** Of the character in play: what another one has stays. */
    restart(): void {
      copies = copies.filter(({ owner }) => owner !== now.owner)
      asking?.abort()
      outside.changed()
    },
    clear(): void {
      const had = copies.length > 0
      copies = []
      asking?.abort()
      if (had) {
        outside.changed()
      }
    }
  }
}

/** One of each item for each character: the last copied, with what the earlier one had. */
const onceEach = (copies: readonly Copy[]): readonly Copy[] =>
  copies.reduce<readonly Copy[]>((all, copy) => {
    const isSame = (one: Copy): boolean => one.owner === copy.owner && sameItem(one.text, copy.text)
    return all.some(isSame)
      ? all.map((one) =>
          isSame(one)
            ? {
                ...one,
                price: one.price ?? copy.price,
                worth: one.worth ?? copy.worth,
                found: new Map([...copy.found, ...one.found])
              }
            : one
        )
      : [...all, copy]
  }, [])

const NOT_NOW = { answer: 'not-measured', why: 'build-changed' } as const
