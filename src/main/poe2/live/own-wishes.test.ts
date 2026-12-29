import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Poe2BuildStore } from '../build/build-store'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { PobEngineService } from '../engine/pob-engine-service'
import { HIGH_LICH } from '../engine/wish-builds.test-support'
import { ownCopied, type OwnForCopied } from './own-copied'
import { ownWishes } from './own-wishes'

/** Another copy of the engine, for where the one of Windows does not open. */
const ELSEWHERE = process.env.POE2_TEST_POB_ROOT
const STAGE = {
  spec: 1,
  itemSet: 1,
  weaponSet: 1,
  skillSet: 1,
  configSet: 1,
  mainSocketGroup: 1
} as const
const gloves = (...mods: readonly string[]): string =>
  [
    'Item Class: Gloves',
    'Rarity: Rare',
    'Doom Grip',
    'Adorned Gloves',
    '--------',
    'Item Level: 80',
    '--------',
    ...mods
  ].join('\n')
/** Full of prefixes, and with the cold resistance the gloves of the build lack. */
const MINE = gloves(
  '+61 to maximum Life',
  '+80 to maximum Mana',
  '+12 to maximum Energy Shield',
  '+41% to Cold Resistance'
)

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
describe.runIf(process.platform === 'win32' || ELSEWHERE)(
  'what to look for in the piece of the person',
  () => {
    let folder: string
    let service: PobEngineService
    let own: OwnForCopied

    beforeEach(async () => {
      folder = await mkdtemp(path.join(tmpdir(), 'poe2-own-wishes-'))
      const buildStore = new Poe2BuildStore({ userDataDir: folder })
      await buildStore.importText(HIGH_LICH, 'lich.xml')
      service = new PobEngineService({
        buildStore,
        ...(ELSEWHERE && { enabled: true }),
        resourcePaths: {
          ...getPobEngineResourcePaths(),
          ...(ELSEWHERE && { pobRoot: ELSEWHERE }),
          workerEntryPath: path.resolve('src/main/poe2/engine/pob-engine-worker-entry.ts')
        },
        controllerOptions: { idleTimeoutMs: 0 }
      })
      own = { stage: STAGE, level: 94, points: null, pieces: [{ slot: 'Gloves', text: MINE }] }
    })
    afterEach(async () => {
      await service.close()
      await rm(folder, { recursive: true, force: true })
    })
    const look = ownWishes({ readAs: (...asked) => service.readAs(...asked) }, async () => own)

    it('measures the piece they kept, never the one of the build', async () => {
      const before = await service.getCalculated()
      const buildBefore = await service.readings.pieceWishes({ slot: 'Gloves', level: 94 })
      expect(buildBefore).toMatchObject({
        values: { wishes: [{ lines: ['+33% to Cold Resistance'] }, {}, {}] }
      })
      const found = await look({ slot: 'Gloves', level: 94 })
      if (found?.status !== 'calculated') {
        throw new Error('nothing was measured')
      }
      expect(found.values.own).toMatchObject({ head: { name: 'Doom Grip', kind: 'gloves' } })
      const lines = found.values.wishes.map(({ lines: [line] }) => line)
      expect(lines).toContain('+33% to Lightning Resistance')
      // They wear these gloves, so the points nobody told of already give what they ask.
      expect(lines.filter((line) => line?.endsWith('to Intelligence'))).toEqual([])
      // The gloves of the build lack it; these have it.
      expect(lines).not.toContain('+33% to Cold Resistance')
      expect(await look({ slot: 'Boots', level: 94 })).toBeNull()
      expect(await service.getCalculated()).toEqual(before)
      // The build is back in the engine for whoever asks of it.
      expect(await service.readings.pieceWishes({ slot: 'Gloves', level: 94 })).toEqual(buildBefore)
    }, 60_000)

    it('lets a copied item through, and both answer for the same person', async () => {
      const wishes = look({ slot: 'Gloves', level: 94 })
      const copied = await ownCopied(service)(
        gloves('+90 to maximum Life', '+80 to maximum Mana', '+12 to maximum Energy Shield'),
        new AbortController().signal,
        own
      )
      expect(copied?.reading).toMatchObject({
        values: { judged: { places: [{ slot: 'Gloves', out: 'Doom Grip, Adorned Gloves' }] } }
      })
      expect(await wishes).toMatchObject({ values: { own: { head: { name: 'Doom Grip' } } } })
    }, 60_000)
  }
)
