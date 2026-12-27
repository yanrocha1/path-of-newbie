import { judgeForPlayed } from './judge-copied'
import type { LiveDesk } from './live-desk-type'
import type { LiveForCopied } from './live-for-copied'
import { mayTellAi } from './live-telling'
import { ownCopiedInTurns, type OwnForCopied } from './own-copied'
import type { Played } from './played'
import { standingOf } from './standing'

type ForList = NonNullable<LiveForCopied['list']>

/** Who is in play, for the list of what they copied. */
export function listForCopied(
  of: {
    readonly desk: Pick<LiveDesk, 'state' | 'look' | 'answer'>
    readonly service: Parameters<typeof ownCopiedInTurns>[0]
    readonly played: () => Promise<Played>
    readonly own: (played: Played) => Promise<OwnForCopied | null>
  },
  /** Whatever tells that something of them may be another. */
  tellers: readonly { readonly add: (listener: () => void) => unknown }[]
): ForList {
  const { desk, service, played, own } = of
  const judge = judgeForPlayed({ desk, played, own, measure: ownCopiedInTurns(service) })
  return {
    onStanding: (listener) => tellers.forEach((heard) => heard.add(listener)),
    judge: (text, signal) => judge(text, signal, null),
    mayTellAi: () => mayTellAi(desk.state()),
    stand: async () => {
      const now = await played()
      const { who } = now
      const why =
        who.is === 'no-build'
          ? 'character-without-build'
          : who.is === 'which-build' || who.is === 'which-character'
            ? who.is
            : null
      return { ...standingOf(now, why ? null : await own(now)), why }
    }
  }
}
