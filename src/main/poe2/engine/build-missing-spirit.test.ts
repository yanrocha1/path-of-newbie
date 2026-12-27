import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { reasonsFor, type CopiedReason } from '../../../shared/poe2/copied-item'
import type { Poe2JudgedPlace, Poe2PieceAnswer } from '../../../shared/poe2/engine'
import { losesNothing, triagePiece } from '../../../shared/poe2/upgrades'
import { readCopiedPiece } from './build-copied-piece'
import { PobEngineController } from './pob-engine-controller'
import { getPobEngineResourcePaths } from './pob-engine-paths'
import { asRec } from './pob-engine-upgrade-values'

const gem = (name: string, id: string): string =>
  `<Gem nameSpec="${name}" gemId="Metadata/Items/Gems/SkillGem${id}" skillId="${id}Player" variantId="${id}" level="12" quality="0" count="1" enabled="true" enableGlobal1="true" enableGlobal2="true"/>`

const HERALD = gem('Herald of Thunder', 'HeraldOfThunder')
const BEAST = 'Metadata/Monsters/LeagueAbyss/Lightless/MorayClanCasterSpectre'
/** It asks for a share of all the Spirit there is, so a better amulet makes it ask for more. */
const COMPANION = gem('Companion: Beast', 'SummonBeast').replace(
  '<Gem ',
  `<Gem skillMinion="${BEAST}" skillMinionCalcs="${BEAST}" `
)
const SNIPERS = gem('Skeletal Sniper', 'SkeletalSniper')
  .replace('skillId="SkeletalSniperPlayer"', 'skillId="SummonSkeletalSnipersPlayer"')
  .replace('count="1"', 'count="3"')

/** The Herald asks for 30 Spirit, and the amulet is the only thing that gives any. */
const build = (
  spirit: number,
  asking: readonly string[] = [HERALD],
  life = 50
): string => `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="60" targetVersion="0_1" className="Ranger" mainSocketGroup="1" viewMode="TREE"><PlayerStat stat="Life" value="1"/><BeastCompanion id="${BEAST}"/></Build>
  <Tree activeSpec="1"><Spec title="R" treeVersion="1_0" classId="2" ascendClassId="1" nodes="50459,13828,1140,15507,48401,10909,16489,3492"/></Tree>
  <Skills activeSkillSet="1"><SkillSet id="1"><Skill enabled="true" slot="" mainActiveSkill="1" includeInFullDPS="true">${gem('Lightning Arrow', 'LightningArrow')}</Skill>${asking.map((one) => `<Skill enabled="true" slot="" mainActiveSkill="1">${one}</Skill>`).join('')}</SkillSet></Skills>
  <Items activeItemSet="1"><Item id="1">Rarity: RARE
Storm Song
Composite Bow
Implicits: 0
45% increased Physical Damage</Item>
<Item id="2">Rarity: RARE
Old Charm
Amber Amulet
Implicits: 0
+${spirit} to Spirit
+${life} to maximum Life</Item>
<Item id="3">Rarity: RARE
Old Weight
Commander Greathelm
Implicits: 0
+40 to maximum Life</Item>
<ItemSet id="1"><Slot name="Weapon 1" itemId="1"/><Slot name="Amulet" itemId="2"/><Slot name="Helmet" itemId="3"/></ItemSet></Items>
</PathOfBuilding2>`

const amulet = (...mods: string[]): string =>
  [
    'Item Class: Amulets',
    'Rarity: Rare',
    'New Thing',
    'Amber Amulet',
    '--------',
    'Requires: Level 8',
    '--------',
    'Item Level: 75',
    '--------',
    ...mods
  ].join('\r\n')

type Said = {
  readonly answer: Poe2PieceAnswer
  readonly change: Poe2JudgedPlace['change']
  readonly reasons: readonly CopiedReason[]
}

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
describe.runIf(process.platform === 'win32')('an item for a build short of Spirit', () => {
  let folder: string
  let controller: PobEngineController
  const judge = async (raw: string): Promise<Said> => {
    const { judged, numbers } = await controller.read((send) => readCopiedPiece(send, raw))
    const { reasons } = reasonsFor(judged, judged.facts, numbers, triagePiece(judged))
    return { answer: judged.answer, change: judged.places[0]!.change, reasons }
  }

  beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'poe2-engine-spirit-'))
    const { pobRoot, harnessPath } = getPobEngineResourcePaths()
    const workerEntryPath = path.resolve(import.meta.dirname, 'pob-engine-worker-entry.ts')
    controller = new PobEngineController({
      spawnConfig: { pobRoot, harnessPath, isolatedDir: folder, workerEntryPath },
      idleTimeoutMs: 0
    })
    await controller.loadBuild(build(20))
  }, 60_000)
  afterAll(async () => {
    await controller.close()
    await rm(folder, { recursive: true, force: true })
  })

  it.each([35, 400])(
    'is better with %i, and says that it solves it',
    async (spirit) => {
      const { answer, change, reasons } = await judge(
        amulet(`+${spirit} to Spirit`, '+50 to maximum Life')
      )
      expect(answer).toBe('better')
      expect(losesNothing(change)).toBe(true)
      expect(reasons).toEqual([{ is: 'mend', what: 'spirit', missing: 10, left: 0 }])
    },
    60_000
  )

  it('is better when less is missing, and says how much still is', async () => {
    const { answer, reasons } = await judge(amulet('+25 to Spirit', '+50 to maximum Life'))
    expect(answer).toBe('better')
    expect(reasons).toEqual([{ is: 'mend', what: 'spirit', missing: 10, left: 5 }])
  }, 60_000)

  it('leaves the choice to the person when it takes something for it', async () => {
    const { answer, change, reasons } = await judge(amulet('+35 to Spirit'))
    expect(answer).toBe('trade-off')
    expect(change.worse).toContain('Life')
    expect(reasons[0]).toMatchObject({ is: 'mend', what: 'spirit', left: 0 })
    expect(reasons.some((one) => one.is === 'number' && !one.better)).toBe(true)
  }, 60_000)

  it('leaves the choice too when it covers most of what is missing', async () => {
    await controller.loadBuild(build(0, [HERALD], 900))
    const { answer, reasons } = await judge(amulet('+25 to Spirit', '+50 to maximum Life'))
    expect(answer).toBe('trade-off')
    expect(reasons[0]).toEqual({ is: 'mend', what: 'spirit', missing: 30, left: 5 })
    expect(reasons.some((one) => one.is === 'number' && !one.better)).toBe(true)
    await controller.loadBuild(build(20))
  }, 60_000)

  it.each([
    ['a share of all of it', [HERALD, COMPANION]],
    ['some for each minion', [HERALD, SNIPERS]]
  ])(
    'says what PoB2 says when the skills ask for %s',
    async (_, asking) => {
      const missing = async (spirit: number): Promise<number> => {
        await controller.loadBuild(build(spirit, asking))
        const { spiritLeft } = asRec(await controller.read((send) => send({ op: 'checkUp' })))
        return Math.max(0, -Number(spiritLeft))
      }
      const left = await missing(40)
      const was = await missing(20)
      // More than the Herald alone, and the share grows with the Spirit.
      expect(was).toBeGreaterThan(10)
      const { change } = await judge(amulet('+40 to Spirit', '+50 to maximum Life'))
      expect(change.mends).toEqual({ spirit: { was, left } })
      await controller.loadBuild(build(20))
    },
    60_000
  )

  it('is no better when more would be missing', async () => {
    const { answer, change, reasons } = await judge(amulet('+15 to Spirit', '+50 to maximum Life'))
    expect(answer).toBe('not-better')
    expect(change.lacks).toEqual({ spirit: 15 })
    expect(change.mends).toBeUndefined()
    expect(reasons).toContainEqual({ is: 'lack', what: 'spirit', missing: 15 })
  }, 60_000)

  it('counts an attribute that is missing the same way', async () => {
    const { answer, change, reasons } = await judge(
      amulet('+20 to Spirit', '+50 to maximum Life', '+200 to Strength')
    )
    expect(answer).toBe('better')
    expect(change.mends).toMatchObject({ str: { left: 0 } })
    expect(reasons[0]).toMatchObject({ is: 'mend', what: 'str', left: 0 })
  }, 60_000)

  it('says nothing of it when nothing is missing', async () => {
    await controller.loadBuild(build(100))
    const { change, reasons } = await judge(amulet('+400 to Spirit', '+50 to maximum Life'))
    expect(change.gain.spiritUsed).toBe(0)
    expect(change.mends).toBeUndefined()
    expect(reasons).toMatchObject([{ is: 'number', what: 'spirit', better: true }])
  }, 60_000)
})
