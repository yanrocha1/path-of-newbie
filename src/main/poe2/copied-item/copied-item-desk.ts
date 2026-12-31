import type { Poe2Build } from '../../../shared/poe2/build'
import {
  headOfItem,
  isItemText,
  isPortugueseItem,
  itemAlone,
  type CopiedHead,
  type CopiedItemCard,
  type CopiedKept,
  type ItemInEnglish
} from '../../../shared/poe2/copied-item'
import type { ItemPrice } from '../../../shared/poe2/prices'
import type { OtherBuilds } from '../live/other-builds'
import type { Righted } from '../live/worn-places'
import { askingWorth, type AdjustedOf, type CloserOf, type WorthOf } from './asking-worth'
import type { Standing } from './copied-list-desk'
import { NOTHING, type JudgedCopy } from './copied-result'
import { firstCard, type ToWhole } from './first-card'
import { judgedWhole } from './judged-whole'
import { moreAbout, type MoreAbout } from './more-about'
import { sayingPaid, type PaidFor } from './paid-known'
import { resultOfCopy, type FoundOfCopy } from './result-of-copy'
import { isWornStill, saidInPlace } from './said-in-place'
import { sayingSoon } from './soon-known'
import { triedInOthers } from './tried-in-others'

/** How long until an item left without its numbers for want of memory is measured again. */
const MEMORY_AGAIN_MS = 10_000

/** The one item copied last: a new copy stops the one before, and another build measures it again. */
export function createCopiedItemDesk(
  outside: ToWhole & {
    /** `head`: null when the item says nothing of who is in play. */
    readonly judge: (
      text: string,
      signal: AbortSignal,
      head: CopiedHead | null
    ) => Promise<JudgedCopy>
    readonly build: () => Promise<Poe2Build | null>
    /** An item of a game in Portuguese, as the game in English writes it. */
    readonly inEnglish: (text: string) => Promise<ItemInEnglish>
    readonly priceOf?: (name: string, base: string) => ItemPrice | null
    /** Of what comes in piles, by its text in English. */
    readonly priceOfStack?: (text: string) => ItemPrice | null
    readonly worthOf?: WorthOf
    readonly closerOf?: CloserOf
    readonly adjustedOf?: AdjustedOf
    /** What the person paid for it, when the app knows. */
    readonly paidFor?: PaidFor
    /** Whether what any item is worth is looked for. */
    readonly asksWorth?: () => boolean
    /** Keeps the item as worn. `compared`: the place the card spoke of. */
    readonly wear?: (text: string, head: CopiedHead, compared: string | null) => Promise<CopiedKept>
    /** The person never used the gesture that keeps it. */
    readonly teaches?: () => boolean
    /** What is sure of an item that takes long to measure. */
    readonly soon?: (text: string, head: CopiedHead) => Promise<CopiedItemCard['soon'] | null>
    readonly others?: OtherBuilds | undefined
    /** Of what nobody wears. */
    readonly more?: MoreAbout
    /** It serves another build, and its card is no longer there. */
    readonly servesLate?: (card: CopiedItemCard) => void
    /** A piece copied in the game, before it is measured. Never what nobody wears. */
    readonly taken?: (card: CopiedItemCard) => void
    /** What the numbers said of it, and for whom. */
    readonly measured?: (id: string, found: FoundOfCopy, standing: Standing | undefined) => void
    readonly changed: () => void
  }
) {
  let card: CopiedItemCard | null = null
  let phaseKey: string | null = null
  /** The stage on the screens, for when no character says another. */
  let shownPhase: string | null = null
  let work: AbortController | null = null
  /** Grows with each copy, so an earlier one still being read is let go. */
  let copies = 0
  let askHeld: (() => void) | null = null
  /** The text copied last, and when its card is there. */
  let last: { readonly text: string; readonly ready: Promise<unknown> } | null = null
  /** The game wrote whether the character of that moment can use the item: later, another may be in
   *  play. */
  let tellsWho = false
  /** The last one heard of. */
  let played: string | null | undefined

  const show = (next: CopiedItemCard | null): void => {
    card = next
    outside.changed()
  }

  async function resultOf(
    card: CopiedItemCard,
    signal: AbortSignal
  ): Promise<FoundOfCopy & Pick<JudgedCopy, 'standing'>> {
    try {
      const about = tellsWho ? card.head : null
      const judged = await judgedWhole(() => outside.judge(card.text, signal, about), signal)
      const build = judged.build ?? (await outside.build())
      const found = resultOfCopy(judged, card, { build, shownPhase })
      // Only here does the stage on the screen make a difference: it says where the person is going.
      if (
        !signal.aborted &&
        found.result.answer === 'alone' &&
        found.result.of?.is !== 'character'
      ) {
        phaseKey = shownPhase ?? ''
      }
      return { ...found, ...(judged.standing && { standing: judged.standing }) }
    } catch (error) {
      console.error('[poe2] the copied item was not measured', error)
      return {
        result: { ...NOTHING, answer: 'not-measured', why: 'engine-error' },
        judgement: null
      }
    }
  }

  const others = triedInOthers({
    of: outside.others,
    card: () => card,
    show,
    late: outside.servesLate
  })

  function measure(again: CopiedItemCard): void {
    const { kept: _undone, soon: _before, among: _tried, serves: _served, ...one } = again
    others.stop(one.id)
    work?.abort()
    const { signal } = (work = new AbortController())
    phaseKey = null
    if (one.about) {
      // No build changes what it does; only where a gem goes is of the build.
      show(one)
      more.gem(one, signal)
      return
    }
    show({ ...one, result: null })
    saySoon(one, signal)
    void tell(one, signal)
  }

  /** Short of memory, the card says so and stays; the item is measured again until there is room. */
  async function tell(one: CopiedItemCard, signal: AbortSignal): Promise<void> {
    // Read meanwhile: the line about another build has its room when the answer comes.
    const reading = others.among(one)
    const { standing, ...found } = await resultOf(one, signal)
    const { result } = found
    const among = others.isLeftOver(one, result) ? await reading : undefined
    if (signal.aborted) {
      return
    }
    tellsWho &&= result.why === 'which-character'
    outside.measured?.(one.id, found, standing)
    const isShort = result.why === 'low-memory'
    if (!isShort || card?.result?.why !== 'low-memory') {
      const { soon: _known, ...now } = card?.id === one.id ? card : one
      const next = { ...now, result, ...(among && { among }) }
      show(next)
      if (among) {
        others.ask(next)
      }
    }
    if (isShort) {
      const again = setTimeout(() => void tell(one, signal), MEMORY_AGAIN_MS)
      signal.addEventListener('abort', () => clearTimeout(again), { once: true })
    }
  }

  const sayPaid = sayingPaid({ of: outside.paidFor, card: () => card, show })
  const saySoon = sayingSoon({ of: outside.soon, card: () => card, show })
  const more = moreAbout({ of: outside.more, card: () => card, show })
  const worth = askingWorth({
    of: outside.worthOf,
    closer: outside.closerOf,
    adjusted: outside.adjustedOf,
    card: () => card,
    show
  })

  /** What was asked of the other builds goes on: closing the card says nothing of it. */
  function close(): void {
    work?.abort()
    work = null
    worth.stop()
    copies += 1
    last = askHeld = null
    if (card) {
      show(null)
    }
  }

  function clear(): void {
    others.stop()
    close()
  }

  /** Anything that is not an item is let go here, without a trace. Out of the game the text is of
   *  anybody's item: it tells nothing of who is in play, and the trade site is not asked. */
  function take(text: string, isFromGame = true): void {
    if (!isItemText(text)) {
      return
    }
    const mine = (copies += 1)
    others.copied()
    const start = (english: ItemInEnglish, said: CopiedHead): void => {
      const of = { alone, english, said, isFromGame }
      const next = firstCard(outside, of)
      askHeld = () => worth.askHeld(next.id, firstCard(outside, of).asksWorth)
      tellsWho = isFromGame && !next.about
      if (isFromGame && !next.about) {
        outside.taken?.(next)
      }
      measure(next)
      if (!next.about) {
        sayPaid(next)
      }
      more.story(next, () => firstCard(outside, { ...of, showsStory: true }))
      if (next.whole) {
        worth.begin(next, outside.isUnsought?.() === true)
      } else if (isFromGame && (!next.about || next.asksWorth)) {
        worth.ask(next)
      } else {
        worth.stop()
      }
    }
    const alone = itemAlone(text)
    if (!isPortugueseItem(alone)) {
      start({ text: alone, missed: [] }, headOfItem(text))
      last = { text, ready: Promise.resolve() }
      return
    }
    const said = headOfItem(text)
    const ready = outside
      .inEnglish(alone)
      .then((english) => {
        // Another copy came meanwhile, or the person no longer wants any.
        if (mine === copies) {
          const { name, base, unusable } = said
          start(english, { ...headOfItem(english.text), unusable, said: { name, base } })
        }
      })
      .catch((error: unknown) => console.error('[poe2] the copied item was not read', error))
    last = { text, ready }
  }

  /** The same item copied twice in a row: the person wears it. */
  async function wearing(text: string): Promise<void> {
    if (!isItemText(text) || !outside.wear) {
      return
    }
    if (last?.text !== text) {
      take(text)
    }
    const mine = copies
    await last?.ready
    const one = card
    // What nobody wears, copied twice, is only copied.
    if (mine !== copies || !one || one.about) {
      return
    }
    const { result } = one
    const compared = result?.against === 'mine' ? (result.place?.slot ?? null) : null
    const kept = await outside
      .wear(one.text, one.head, compared)
      .catch((error: NodeJS.ErrnoException): CopiedKept => {
        console.error('[poe2] the copied item was not kept', error.code)
        return { is: 'not-kept', why: 'failed' }
      })
    if (mine !== copies || card?.id !== one.id) {
      return
    }
    if (kept.is === 'not-kept') {
      show({ ...card, kept })
      return
    }
    work?.abort()
    others.stop(one.id)
    phaseKey = null
    const { teach: _known, soon: _soon, among: _tried, serves: _served, ...rest } = card
    const place = { slot: kept.slot, out: null, skill: null }
    const of = card.result?.of ?? null
    show({
      ...rest,
      kept,
      result: { ...NOTHING, of, answer: 'same', why: null, place, against: 'mine' }
    })
  }

  return {
    card: (): CopiedItemCard | null => card,
    take,
    wearing,
    /** The person no longer wants the trade site asked. */
    forgetWorth: worth.forget,
    askHeld: () => askHeld?.(),
    checkCloser: (id: string) => worth.check(id),
    adjust: (id: string, choice: unknown) => worth.adjust(id, choice),
    /** The person opened the whole search of the item copied last. */
    wholeOf: (id: string) => void worth.whole(id),
    dropAdjusted: worth.dropAdjusted,
    /** What was said is of the build that was there. */
    buildChanged(hasBuild: boolean): void {
      if (card && hasBuild) {
        measure(card)
      } else {
        clear()
      }
    },
    /** Another character is in play, or the one there was is now known to be of another build. */
    playedChanged(character: string | null = null): void {
      const isOther = character !== played
      played = character
      // It was just kept for that very one.
      const isSame = card?.kept?.is === 'kept' && card.kept.character === character
      if (card && !isSame) {
        tellsWho &&= card.result === null
        // Nor does what it wrote of one of them say anything of another.
        const { head } = card
        measure(isOther ? { ...card, head: { ...head, unusable: false } } : card)
      }
    },
    /** The person looks at another stage of the build. */
    phaseShown(key: string): void {
      shownPhase = key
      if (card && phaseKey !== null && phaseKey !== key) {
        measure(card)
      }
    },
    /** The person kept other pieces. Putting on the very item of the card changes nothing in it. */
    piecesChanged(texts: readonly string[], ...righted: readonly Righted[]): void {
      const now = card
      const next = now && righted.map((one) => saidInPlace(now, one)).find(Boolean)
      if (next) {
        show(next)
      } else if (card && !isWornStill(card, texts)) {
        measure(card)
      }
    },
    dismiss(id: string): void {
      if (card?.id === id) {
        close()
      }
    },
    /** The person had all of it forgotten. */
    stopOthers: (): void => others.stop(),
    clear
  }
}
