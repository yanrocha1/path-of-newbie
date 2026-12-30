import type { RateOf } from './asked-range'
import type { ItemLines } from './copied-lines'
import type { CopiedWorth } from './copied-worth'
import { defenceShare, speedIn, type DefenceKind, type DefenceShare } from './defence-share'
import { CURRENT_TRADE_LEAGUE } from './trade-link'

type Range = Extract<CopiedWorth, { is: 'range' }>

type Step = { readonly percent: number; readonly divines: number }
/** From each percent of the most energy shield up, the cheapest asked that much. The first of each was chosen on
 *  the ads of 28 and 29/12 and proven on those of 25 and 27; the second, until 28 and proven on 29:
 *  `config/scripts/poe2/defence-share.mjs`. */
export const NEAR_BEST: Readonly<Record<DefenceKind, readonly Step[]>> = {
  body: [
    { percent: 82, divines: 1 },
    { percent: 93, divines: 10 }
  ],
  helmet: [
    { percent: 75, divines: 1 },
    { percent: 81, divines: 2 }
  ],
  gloves: [{ percent: 65, divines: 1 }],
  boots: [
    { percent: 75, divines: 1 },
    { percent: 78, divines: 2 }
  ]
}
/** What was asked is of this league only: in another, this says nothing until it is measured again. */
const MEASURED_IN = 'Conquerors of Wraeclast'
/** The same that the proof of the values takes for too low. */
const TOO_LOW = 0.7
/** The only boots with ads to measure. */
const LEAST_SPEED = 30

/** What the cheapest ones as near their best asked, in divine; null where nobody has seen it: any defence but
 *  energy shield alone among them. `lines` are its own mods. */
export function leastAsked(share: DefenceShare | null, lines: readonly string[]): number | null {
  if (share?.of.join() !== 'es') {
    return null
  }
  // Only boots were measured with a line taken: a body armour with Spirit has to be as good without it.
  const isBoots = share.kind === 'boots'
  if (isBoots && speedIn(lines) < LEAST_SPEED) {
    return null
  }
  const percent = isBoots ? share.percent : share.ofAll
  return NEAR_BEST[share.kind].findLast((step) => percent >= step.percent)?.divines ?? null
}

/** A closed value too low for how good the piece is becomes only from where it goes up. No number changes, and
 *  the two readings of a floor stay as they are. */
export function besideItsBest(
  range: Range,
  item: ItemLines,
  inExalted: RateOf,
  league = CURRENT_TRADE_LEAGUE
): Range {
  const least = item.mirrored ? null : leastAsked(defenceShare(item), item.mods)
  const rate = (coin: string): number => (coin === 'exalted' ? 1 : (inExalted(coin) ?? 0))
  const isLow =
    least !== null &&
    league === MEASURED_IN &&
    !range.atLeast &&
    range.high * rate(range.currency) < least * TOO_LOW * rate('divine')
  if (!isLow) {
    return range
  }
  const { sale: _sale, glut: _glut, atMost: _most, also, ...rest } = range
  return {
    ...rest,
    high: range.low,
    ...(also && { also: also.map((one) => ({ ...one, high: one.low })) }),
    trust: 'low',
    why: 'near-best',
    atLeast: true
  }
}
