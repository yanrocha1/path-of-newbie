import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { OwnSlot, WornPiece } from '../../../shared/poe2/live'
import { Poe2BuildStore } from '../build/build-store'
import { PobEngineController } from '../engine/pob-engine-controller'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { PobEngineService } from '../engine/pob-engine-service'
import { HIGH_LICH } from '../engine/wish-builds.test-support'
import { dressedAs } from './dress-engine'
import { ownCopied, type OwnForCopied } from './own-copied'

const STAGE = {
  spec: 1,
  itemSet: 1,
  weaponSet: 1,
  skillSet: 1,
  configSet: 1,
  mainSocketGroup: 1
} as const
const item = (itemClass: string, base: string, ...mods: readonly string[]): string =>
  [
    `Item Class: ${itemClass}`,
    'Rarity: Rare',
    'Doom Thing',
    base,
    '--------',
    'Item Level: 80',
    '--------',
    ...mods
  ].join('\n')
const as = (level: number | null, pieces: Partial<Record<OwnSlot, string>>): OwnForCopied => ({
  stage: STAGE,
  level,
  points: null,
  pieces: Object.entries(pieces).map(([slot, text]) => ({ slot, text }) as WornPiece)
})
const GLOVES = item('Gloves', 'Adorned Gloves', '+61 to maximum Life', '+41% to Cold Resistance')
const RING = item('Rings', 'Ruby Ring', '+20 to maximum Life')
const WAND = item('Wands', 'Withered Wand', '60% increased Chaos Damage')
/** For both hands, and with a skill of its own. */
const STAFF = item(
  'Staves',
  'Chiming Staff',
  'Grants Skill: Level 18 Sigil of Power',
  '90% increased Spell Damage'
)
/** One after the other, as somebody who keeps pieces all evening. */
const PEOPLE: readonly OwnForCopied[] = [
  as(94, { Gloves: GLOVES }),
  as(94, { Gloves: item('Gloves', 'Adorned Gloves', '+90 to maximum Life'), 'Ring 1': RING }),
  as(94, { 'Weapon 1': STAFF, 'Ring 1': RING }),
  as(94, { 'Weapon 1': WAND, 'Ring 1': RING }),
  as(95, { 'Weapon 1': WAND, 'Ring 1': RING, 'Ring 2': RING }),
  as(null, { Gloves: GLOVES }),
  as(94, { Gloves: GLOVES })
]
const COPIED = item('Rings', 'Sapphire Ring', '+80 to maximum Life', '+12 to Intelligence')
const COPIED_GLOVES = item('Gloves', 'Adorned Gloves', '+70 to maximum Life')

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
describe.runIf(process.platform === 'win32')('another piece on the person', () => {
  async function withService<T>(ask: (service: PobEngineService) => Promise<T>): Promise<T> {
    const folder = await mkdtemp(path.join(tmpdir(), 'poe2-dress-engine-'))
    const buildStore = new Poe2BuildStore({ userDataDir: folder })
    await buildStore.importText(HIGH_LICH, 'lich.xml')
    const service = new PobEngineService({
      buildStore,
      resourcePaths: {
        ...getPobEngineResourcePaths(),
        workerEntryPath: path.resolve('src/main/poe2/engine/pob-engine-worker-entry.ts')
      },
      controllerOptions: { idleTimeoutMs: 0 }
    })
    try {
      return await ask(service)
    } finally {
      await service.close()
      await rm(folder, { recursive: true, force: true })
    }
  }
  /** All that is said of two items, and every number of the person. */
  const told = async (service: PobEngineService, person: OwnForCopied) => {
    const { signal } = new AbortController()
    const measure = ownCopied(service)
    return {
      ring: await measure(COPIED, signal, person),
      gloves: await measure(COPIED_GLOVES, signal, person),
      numbers: await service.borrowAs(dressedAs(person), signal, async (engine) => {
        const { equipped, stats } = (await engine.recalc()).data
        // The engine only counts its items on.
        return { stats, equipped: Object.values(equipped).map(({ name }) => name) }
      })
    }
  }

  it('gives the same numbers as the build loaded again for each, and loads it only once', async () => {
    const loads = vi.spyOn(PobEngineController.prototype, 'loadBuild')
    const oneByOne = await withService(async (service) => {
      await service.getCalculated()
      loads.mockClear()
      const all: Awaited<ReturnType<typeof told>>[] = []
      for (const person of PEOPLE) {
        await service.prepareAs(dressedAs(person))
        all.push(await told(service, person))
      }
      // Without the level of the person the build has its own, and that takes loading it, there and back.
      expect(loads).toHaveBeenCalledTimes(3)
      return all
    })
    // As when the numbers of the person or another stage are measured between two items.
    const beside = await withService(async (service) => {
      await service.getCalculated()
      const ofTheBuild = await service.readings.checkUp()
      expect(ofTheBuild.status).toBe('calculated')
      const all: Awaited<ReturnType<typeof told>>[] = []
      for (const [index, person] of PEOPLE.entries()) {
        await service.prepareAs(dressedAs(person))
        loads.mockClear()
        const other = PEOPLE[(index + 2) % PEOPLE.length]!
        service.hurryAside()
        await service.borrowAside(async (engine, xml) => {
          await engine.loadBuild(xml.replace(/ level="\d+"/, ' level="12"'))
          await dressedAs(other).dress(engine)
        })
        await service.readAside(dressedAs(as(30, {})), (send) => send({ op: 'asks' }))
        service.readings.clear()
        expect(await service.readings.checkUp()).toEqual(ofTheBuild)
        all.push(await told(service, person))
        // The other two and the build of the screens, and never the person again.
        expect(loads).toHaveBeenCalledTimes(3)
      }
      return all
    })
    const afresh = await withService(async (service) => {
      const all: Awaited<ReturnType<typeof told>>[] = []
      for (const person of PEOPLE) {
        // Anybody else in the engine makes the next one start from the file.
        await service.borrow(async () => null)
        all.push(await told(service, person))
      }
      return all
    })
    expect(oneByOne[0]!.gloves?.reading.status).toBe('calculated')
    expect(new Set(oneByOne.map((one) => JSON.stringify(one.numbers))).size).toBeGreaterThan(4)
    expect(oneByOne).toEqual(afresh)
    expect(beside).toEqual(afresh)
    loads.mockRestore()
  }, 120_000)

  it('says the same of an item when the engine closes while it puts the pieces on', async () => {
    const person = PEOPLE[2]!
    const calm = await withService((service) => told(service, person))
    const { swapItems } = PobEngineController.prototype
    const putOn = vi.spyOn(PobEngineController.prototype, 'swapItems')
    putOn.mockImplementationOnce(function (this: PobEngineController, pieces) {
      const asked = swapItems.call(this, pieces)
      process.kill(this.getStatus().pid!)
      return asked
    })
    const fell = await withService((service) => told(service, person))
    expect(putOn).toHaveBeenCalled()
    putOn.mockRestore()
    expect(calm.ring?.reading.status).toBe('calculated')
    expect(fell).toEqual(calm)
  }, 60_000)
})
