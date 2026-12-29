import type { Poe2Build } from '../../../shared/poe2/build'
import { engineSelection, selectionAtLevel } from '../../../shared/poe2/build/phases'
import type { Poe2PhaseSelection } from '../../../shared/poe2/engine'
import type { WornPiece } from '../../../shared/poe2/live'
import type { LiveDesk } from './live-desk-type'
import type { SaidAttributes } from './own-attributes'
import { withLent, type OwnForCopied } from './own-copied'
import type { Played } from './played'

/** The stage that lends the person what the app does not know of them. */
export const stageOf = (build: Poe2Build, level: number | null): Poe2PhaseSelection =>
  engineSelection(build, selectionAtLevel(build, level))

/** The same person for a copied item, for what to look for and for what comes: they never disagree on
 *  what is worn. */
export const ownOfPlayed =
  (
    desk: Pick<LiveDesk, 'own' | 'state'>,
    texts: () => Promise<readonly WornPiece[]>,
    said: () => Promise<SaidAttributes | null> = async () => null
  ) =>
  async ({ kept, saved }: Played): Promise<OwnForCopied | null> => {
    const attributes = await said()
    // Last, so that they are of the same character as the level and the points.
    const worn = await texts()
    const own = desk.own()
    const level = desk.state().character?.level ?? null
    return (
      saved &&
      withLent(saved.build, {
        itemSetId: selectionAtLevel(saved.build, level).itemSetId,
        stage: stageOf(saved.build, level),
        level,
        points: own && { taken: own.taken, all: own.points },
        pieces: worn,
        said: attributes,
        xml: kept?.current ? null : saved.xml
      })
    )
  }
