import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { shownNumbers } from '../../../shared/poe2/engine/shown-numbers'
import type { WeaponSet, WornPiece } from '../../../shared/poe2/live'
import { Poe2BuildStore } from '../build/build-store'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { PobEngineService } from '../engine/pob-engine-service'
import { ownNumbers } from './own-numbers'
import { loadPassivePoints, type PassivePoints } from './passive-points'
import { putOn, type PutOn } from './put-on'

/** Another copy of the engine, for where the one of Windows does not open. */
const ELSEWHERE = process.env.POE2_TEST_POB_ROOT

const FIRST = ['+100 to maximum Energy Shield', '9% increased Attack Speed']
const LEFT = ['+20 to maximum Energy Shield']
const SECOND = ['+300 to maximum Energy Shield']

const gem = (name: string, id: string): string =>
  `<Gem nameSpec="${name}" gemId="Metadata/Items/Gems/SkillGem${id}" variantId="${id}" level="15" quality="0" enabled="true" enableGlobal1="true" enableGlobal2="true" count="1"/>`
const item = (id: number, base: string, lines: readonly string[]): string =>
  `<Item id="${id}">Rarity: RARE\nTest Piece\n${base}\nImplicits: 0\n${lines.join('\n')}</Item>`

/** Two daggers in the first set, a staff in the second, and a skill that the first alone uses. */
const build = (more = ''): string => `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="90" targetVersion="0_1" className="Monk" ascendClassName="None" mainSocketGroup="1" viewMode="TREE"/>
  <Tree activeSpec="1"><Spec title="Main" treeVersion="1_0" classId="10" ascendClassId="0" nodes="44683"/></Tree>
  <Skills activeSkillSet="1"><SkillSet id="1">
    <Skill enabled="true" mainActiveSkill="1" set1="true" set2="false">${gem('Spark', 'Spark')}</Skill>
    ${more}
  </SkillSet></Skills>
  <Items activeItemSet="1">
    ${item(1, 'Cinquedea', FIRST)}${item(2, 'Cinquedea', LEFT)}${item(3, 'Sinister Quarterstaff', SECOND)}
    <ItemSet id="1"><Slot name="Weapon 1" itemId="1"/><Slot name="Weapon 2" itemId="2"/><Slot name="Weapon 1 Swap" itemId="3"/></ItemSet>
  </Items>
</PathOfBuilding2>`

const copied = (kind: string, base: string, lines: readonly string[]): string =>
  `Item Class: ${kind}\nRarity: Rare\nTest Piece\n${base}\n--------\nItem Level: 80\n--------\n${lines.join('\n')}`
const WORN: readonly WornPiece[] = [
  { slot: 'Weapon 1', text: copied('Daggers', 'Cinquedea', FIRST) },
  { slot: 'Weapon 2', text: copied('Daggers', 'Cinquedea', LEFT) },
  { slot: 'Weapon 1 Swap', text: copied('Quarterstaves', 'Sinister Quarterstaff', SECOND) }
]
const STAGE = { spec: 1, itemSet: 1, skillSet: 1, configSet: 1, level: 90 }

describe.runIf(process.platform === 'win32' || ELSEWHERE)('the numbers of each set', () => {
  let folder: string
  let points: PassivePoints
  const services: PobEngineService[] = []
  const paths = getPobEngineResourcePaths()

  const opened = async (xml: string): Promise<PobEngineService> => {
    const buildStore = new Poe2BuildStore({ userDataDir: path.join(folder, `${services.length}`) })
    await buildStore.importText(xml, 'monk.xml')
    const service = new PobEngineService({
      buildStore,
      ...(ELSEWHERE && { enabled: true }),
      resourcePaths: {
        ...paths,
        ...(ELSEWHERE && { pobRoot: ELSEWHERE }),
        workerEntryPath: path.resolve(import.meta.dirname, '../engine/pob-engine-worker-entry.ts')
      },
      controllerOptions: { idleTimeoutMs: 0 }
    })
    services.push(service)
    return service
  }
  beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'poe2-weapon-sets-'))
    points = await loadPassivePoints(paths.pobRoot)
  })
  afterAll(async () => {
    await Promise.all(services.map((service) => service.close()))
    await rm(folder, { recursive: true, force: true })
  })

  const own = async (
    service: PobEngineService,
    weaponSet: WeaponSet,
    pieces = WORN,
    mainSocketGroup?: number,
    level = 90
  ) => {
    const found = await ownNumbers(service)(
      { ...STAGE, weaponSet, ...(mainSocketGroup !== undefined && { mainSocketGroup }) },
      { level, taken: [44683], className: 'monk', pieces, points }
    )
    if (found.status !== 'calculated') {
      throw new Error(found.reason)
    }
    return found
  }
  const goal = async (service: PobEngineService, weaponSet: WeaponSet) => {
    const found = await service.readings.numbersAt({ ...STAGE, weaponSet })
    if (found.status !== 'calculated') {
      throw new Error(found.reason)
    }
    return found.values
  }
  const told = ({ phase, resources }: Awaited<ReturnType<typeof goal>>) => ({
    set: phase.activeWeaponSet,
    skill: phase.mainSkill,
    shield: resources.energyShield
  })

  it('are of its own weapons, though the main skill works with the others only', async () => {
    const service = await opened(build())
    for (const weaponSet of [2, 1, 2] as const) {
      const right =
        weaponSet === 1
          ? { set: 1, skill: 'Spark', shield: 120 }
          : { set: 2, skill: 'Quarterstaff Strike', shield: 300 }
      const mine = await own(service, weaponSet)
      expect(told(mine.stats)).toEqual(right)
      expect(mine.ownPieces).toBe(weaponSet === 1 ? 2 : 1)
      const theirs = await goal(service, weaponSet)
      expect(told(theirs)).toEqual(right)
      // Nobody chose the attack the staff brings by itself: its damage is not theirs.
      for (const stats of [mine.stats, theirs]) {
        expect(shownNumbers(stats).damage !== undefined).toBe(weaponSet === 1)
      }
    }
  }, 60_000)

  it('are the same with all the pieces put on at once as one at a time', async () => {
    const service = await opened(build())
    const pieces = [
      { slot: 'Weapon 1', text: copied('Daggers', 'Cinquedea', ['+7 to maximum Life']) },
      { slot: 'Belt', text: 'nonsense' },
      { slot: 'Weapon 2', text: copied('Daggers', 'Cinquedea', FIRST) },
      { slot: 'Ring 1', text: copied('Rings', 'Sapphire Ring', ['+50 to maximum Life']) }
    ]
    const found = await service.borrow(async (engine, xml) => {
      const afresh = async (): Promise<void> => {
        await engine.loadBuild(xml)
        await engine.selectPhase({ ...STAGE, weaponSet: 1 })
      }
      await afresh()
      const each: (PutOn<string> | null)[] = []
      for (const piece of pieces) {
        each.push(await putOn(engine, [piece]))
      }
      await afresh()
      return { each, all: await putOn(engine, pieces) }
    })
    if ('reason' in found) {
      throw new Error(found.reason)
    }
    expect(found.each.map((one) => one?.unread)).toEqual([[], ['Belt'], [], []])
    expect(found.all).toEqual({ stats: found.each.at(-1)?.stats, unread: ['Belt'] })
    expect(found.all?.stats?.resources.energyShield).toBe(100)
  }, 60_000)

  it('are with the strongest skill that works there', async () => {
    const skill = (name: string, id: string): string =>
      `<Skill enabled="true" mainActiveSkill="1" set1="false" set2="true">${gem(name, id)}</Skill>`
    const service = await opened(build(skill('Comet', 'Comet')))
    const right = { set: 2, skill: 'Comet', shield: 300 }
    expect(told(await goal(service, 2))).toEqual(right)
    expect(told((await own(service, 2)).stats)).toEqual(right)
    expect(told(await goal(service, 1))).toEqual({ set: 1, skill: 'Spark', shield: 120 })
  }, 60_000)

  it('are with the main skill of the build, and not with the first one of the file', async () => {
    const first = build(
      `<Skill enabled="true" mainActiveSkill="1">${gem('Comet', 'Comet')}</Skill>`
    )
    const service = await opened(first)
    expect((await own(service, 1, WORN, 2)).stats.phase.mainSkill).toBe('Comet')
  }, 60_000)

  it('leave out a skill the weapons do not suit, and one of an item they do not wear', async () => {
    const skill = (name: string, id: string): string =>
      `<Skill enabled="true" mainActiveSkill="1">${gem(name, id)}</Skill>`
    const sword: WornPiece = {
      slot: 'Weapon 1 Swap',
      text: copied('One Hand Swords', 'Shortsword', SECOND)
    }
    const blades = skill('Whirling Blades', 'WhirlingBlades')
    const ofAnItem = skill('Tear Through Reality', 'TearThroughReality')
    const service = await opened(build(blades + ofAnItem))
    const nothing = (await own(service, 2, [sword], 2)).stats
    expect(nothing.phase.mainSkill).not.toBe('Tear Through Reality')
    expect(shownNumbers(nothing).damage).toBeUndefined()
    const other = await opened(build(blades + ofAnItem + skill('Comet', 'Comet')))
    const { stats } = await own(other, 2, [sword], 2)
    expect(stats.phase.mainSkill).toBe('Comet')
    expect(shownNumbers(stats).damage).toBeGreaterThan(0)
  }, 60_000)

  it('never tell a punch as the damage, whatever the level leaves of the gems', async () => {
    const group = (...gems: string[]): string =>
      `<Skill enabled="true" mainActiveSkill="1">${gems.join('')}</Skill>`
    const support = gem('Controlled Destruction', 'ControlledDestruction').replace(
      'Skill',
      'Support'
    )
    // At these levels of the two only the support is left, and the engine punches in its place.
    const ahead = group(gem('Comet', 'Comet'), support)
    const unsuited = group(gem('Falling Thunder', 'FallingThunder'))
    const contagion = group(gem('Contagion', 'Contagion'))
    const dagger: WornPiece[] = [{ slot: 'Weapon 1', text: copied('Daggers', 'Glass Shank', LEFT) }]
    const of = (groups: string) => opened(build(groups).replace(gem('Spark', 'Spark'), ''))
    const allowed = await of(unsuited + ahead + contagion)
    const none = await of(unsuited + ahead)
    for (const level of [5, 8, 9]) {
      // The main skill: one the dagger does not suit, and one ahead of the level.
      for (const main of [2, 3]) {
        const { stats } = await own(allowed, 1, dagger, main, level)
        expect(stats.phase.mainSkill).toBe('Contagion')
        expect(shownNumbers(stats).damage).toBeGreaterThan(0)
        const nothing = (await own(none, 1, dagger, main, level)).stats
        expect(shownNumbers(nothing).damage).toBeUndefined()
        expect(told(nothing)).toMatchObject({ set: 1, shield: 20 })
      }
    }
  }, 60_000)

  it('leave the stage on the screen as it was', async () => {
    const service = await opened(build())
    const selected = async () => {
      const found = await service.selectPhase({ ...STAGE, weaponSet: 1 })
      return found.status === 'calculated' && found.stats
    }
    const before = await selected()
    await goal(service, 2)
    expect(await selected()).toEqual(before)
  }, 60_000)

  it('say it when no skill works with them', async () => {
    const bare = build().replace('<Slot name="Weapon 1 Swap" itemId="3"/>', '')
    const service = await opened(bare)
    const first = { set: 1, skill: 'Spark', shield: 120 }
    expect(told(await goal(service, 2))).toEqual(first)
    expect(told((await own(service, 2, WORN.slice(0, 2))).stats)).toEqual(first)
  }, 60_000)
})
