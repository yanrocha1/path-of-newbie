import { plainName } from '../../../shared/poe2/build-tools'
import type { ShopPlace } from '../../../shared/poe2/shopping'
import type { BuildMeasurer, MeasuredBuild } from '../build-tools/measure-build'
import { penaltySet } from '../build-tools/apply-changes'
import type { buildChooser, ChosenBuild } from '../build-tools/choose-build'
import { measuredOr } from '../build-tools/engine-says'
import { itemPut, itemsTaken } from '../build-tools/item-changes'
import type { ItemBases } from '../build-tools/item-bases'
import { ToolRefused } from '../build-tools/tool-refused'
import { parsePob2Xml } from '../build/pob-parser'

export type PutOn = { readonly place: ShopPlace; readonly text: string }
export type Shopper = { readonly chosen: ChosenBuild; readonly measured: MeasuredBuild }
export type MeasureShopper = (
  of: {
    readonly pieces: readonly PutOn[]
    readonly penalty: number | null
    /** With nothing in these. */
    readonly without?: readonly ShopPlace[]
  },
  signal: AbortSignal
) => Promise<Shopper>

/** The person as the app knows them, with these pieces on: what they bought and did not copy yet, and
 *  what they are about to buy. */
export function shopperMeasurer(of: {
  readonly choose: ReturnType<typeof buildChooser>
  readonly bases: () => Promise<ItemBases>
  readonly measurer: Pick<BuildMeasurer, 'measure'>
}): MeasureShopper {
  return async ({ pieces, penalty, without = [] }, signal) => {
    let chosen = await of.choose('shopping', 'person', signal)
    if (without.length > 0) {
      const xml = itemsTaken(chosen.xml, without)
      chosen = { ...chosen, xml, build: parsePob2Xml(xml, chosen.build.source) }
    }
    if (pieces.length > 0) {
      const bases = await of.bases()
      for (const { place, text } of pieces) {
        signal.throwIfAborted()
        const { xml } = await itemPut(chosen.xml, chosen.build, place, text, bases)
        chosen = { ...chosen, xml, build: parsePob2Xml(xml, chosen.build.source) }
      }
    }
    if (chosen.isPenaltyUnknown && penalty !== null) {
      const xml = penaltySet(chosen.xml, penalty)
      const build = parsePob2Xml(xml, chosen.build.source)
      chosen = { ...chosen, xml, build, isPenaltyUnknown: false }
    }
    const measured = measuredOr(await of.measurer.measure(chosen, signal))
    const off = pieces.find(({ place }) => !measured.worn.has(place))
    if (off) {
      throw new ToolRefused(
        `The engine did not accept the item in ${plainName(off.place)}: it does not go there with the other hand as it is, or its base is not known.`
      )
    }
    return { chosen, measured }
  }
}
