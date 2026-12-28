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

/** What is in each hand; either may be empty. */
const buildWith = (skills: readonly string[], main: string, off?: string): string =>
  `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="60" targetVersion="0_1" className="Warrior" mainSocketGroup="1" viewMode="TREE"><PlayerStat stat="Life" value="1"/></Build>
  <Skills activeSkillSet="1"><SkillSet id="1">${skills.map(skill).join('')}</SkillSet></Skills>
  <Items activeItemSet="1">${main}${off ?? ''}<ItemSet id="1">${main && '<Slot name="Weapon 1" itemId="1"/>'}${off ? '<Slot name="Weapon 2" itemId="2"/>' : ''}</ItemSet></Items>
</PathOfBuilding2>`

const CLUB = item(1, 'Wooden Club', '20% increased Physical Damage')
const SHIELD = item(2, 'Splintered Tower Shield', '+90 to maximum Life')
const FOCUS = item(2, 'Antler Focus', '+20 to maximum Energy Shield')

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
  'a weapon for both hands, and one for a single hand',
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

    // Saying that it does not serve makes the person sell it cheap.
    it.each([
      [
        'a sceptre for a wand',
        ['Fireball', item(1, 'Bone Wand', '10% increased Spell Damage'), FOCUS],
        copied('Sceptres', 'Rattling Sceptre', '60% increased Spell Damage'),
        { slot: 'Weapon 1', out: 'Old 1, Bone Wand' },
        [item(1, 'Rattling Sceptre', '60% increased Spell Damage'), FOCUS]
      ],
      [
        'a staff for a bow and its quiver',
        ['Fireball', item(1, 'Crude Bow'), item(2, 'Broadhead Quiver', '+40 to maximum Life')],
        copied('Staves', 'Ashen Staff', '90% increased Spell Damage'),
        { slot: 'Weapon 1', out: 'Old 1, Crude Bow', outToo: 'Old 2, Broadhead Quiver' },
        [item(1, 'Ashen Staff', '90% increased Spell Damage'), undefined]
      ],
      [
        'a shield for the second mace',
        ['Boneshatter', CLUB, item(2, 'Wooden Club', '20% increased Physical Damage')],
        copied('Shields', 'Splintered Tower Shield', '+90 to maximum Life'),
        { slot: 'Weapon 2', out: 'Old 2, Wooden Club', lostSkills: [] },
        [CLUB, SHIELD]
      ],
      [
        'a wand for two maces, which cannot be held beside one',
        ['Fireball', CLUB, item(2, 'Wooden Club', '20% increased Physical Damage')],
        copied('Wands', 'Bone Wand', '90% increased Spell Damage'),
        { out: 'Old 1, Wooden Club', outToo: 'Old 2, Wooden Club', emptyHand: true },
        [item(1, 'Bone Wand', '90% increased Spell Damage'), undefined]
      ]
    ] as const)(
      'counts %s, when the skill works with both',
      async (_what, [main, ...worn], raw, place, then) => {
        const found = await judge(buildWith([main], ...worn), raw)
        expect(found.judged.answer).not.toBe('other-build')
        expect(found.judged.places[0]).toMatchObject(place)
        const { data } = await controller.loadBuild(buildWith([main], then[0], then[1]))
        const { offence, resources } = data.stats
        const damage = main === 'Fireball' ? offence.combinedDps : offence.totalDps
        expect(found.numbers?.after.damage).toBeCloseTo(damage ?? 0, 4)
        expect(found.numbers?.after['=Life']).toBe(resources.life)
      },
      60_000
    )

    it('says what goes with a quiver to who holds no bow, and that it is not for a skill of maces', async () => {
      const quiver = copied('Quivers', 'Broadhead Quiver', '+40 to maximum Life')
      const wand = item(1, 'Bone Wand', '10% increased Spell Damage')
      const { judged } = await judge(buildWith(['Fireball'], wand, FOCUS), quiver)
      expect(judged).toMatchObject({ answer: 'cannot-tell', reason: 'needs-main', places: [] })
      const { judged: other } = await judge(buildWith(['Boneshatter'], CLUB, SHIELD), quiver)
      expect(other).toMatchObject({ answer: 'other-build', reason: 'other-weapon' })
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

    describe('worn, when the copied piece leaves the other hand empty', () => {
      const GREAT = item(1, 'Felled Greatclub', '60% increased Physical Damage')
      const STAFF = item(1, 'Ashen Staff', '90% increased Spell Damage')
      const BOW = item(1, 'Crude Bow', '20% increased Physical Damage')
      const QUIVER = item(2, 'Broadhead Quiver', '+40 to maximum Life')
      const wand = copied('Wands', 'Bone Wand', '10% increased Spell Damage')
      const shield = copied('Shields', 'Splintered Tower Shield', '+90 to maximum Life')
      const quiver = copied('Quivers', 'Broadhead Quiver', '+40 to maximum Life')

      it('counts a one-handed weapon as if the build had only it', async () => {
        const both = buildWith(['Boneshatter'], GREAT)
        const club = copied('One Hand Maces', 'Wooden Club', '20% increased Physical Damage')
        const found = await judge(both, club)
        expect(found.judged.reason).toBeNull()
        const [place] = found.judged.places
        expect(place).toMatchObject({ slot: 'Weapon 1', emptyHand: true })
        expect(place).toMatchObject({ out: 'Old 1, Felled Greatclub' })
        expect(place).not.toHaveProperty('outToo')
        const { data: after } = await controller.recalc()
        const { data: today } = await controller.loadBuild(both)
        expect(after.stats).toEqual(today.stats)
        const { data: worn } = await controller.loadBuild(buildWith(['Boneshatter'], CLUB))
        const damage = numbersOf(found).find((one) => one.what === 'damage')
        expect(damage?.after).toBeCloseTo(worn.stats.offence.totalDps ?? 0, 4)
      }, 60_000)

      it('counts a shield with no weapon, for a skill that needs none', async () => {
        const found = await judge(buildWith(['Fireball'], STAFF), shield)
        expect(found.judged.reason).toBeNull()
        expect(found.judged.places[0]).toMatchObject({
          slot: 'Weapon 2',
          out: 'Old 1, Ashen Staff',
          emptyHand: true
        })
        const only = buildWith(['Fireball'], '', SHIELD)
        const { data: worn } = await controller.loadBuild(only)
        expect(found.numbers?.after.damage).toBeCloseTo(worn.stats.offence.combinedDps ?? 0, 4)
        expect(found.numbers?.after['=Life']).toBe(worn.stats.resources.life)
      }, 60_000)

      it('takes the quiver off with the bow', async () => {
        const { judged } = await judge(buildWith(['Fireball'], BOW, QUIVER), wand)
        expect(judged.places[0]).toMatchObject({
          out: 'Old 1, Crude Bow',
          outToo: 'Old 2, Broadhead Quiver',
          emptyHand: true
        })
      }, 60_000)

      it.each([
        ['a shield, for a skill of maces', 'Boneshatter', GREAT, shield, 'needs-main'],
        ['a quiver, for a skill of any weapon', 'Fireball', STAFF, quiver, 'needs-main'],
        ['a quiver, for a skill of maces', 'Boneshatter', GREAT, quiver, 'other-weapon'],
        ['a shield, for a skill of bows', 'Lightning Arrow', BOW, shield, 'other-weapon']
      ])(
        'says of %s, what is missing',
        async (_what, main, worn, raw, reason) => {
          const answer = reason === 'needs-main' ? 'cannot-tell' : 'other-build'
          const { judged } = await judge(buildWith([main], worn), raw)
          expect(judged).toMatchObject({ answer, reason, places: [] })
        },
        60_000
      )

      it('still puts a quiver beside the bow', async () => {
        const { judged } = await judge(buildWith(['Lightning Arrow'], BOW), quiver)
        expect(judged.places[0]).toMatchObject({ slot: 'Weapon 2', out: null })
        expect(judged.places[0]).not.toHaveProperty('emptyHand')
      }, 60_000)
    })
  }
)
