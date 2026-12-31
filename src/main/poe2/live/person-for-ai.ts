import { onBody, type WornPiece } from '../../../shared/poe2/live'
import type { PersonNow } from '../build-tools/choose-build'
import type { LiveDesk } from './live-desk-type'
import { atMost, LOOK_WAIT_MS, mayTellAi } from './live-telling'
import { stageOf } from './own-of-played'
import type { Played } from './played'
import { rewardsKnown, type RewardsOf } from './rewards-known'

/** The person as the app knows them, for the AI's tools. The same leave as for the messages: with the
 *  AI not told, it gets nothing here either. */
export const personForAi =
  (of: {
    readonly desk: Pick<LiveDesk, 'state' | 'look' | 'own'>
    readonly played: () => Promise<Played>
    readonly pieces: () => Promise<readonly WornPiece[]>
    readonly rewardsOf?: RewardsOf
  }) =>
  async (): Promise<PersonNow> => {
    const { desk, played, pieces, rewardsOf = rewardsKnown(desk.state) } = of
    if (!desk.state().on) {
      return 'not-followed'
    }
    if (!mayTellAi(desk.state())) {
      return 'not-allowed'
    }
    await atMost(desk.look(true), LOOK_WAIT_MS).catch(() => null)
    const { kept, saved, who, rival } = await played()
    const rewards = await rewardsOf({ kept, who, rival })
    // Last, so that they are of the same character as the level and the points.
    const worn = await pieces()
    const own = desk.own()
    // They may have turned it off meanwhile.
    if (!mayTellAi(desk.state())) {
      return 'not-allowed'
    }
    if (!own || !kept || !saved?.xml) {
      return 'not-known'
    }
    return onBody(worn).length === 0
      ? 'no-pieces'
      : {
          own: { ...own, pieces: worn, rewards: rewards() },
          saved: { build: saved.build, xml: saved.xml },
          stage: stageOf(saved.build, own.level),
          buildName: kept.label || kept.name
        }
  }
