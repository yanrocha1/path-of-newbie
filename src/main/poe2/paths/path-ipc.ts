import { ipcMain } from 'electron'
import { isPathId, POE2_PATH_CHANNELS, type PathUsed } from '../../../shared/poe2/paths'
import { sendToTrustedUIRenderer } from '../../ipc/ui'
import {
  assertAppRenderer,
  failureResult,
  LONGEST_ID,
  withoutPlaces
} from '../build/build-ipc-guards'
import type { Poe2BuildStore } from '../build/build-store'
import { buildMeasurer, type BuildMeasurer } from '../build-tools/measure-build'
import type { PobEngineService } from '../engine/pob-engine-service'
import { offerPathsTo } from './offer-path'
import { PathDesk } from './path-desk'
import { engineMeter } from './path-meter'

/** Registers the paths of the person's builds, and gives what measures them, for the AI's tools too. The
 *  window sends ids the app gave and a short name: never a path of the disk, a number or the text of a
 *  build. */
export function registerPoe2PathHandlers(
  store: Poe2BuildStore,
  service: Pick<PobEngineService, 'borrowAside'>
): BuildMeasurer {
  const measurer = buildMeasurer(service)
  const changed = (build: string): void =>
    sendToTrustedUIRenderer(POE2_PATH_CHANNELS.changed, build)
  const desk = new PathDesk({
    store,
    measure: engineMeter(measurer),
    changed
  })
  offerPathsTo(desk)
  // An accepted swap, or a new version of the guide, changes them too.
  store.subscribeKept(() => changed(''))

  const refused = (): never => {
    throw new Error('Blocked by Path of Newbie: invalid path of a build')
  }
  const buildId = (raw: unknown): string =>
    typeof raw === 'string' && raw !== '' && raw.length <= LONGEST_ID && /^[\w-]+$/.test(raw)
      ? raw
      : refused()
  const pathId = (raw: unknown): string => (isPathId(raw) ? raw : refused())

  const handle = <T>(channel: string, run: (...raw: readonly unknown[]) => Promise<T>): void => {
    ipcMain.handle(channel, (event, ...raw: unknown[]) => {
      assertAppRenderer(event.sender)
      return run(...raw)
    })
  }
  handle(POE2_PATH_CHANNELS.list, async (build) => {
    const of = buildId(build)
    return withoutPlaces(() => desk.list(of))
  })
  handle(POE2_PATH_CHANNELS.get, async (path) => {
    const id = pathId(path)
    return withoutPlaces(() => desk.get(id))
  })
  handle(POE2_PATH_CHANNELS.use, async (build, path): Promise<PathUsed> => {
    const [of, id] = [buildId(build), pathId(path)]
    try {
      const used = await desk.use(of, id)
      return used === 'full' ? { ok: false, full: true } : { ok: true, build: used }
    } catch (error) {
      return failureResult(error)
    }
  })
  handle(POE2_PATH_CHANNELS.keep, async (path) => {
    const id = pathId(path)
    return withoutPlaces(() => desk.keep(id))
  })
  handle(POE2_PATH_CHANNELS.undo, async (path) => {
    const id = pathId(path)
    return withoutPlaces(() => desk.undo(id))
  })
  handle(POE2_PATH_CHANNELS.code, async (path) => {
    const id = pathId(path)
    return withoutPlaces(() => desk.code(id))
  })
  handle(POE2_PATH_CHANNELS.forgetOffers, () => desk.forgetOffers())
  handle(POE2_PATH_CHANNELS.rename, async (build, path, name) => {
    const [of, id] = [buildId(build), pathId(path)]
    const said = typeof name === 'string' && name.length <= 400 ? name : refused()
    return withoutPlaces(() => desk.rename(of, id, said))
  })
  handle(POE2_PATH_CHANNELS.remove, async (build, path) => {
    const [of, id] = [buildId(build), pathId(path)]
    return withoutPlaces(() => desk.remove(of, id))
  })
  handle(POE2_PATH_CHANNELS.compare, async (build, before, after) => {
    const [of, one, other] = [buildId(build), pathId(before), pathId(after)]
    return withoutPlaces(() => desk.compare(of, one, other))
  })
  return measurer
}
