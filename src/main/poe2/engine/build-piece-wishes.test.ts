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
    // The first one comes from more than one mod: it gives its place to nothing, and still says what it gives.
    expect((await wishes('Weapon 1')).lines).toMatchObject([
      { line: '94% increased Chaos Damage', is: 'holds', gives: { is: 'share', what: 'damage' } },
      { line: '+4 to Level of all Chaos Spell Skills', is: 'holds' },
      { line: '28% increased Cast Speed', is: 'holds' }
    ])
    expect(await wishes('Body Armour')).toEqual({ status: 'unique', wishes: [] })
    const helmet = await wishes('Helmet')
    expect(helmet).toMatchObject({ status: 'costs', wishes: [], free: 0 })
    // Each line by what is lost without it, and the one a skill asks for is never of no use.
    expect(helmet.lines).toMatchObject([
      { line: '+88 to maximum Energy Shield', is: 'holds', gives: { what: ['shield'], by: 307 } },
      { line: '71% increased Energy Shield', is: 'holds', gives: { what: ['shield'] } },
      { line: '+122 to maximum Mana', is: 'spare', gives: null },
      { line: '+33% to Lightning Resistance', is: 'holds', gives: { by: 33 } },
      { line: '+38% to Fire Resistance', is: 'holds', gives: { by: 35 } },
      { line: '+31 to Intelligence', is: 'holds', asked: 'int' }
    ])
  }, 60_000)

  it('calls a small number weak, and says the usual one of that level', async () => {
    await controller.loadBuild(
      HIGH_LICH.replace('+24% to Lightning Resistance', '+9% to Lightning Resistance')
    )
    const line = '+9% to Lightning Resistance'
    const roleIn = async (): Promise<unknown> =>
      (await wishes('Gloves')).lines?.find((one) => one.line === line)
    expect(await roleIn()).toMatchObject({
      is: 'weak',
      gives: { what: ['lightning'], by: 9 },
      usual: '+33% to Lightning Resistance'
    })
  }, 60_000)

  it('measures a jewel in its socket, and what one would give in an empty one', async () => {
    const withSocket = HIGH_LICH.replace(/nodes="/, 'nodes="28544,55180,3443,14548,10320,')
    await controller.loadBuild(withSocket)
    const empty = await wishes('Jewel 28544')
    expect(empty).toMatchObject({ status: 'wishes', lines: [], free: 4 })
    expect(empty.wishes[0]!.both).toBeDefined()
    expect((await wishes('Jewel 25970')).status).toBe('not-measured')

    const jewel = `Rarity: RARE
Rune Shard
Sapphire
Implicits: 0
14% increased Chaos Damage
9% increased maximum Energy Shield`
    await controller.loadBuild(
      withSocket
        .replace('<ItemSet id="1">', `<Item id="90">${jewel}</Item><ItemSet id="1">`)
        .replace(
          /(<Spec [^>]*)\/>/,
          '$1><Sockets><Socket nodeId="28544" itemId="90"/></Sockets></Spec>'
        )
    )
    const worn = await wishes('Jewel 28544')
    expect(worn.free).toBe(2)
    expect(worn.lines).toMatchObject([
      { line: '14% increased Chaos Damage', is: 'holds', gives: { is: 'share', what: 'damage' } },
      { line: '9% increased maximum Energy Shield', is: 'holds' }
    ])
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
