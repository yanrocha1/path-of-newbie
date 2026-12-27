import { net } from 'electron'
import type { PiecesChange } from '../../../shared/poe2/live/character-shots'
import { BuildReader } from '../build/build-reader'
import type { Poe2BuildStore } from '../build/build-store'
import { plannerGameDataReader } from '../build/planner-game-data'
import type { PobEngineService } from '../engine/pob-engine-service'
import { registerPoe2Leveling } from '../leveling/leveling-ipc'
import { offerPath, originalInUse } from '../paths/offer-path'
import type { registerPoe2Live } from '../live/live-ipc'
import { takeTurn } from '../access/once-per-request'
import { readPcBuild } from '../use-build/pc-build-file'
import { registerPoe2UseBuild } from '../use-build/use-build-ipc'
import type { PriceDesk } from '../prices/price-desk'
import { askCopiedOrder } from '../copied-item/copied-list-door'
import { shopperMeasurer } from '../shopping/measure-shopper'
import { registerPoe2Shopping } from '../shopping/shopping-ipc'
import { supportGemReader } from '../swap/support-gems'
import { tradeMarket } from '../trade-tools/trade-tools-door'
import { BuildTools } from './build-tools'
import { setBuildTools } from './build-tools-door'
import { buildChooser, type PersonNow } from './choose-build'
import { Drafts } from './drafts'
import { itemBaseReader } from './item-bases'
import { effectReader } from './engine-effects'
import type { LiveDesk } from '../live/live-desk-type'
import { modifierReader } from './engine-names'
import type { BuildMeasurer } from './measure-build'

/** Gives the AI its tools on builds. What it offers goes to the person as the card of a path. */
export function registerPoe2BuildTools(
  store: Poe2BuildStore,
  service: Pick<PobEngineService, 'getTreeData' | 'pobRoot'>,
  measurer: BuildMeasurer,
  live: Pick<Parameters<typeof registerPoe2Shopping>[0], 'worn' | 'onPieces'> &
    Pick<ReturnType<typeof registerPoe2Live>, 'along'> &
    Parameters<typeof registerPoe2Leveling>[1] & {
      readonly person: () => Promise<PersonNow>
      readonly desk: Pick<LiveDesk, 'aiMissed'>
      readonly change: () => Promise<PiecesChange | null>
    },
  prices: Pick<PriceDesk, 'inExalted' | 'of'>
): void {
  const { person, change, worn, onPieces } = live
  const game = plannerGameDataReader(service.pobRoot)
  const readSupports = supportGemReader(service.pobRoot)
  const readBases = itemBaseReader(service.pobRoot)
  const modifiers = modifierReader(service.pobRoot)
  const effects = effectReader(service.pobRoot)
  const drafts = new Drafts()
  const reader = new BuildReader({
    now: () => new Date().toISOString(),
    fetchDeps: { isOnline: () => net.isOnline() },
    plannerData: game
  })
  const choose = buildChooser({
    store,
    reader,
    person,
    personMissed: live.desk.aiMissed,
    game,
    drafts,
    measurer
  })
  const measure = shopperMeasurer({ choose, bases: readBases, measurer })
  const shopping = {
    desk: registerPoe2Shopping({ worn, onPieces, store, measure }),
    measure,
    person,
    build: () => store.getCurrent(),
    inExalted: prices.inExalted,
    priceOf: prices.of,
    market: tradeMarket,
    bases: readBases,
    runes: effects.runes
  }
  const leveling = registerPoe2Leveling(store, live)
  const along = {
    ...live.along,
    marks: (from: string, to: Parameters<typeof leveling.carryMarks>[1]) =>
      leveling.carryMarks(store.shelf.folderOf(from), to)
  }
  const uses = {
    desk: registerPoe2UseBuild(store, along),
    store,
    reader,
    choose,
    readFile: readPcBuild,
    takeTurn: (sessionId: string) => takeTurn(sessionId, 'build')
  }
  setBuildTools(
    new BuildTools({
      person,
      change,
      choose,
      drafts,
      offers: { offer: offerPath, originalInUse },
      measurer,
      copied: askCopiedOrder,
      shopping,
      leveling,
      uses,
      readTree: (version) => service.getTreeData(version),
      names: async () => {
        const [data, supports, bases] = await Promise.all([game(), readSupports(), readBases()])
        return { game: data, supports, bases, effects, modifiers }
      }
    })
  )
}
