import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { reasonsFor } from '../../../shared/poe2/copied-item'
import { readCopiedPiece, type CopiedPiece } from './build-copied-piece'
import { PobEngineController } from './pob-engine-controller'
import { getPobEngineResourcePaths } from './pob-engine-paths'

const skill = (name: string): string => {
  const id = name.replace(' ', '')
  return `<Skill enabled="true" slot="" mainActiveSkill="1"><Gem nameSpec="${name}" gemId="Metadata/Items/Gems/SkillGem${id}" skillId="${id}Player" variantId="${id}" level="12" quality="0" count="1" enabled="true" enableGlobal1="true" enableGlobal2="true"/></Skill>`
}
const item = (id: number, base: string, ...mods: string[]): string =>
  `<Item id="${id}">${['Rarity: RARE', `Old ${id}`, base, 'Implicits: 0', ...mods].join('\n')}</Item>`

/** What is in each hand; the second one may be empty. */
const buildWith = (skills: readonly string[], main: string, off?: string): string =>
  `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="60" targetVersion="0_1" className="Warrior" mainSocketGroup="1" viewMode="TREE"><PlayerStat stat="Life" value="1"/></Build>
  <Skills activeSkillSet="1"><SkillSet id="1">${skills.map(skill).join('')}</SkillSet></Skills>
  <Items activeItemSet="1">${main}${off ?? ''}<ItemSet id="1"><Slot name="Weapon 1" itemId="1"/>${off ? '<Slot name="Weapon 2" itemId="2"/>' : ''}</ItemSet></Items>
</PathOfBuilding2>`

const CLUB = item(1, 'Wooden Club', '20% increased Physical Damage')
const SHIELD = item(2, 'Splintered Tower Shield', '+90 to maximum Life')

const copied = (itemClass: string, base: string, ...mods: string[]): string =>
  [
    `Item Class: ${itemClass}`,
    'Rarity: Rare',
    'New Thing',
    base,
    '--------',
    'Item Level: 75',
    '--------',
    ...mods
  ].join('\r\n')
const GREATCLUB = copied('Two Hand Maces', 'Felled Greatclub', '60% increased Physical Damage')

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
describe.runIf(process.platform === 'win32')(
  'a two-handed weapon, for who holds two things',
  () => {
    let folder: string
    let controller: PobEngineController
    const judge = async (build: string, raw: string): Promise<CopiedPiece> => {
      await controller.loadBuild(build)
      const found = await controller.read((send) => readCopiedPiece(send, raw))
      if (!found) {
        throw new Error('nothing was read')
      }
      return found
    }
    const numbersOf = ({ judged, numbers }: CopiedPiece) =>
      reasonsFor(judged, judged.facts, numbers, null).reasons.flatMap((one) =>
        one.is === 'number' ? [one] : []
      )

    beforeAll(async () => {
      folder = await mkdtemp(path.join(tmpdir(), 'poe2-engine-two-handed-'))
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

    it('is measured with both hands changed, as if the build had only it', async () => {
      const both = buildWith(['Boneshatter'], CLUB, SHIELD)
      const found = await judge(both, GREATCLUB)
      expect(found.judged.answer).toBe('trade-off')
      expect(found.judged.places[0]).toMatchObject({
        slot: 'Weapon 1',
        out: 'Old 1, Wooden Club',
        outToo: 'Old 2, Splintered Tower Shield'
      })
      const { data: after } = await controller.recalc()
      const { data: today } = await controller.loadBuild(both)
      expect(after.stats).toEqual(today.stats)

      const only = item(1, 'Felled Greatclub', '60% increased Physical Damage')
      const { data: worn } = await controller.loadBuild(buildWith(['Boneshatter'], only))
      const [damage, life] = ['damage', 'life'].map((what) =>
        numbersOf(found).find((one) => one.what === what)
      )
      expect(damage?.after).toBeCloseTo(worn.stats.offence.totalDps ?? 0, 4)
      expect(damage?.better).toBe(true)
      expect(life).toMatchObject({ better: false, after: worn.stats.resources.life })
    }, 60_000)

    it('counts a staff in place of a wand and a focus', async () => {
      const wand = item(1, 'Bone Wand', '10% increased Spell Damage')
      const focus = item(2, 'Antler Focus', '+20 to maximum Energy Shield')
      const staff = copied('Staves', 'Ashen Staff', '90% increased Spell Damage')
      const { judged } = await judge(buildWith(['Fireball'], wand, focus), staff)
      expect(judged.answer).toBe('trade-off')
      expect(judged.places[0]).toMatchObject({ outToo: 'Old 2, Antler Focus' })
    }, 60_000)

    it.each([
      ['asks for the shield', 'Shield Charge', GREATCLUB],
      ['asks for a mace', 'Boneshatter', copied('Quarterstaves', 'Wrapped Quarterstaff')]
    ])(
      'is not for a build whose skill %s',
      async (_how, main, raw) => {
        const { judged } = await judge(buildWith([main], CLUB, SHIELD), raw)
        expect(judged).toMatchObject({ answer: 'other-build', reason: 'other-weapon', places: [] })
      },
      60_000
    )

    it('says when another skill of the build stops working', async () => {
      const skills = ['Boneshatter', 'Shield Charge']
      const { judged } = await judge(buildWith(skills, CLUB, SHIELD), GREATCLUB)
      expect(judged.places[0]).toMatchObject({ lostSkills: ['Shield Charge'], unsure: true })
    }, 60_000)
  }
)
