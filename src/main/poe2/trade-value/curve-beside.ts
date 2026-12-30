import { inCoins } from '../../../shared/poe2/prices'
import {
  besideItsBest,
  hasMoreThanItsNumber,
  withCurve,
  type Answer,
  type CopiedWorth,
  type Guess
} from '../../../shared/poe2/trade'
import { linesOfItem } from '../../../shared/poe2/trade/copied-lines'
import { atMost } from '../live/live-telling'
import type { KeptAdsDesk } from '../price-curve/kept-ads-desk'

type RateOf = (currency: string) => number | null

type Unanswered = Extract<CopiedWorth, { readonly guess?: Guess }>
const UNANSWERED: readonly CopiedWorth['is'][] = ['looking', 'queued', 'failed', 'wait', 'stopped']
const isUnanswered = (worth: CopiedWorth): worth is Unanswered => UNANSWERED.includes(worth.is)

/** Only while the site said nothing of it. */
export const withGuess = (worth: CopiedWorth, guess: Guess | null): CopiedWorth =>
  guess && isUnanswered(worth) ? { ...worth, guess } : worth

/** A file held by an antivirus or OneDrive takes half a minute: the card does not wait for it. */
const CURVE_WAIT_MS = 400

/** The curve of the ads already read, beside the search. Nothing of it may keep the search from answering. */
export function createCurveBeside(
  desk: Pick<KeptAdsDesk, 'first' | 'together' | 'keep' | 'erase'> | undefined,
  inExalted: RateOf
) {
  let read: unknown[] = []
  const orNull = <T>(asked: Promise<T | null> | undefined): Promise<T | null> =>
    atMost(asked ?? Promise.resolve(null), CURVE_WAIT_MS).catch((error: unknown) => {
      console.error('[poe2] the curve of prices did not answer', error)
      return null
    })
  return {
    /** One answer of the site, whole as it came. */
    seen: (raw: unknown): void => {
      read.push(raw)
    },
    /** Only after the value is told: what was just read must not agree with itself. */
    keepSeen(): void {
      const raws = read
      read = []
      raws.forEach((raw) => void desk?.keep(raw))
    },
    async guess(text: string): Promise<Guess | null> {
      const first = await orNull(desk?.first(text))
      const said =
        first &&
        inCoins(first, { divine: inExalted('divine'), chaos: inExalted('chaos'), exalted: 1 })
      if (!said || first.middle === null || first.high <= 0) {
        return null
      }
      const { low, high, currency } = said
      return { low, high, currency, middle: first.middle * (high / first.high) }
    },
    /** The value beside what the curve says, and then beside how good the piece is by itself. */
    async held(
      text: string,
      worth: CopiedWorth,
      answers: readonly (Answer | null | undefined)[]
    ): Promise<CopiedWorth> {
      if (worth.is !== 'range') {
        return worth
      }
      const item = linesOfItem(text)
      const beside = async (): Promise<typeof worth> => {
        if (worth.ofBase || worth.ofPart) {
          return worth
        }
        const listed = answers.flatMap((one) => one?.listed ?? [])
        const said = await orNull(desk?.together(text, worth, listed))
        return withCurve(worth, said, inExalted, item !== null && hasMoreThanItsNumber(item))
      }
      const held = await beside()
      return item ? besideItsBest(held, item, inExalted) : held
    },
    erase: async (): Promise<void> => {
      read = []
      await desk?.erase()
    }
  }
}
