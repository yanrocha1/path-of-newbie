import { headOfItem, type CopiedHead } from '../../../shared/poe2/copied-item'
import { sameOne } from '../../../shared/poe2/copied-item/same-one'
import { leftAt } from '../../../shared/poe2/leveling/person-rewards'
import type { LiveState } from '../../../shared/poe2/live'
import type { JudgedCopy } from '../copied-item/copied-result'
import type { LiveDesk } from './live-desk-type'
import type { OwnCopied, OwnForCopied } from './own-copied'
import { answerFor, playedKey, type Played } from './played'
import { standingOf } from './standing'

export type LiveJudged = Omit<JudgedCopy, 'reading' | 'mine'> & Partial<OwnCopied>

type Known = {
  readonly desk: Pick<LiveDesk, 'state' | 'look' | 'answer'>
  readonly played: () => Promise<Played>
  /** What is known of the character, with the text of its build when another one is on the screens. */
  readonly own: (played: Played) => Promise<OwnForCopied | null>
  readonly measure: (
    text: string,
    signal: AbortSignal,
    own: OwnForCopied | null
  ) => Promise<OwnCopied | null>
}

/** The level the item asks for, when the game says that the character has it. */
export function levelMet(text: string, { unusable }: Pick<CopiedHead, 'unusable'>): number | null {
  const [, level, unmet] = /^(?:Requires: .*?Level|Level:) (\d{1,3})( \(unmet\))?/m.exec(text) ?? []
  return level && !unmet && !unusable ? Number(level) : null
}

/** The only one of their characters that can use what the one shown is too low for: the game tells of a
 *  change of character only with the next level or point. */
export function whoCanUse(
  { characters, character, isSaid }: LiveState,
  asks: number | null
): 'shown' | 'unknown' | { readonly id: string } {
  const [shown, ...others] = characters
  // Said by the person, it levelled where the app did not see it.
  if (
    !character ||
    !shown ||
    isSaid ||
    asks === null ||
    shown.level === null ||
    shown.level >= asks
  ) {
    return 'shown'
  }
  const able = others.filter(({ level }) => level !== null && level >= asks)
  return able.length === 1 ? { id: able[0]!.id } : 'unknown'
}

/** Looks at who is in play, by the item too: without its head, it says nothing of that. False when that
 *  cannot be told. */
export async function settleWho(
  desk: Known['desk'],
  text: string,
  head: Pick<CopiedHead, 'unusable'> | null
): Promise<boolean> {
  await desk.look(true)
  const asks = head && levelMet(text, head)
  const able = whoCanUse(desk.state(), asks)
  if (typeof able === 'object') {
    await desk.answer({ question: null, option: able.id })
  }
  return able !== 'unknown' && whoCanUse(desk.state(), asks) === 'shown'
}

/** Measures a copied item for the character in play, with the build of that character. Another build
 *  never answers for it. */
export function judgeForPlayed({ desk, played, own, measure }: Known) {
  return async (
    text: string,
    signal: AbortSignal,
    head: CopiedHead | null
  ): Promise<LiveJudged> => {
    const isKnown = await settleWho(desk, text, head)
    const now = await played()
    const { who, saved } = now
    const build = saved?.build ?? null
    const about = { of: answerFor(now, build), build }
    if (!isKnown) {
      return { ...about, of: null, why: 'which-character' }
    }
    if (who.is === 'which-character' || who.is === 'which-build') {
      return { ...about, why: who.is }
    }
    if (who.is === 'no-build') {
      return { ...about, why: 'character-without-build' }
    }
    const has = await own(now)
    const standing = standingOf(now, has)
    const worn = has?.pieces.find((piece) => sameOne(piece.text, text))
    if (worn) {
      return { ...about, standing, worn: worn.slot }
    }
    const found = await measure(text, signal, has)
    const kept = has?.pieces.map(({ slot, text: raw }) => {
      const { name, base, kind } = headOfItem(raw)
      return { slot, name: [name, base].filter(Boolean).join(', '), kind }
    })
    // Its numbers are of whoever was there when it began.
    return playedKey(await played()) === playedKey(now)
      ? {
          ...about,
          standing,
          kept,
          level: has?.level ?? null,
          itemSetId: has?.itemSetId ?? null,
          lent: has?.lent === true,
          ...(has?.rewards && { rewardsLeft: leftAt(has.rewards, has.level) }),
          ...found
        }
      : { ...about, reading: { status: 'not-calculated', reason: 'build-changed' } }
  }
}
