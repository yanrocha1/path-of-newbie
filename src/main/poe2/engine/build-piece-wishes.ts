import type { Poe2Need, Poe2PieceWishes, Poe2PieceWishesRequest } from '../../../shared/poe2/engine'
import type { Poe2UpgradeMends } from '../../../shared/poe2/engine/upgrade-values'
import { pieceWishes, type WishTried } from '../../../shared/poe2/upgrades'
import type { WithoutLine } from '../../../shared/poe2/upgrades/line-roles'
import { buildCheckUp } from './pob-engine-check-up'
import { amounts, mendsOf } from './pob-engine-plan-values'
import { rawParts, skillSaid, type SendToEngine } from './pob-engine-readings'
import { asList, asRec, normalizeChange, numOrNull } from './pob-engine-upgrade-values'

/** Something the person will be short of, and by how much. */
export type ShortOf = { readonly what: Poe2Need; readonly short: number }

const usualOf = (result: Record<string, unknown>): Pick<WithoutLine, 'value' | 'usual'> => {
  const { line, value } = asRec(result.usual)
  const [today, usual] = [numOrNull(result.value), numOrNull(value)]
  return typeof line === 'string' && today !== null && usual !== null
    ? { value: today, usual: { line, value: usual } }
    : {}
}

/** What to look for in the piece worn in one place. Null when the engine cannot measure the
 *  build. With `shortOf`, only what gives that. */
export async function findPieceWishes(
  send: SendToEngine,
  { slot, level }: Poe2PieceWishesRequest,
  shortOf: ShortOf | null = null
): Promise<Poe2PieceWishes | null> {
  const only = shortOf && { only: shortOf.what }
  const parts = await rawParts((cursor) =>
    send({ op: 'pieceWishes', params: { slot, level, cursor, ...only } })
  )
  const first = asRec(parts[0])
  if (first.supported !== true) {
    return { status: 'not-measured', wishes: [] }
  }
  if (first.unique === true) {
    return { status: 'unique', wishes: [] }
  }
  const checked = shortOf ? { findings: [] } : await buildCheckUp(send)
  if (!checked) {
    return null
  }
  const results = parts.flatMap((part) => asList(asRec(part).results)).filter(({ holds }) => holds)
  const room = asRec(first.room)
  const before = amounts(first.before)
  const mended = (after: unknown, mends: unknown): Poe2UpgradeMends => {
    if (!shortOf) {
      return mendsOf(asRec(mends))
    }
    // The engine names what is spare of each: `+int`.
    const { what, short } = shortOf
    const gives =
      (amounts(after)[`+${what}`] ?? before[`+${what}`] ?? 0) - (before[`+${what}`] ?? 0)
    return gives >= 1 ? { [what]: { was: short, left: Math.max(0, short - gives) } } : {}
  }
  return pieceWishes(
    {
      before,
      minion: first.minion === true,
      skill: skillSaid(first),
      room: { prefix: numOrNull(room.prefix) ?? 0, suffix: numOrNull(room.suffix) ?? 0 },
      // The piece without one of its lines comes with no mod to put there.
      seen: results.flatMap(({ key, gone, after }) =>
        key === undefined && Object.keys(amounts(after)).length > 0 ? [String(gone)] : []
      ),
      ...(shortOf === null && {
        without: results.flatMap((result) =>
          result.key === undefined && typeof result.gone === 'string'
            ? [
                {
                  ...normalizeChange(result),
                  line: result.gone,
                  after: amounts(result.after),
                  ...usualOf(result)
                }
              ]
            : []
        )
      }),
      tried: results.flatMap((result): WishTried[] =>
        typeof result.key === 'string'
          ? [
              {
                ...normalizeChange(result),
                key: result.key,
                side: result.affix === 'prefix' ? 'prefix' : 'suffix',
                lines: Array.isArray(result.lines) ? result.lines.map(String) : [],
                gone: typeof result.gone === 'string' ? result.gone : null,
                better: result.better === true,
                mends: mended(result.after, result.mends),
                after: amounts(result.after)
              }
            ]
          : []
      )
    },
    checked.findings
  )
}
