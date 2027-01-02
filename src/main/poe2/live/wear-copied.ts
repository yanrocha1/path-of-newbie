import { headOfItem, isUnidentified, type CopiedKept } from '../../../shared/poe2/copied-item'
import { kindsIn, placesFor, type LiveState } from '../../../shared/poe2/live'
import { settleWho } from './judge-copied'
import type { LiveDesk } from './live-desk-type'
import type { LiveForCopied } from './live-for-copied'
import { socketsOf } from './own-jewels'
import type { ownPieces } from './own-pieces'
import type { Played } from './played'

/** Who it was kept for, when the app knows of more than one. */
function nameOf(
  { characters, className, character }: LiveState,
  id: string | null
): Pick<Extract<CopiedKept, { is: 'kept' }>, 'of'> {
  const others = characters.filter((one) => one.id !== id)
  if (id === null || others.length === 0 || !className) {
    return {}
  }
  const isAlike = others.some((one) => one.className === className)
  return { of: { className, level: isAlike ? (character?.level ?? null) : null } }
}

/** Copied twice: the item is kept for whoever is in play, and for nobody while that is not known. */
export function wearCopied(of: {
  readonly desk: LiveDesk
  readonly pieces: Pick<ReturnType<typeof ownPieces>, 'wearWhereFits' | 'wearInSocket' | 'whose'>
  readonly whoNow: () => string | null
  readonly told: () => Promise<unknown>
  readonly played: () => Promise<Played>
}): LiveForCopied['wear'] {
  const { desk, pieces, whoNow, told, played } = of
  return async (text, head, compared, isAllRead) => {
    if (isUnidentified(text)) {
      return { is: 'not-kept', why: 'unidentified' }
    }
    const isJewel = headOfItem(text).kind === 'jewel'
    if (!isJewel && placesFor(headOfItem(text).kind).length === 0) {
      return { is: 'not-kept', why: 'no-place' }
    }
    const isKnown = await settleWho(desk, text, head)
    // Who is in play at the copy: the game may tell of another while the rest is read.
    const [character, owner, state] = [whoNow(), pieces.whose(), desk.state()]
    if (isJewel && isKnown && owner !== null) {
      const sockets = socketsOf(desk.own())
      const put = await pieces.wearInSocket(text, sockets, isAllRead, owner)
      if (put === null || typeof put === 'string') {
        return { is: 'not-kept', why: put ?? 'no-socket' }
      }
      if (!put.already) {
        await told()
      }
      return { is: 'kept', ...put, character, ...nameOf(state, character) }
    }
    const build = (await played()).saved?.build
    const isSame = character === whoNow()
    const goal = isSame && build ? kindsIn(build, state.character?.level ?? null) : {}
    const worn =
      isKnown && owner !== null ? await pieces.wearWhereFits(text, compared, goal, owner) : null
    if (!worn) {
      return { is: 'not-kept', why: 'which-character' }
    }
    if (!worn.already) {
      await told()
    }
    return { is: 'kept', ...worn, character, ...nameOf(state, character) }
  }
}
