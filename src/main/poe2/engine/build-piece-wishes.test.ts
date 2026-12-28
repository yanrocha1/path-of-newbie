import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Poe2PieceWishes } from '../../../shared/poe2/engine'
import { readBuildAsks } from './build-asks'
import { findPieceWishes } from './build-piece-wishes'
import { PobEngineController } from './pob-engine-controller'
import { getPobEngineResourcePaths } from './pob-engine-paths'
import { HIGH_LICH, LOW_MERCENARY } from './wish-builds.test-support'

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
describe.runIf(process.platform === 'win32')('what to look for in one piece', () => {
  let folder: string
  let controller: PobEngineController
  const wishes = async (slot: string, level = 100): Promise<Poe2PieceWishes> => {
    const found = await controller.read((send) => findPieceWishes(send, { slot, level }))
    if (!found) {
      throw new Error('nothing was read')
    }
    return found
  }
  const linesOf = async (slot: string, level?: number): Promise<string[]> =>
    (await wishes(slot, level)).wishes.map(({ lines }) => lines.join(' / '))

  beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'poe2-engine-wishes-'))
    const { pobRoot, harnessPath } = getPobEngineResourcePaths()
    const workerEntryPath = path.resolve(import.meta.dirname, 'pob-engine-worker-entry.ts')
    controller = new PobEngineController({
      spawnConfig: { pobRoot, harnessPath, isolatedDir: folder, workerEntryPath },
      idleTimeoutMs: 0
    })
  }, 60_000)
  afterAll(async () => {
    await controller.close()
    await rm(folder, { recursive: true, force: true })
  })

  it('gives a level 14 Mercenary what is missing first, in rolls of that level', async () => {
    await controller.loadBuild(LOW_MERCENARY)
    const weapon = await wishes('Weapon 1')
    expect(weapon.status).toBe('wishes')
    expect(weapon.wishes[0]).toMatchObject({
      lines: ['+7 to Strength'],
      instead: null,
      gain: { is: 'mend', what: 'str', missing: 2, left: 0 }
    })
    expect(weapon.wishes[1]).toMatchObject({
      lines: ['Adds 2 to 21 Lightning Damage'],
      gain: { is: 'share', what: 'damage', skill: 'Explosive Grenade' }
    })
    expect(await linesOf('Boots')).toEqual([
      '+8% to Cold Resistance',
      '+8% to Lightning Resistance',
      '+8% to Fire Resistance'
    ])
    expect((await wishes('Flask 1')).status).toBe('not-measured')
    expect((await wishes('Amulet')).status).toBe('not-measured')
  }, 60_000)

  it('gives a level 94 Lich other numbers, and never touches a unique', async () => {
    await controller.loadBuild(HIGH_LICH)
    const gloves = await wishes('Gloves')
    expect(gloves.wishes.map(({ lines }) => lines[0])).toEqual([
      '+26 to Intelligence',
      '+33% to Cold Resistance',
      '+39 to maximum Energy Shield'
    ])
    expect(gloves.wishes.map(({ gain }) => gain)).toMatchObject([
      { is: 'mend', what: 'int', missing: 32, left: 6 },
      { is: 'number', what: ['cold'], by: 33 },
      { is: 'number', what: ['shield'], by: 79, short: null }
    ])
    expect(await wishes('Body Armour')).toEqual({ status: 'unique', wishes: [] })
    expect(await wishes('Helmet')).toEqual({ status: 'costs', wishes: [] })
  }, 60_000)

  it('goes by the level of the person when the build is ahead of it', async () => {
    await controller.loadBuild(HIGH_LICH)
    const early = await linesOf('Gloves', 14)
    expect(early.length).toBeGreaterThan(0)
    expect(early).not.toContain('+33% to Cold Resistance')
    expect(early).toContain('+8% to Cold Resistance')
  }, 60_000)

  it('looks only for what the build will ask, when that is the question', async () => {
    await controller.loadBuild(HIGH_LICH)
    const found = await controller.read((send) =>
      findPieceWishes(send, { slot: 'Ring 1', level: 94 }, { what: 'int', short: 14 })
    )
    expect(found?.wishes).toMatchObject([
      {
        lines: ['+26 to Intelligence'],
        instead: null,
        gain: { is: 'mend', what: 'int', missing: 14, left: 0 }
      }
    ])
    const asks = await controller.read(readBuildAsks)
    expect(asks).toMatchObject({ plain: true, has: { str: 44, dex: 7, int: 115, spirit: 0 } })
    expect(asks?.gems[0]?.steps.at(-1)).toEqual({ from: 84, str: 0, dex: 0, int: 147 })
  }, 60_000)
})
