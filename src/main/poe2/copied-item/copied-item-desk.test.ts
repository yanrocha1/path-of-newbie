import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import {
  headOfItem,
  type CopiedItemCard,
  type CopiedResult
} from '../../../shared/poe2/copied-item'
import { OWN_SLOTS } from '../../../shared/poe2/live'
import { parsePob2Xml } from '../build/pob-parser'
import { readCopiedPiece, type CopiedPiece } from '../engine/build-copied-piece'
import { UNCHANGED_PLAN } from '../../../shared/poe2/engine'
import { PobEngineController } from '../engine/pob-engine-controller'
import { numbersWith } from '../engine/pob-engine-readings'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { phaseSelectionKey } from '../engine/pob-engine-summary-sync'
import { itemInEnglish } from '../item-language'
import { createCopiedItemDesk } from './copied-item-desk'

/** A young caster with a wand and, in the second set, a staff that no skill of its own uses. */
const BUILD = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="40" targetVersion="0_1" className="Witch" mainSocketGroup="1" viewMode="TREE"><PlayerStat stat="Life" value="1"/></Build>
  <Tree activeSpec="1"><Spec title="W" treeVersion="1_0" classId="1" ascendClassId="0" nodes=""/></Tree>
  <Skills activeSkillSet="1"><SkillSet id="1"><Skill enabled="true" slot="" mainActiveSkill="1" includeInFullDPS="true"><Gem nameSpec="Spark" gemId="Metadata/Items/Gem/SkillGemSpark" skillId="SparkPlayer" variantId="Spark" level="9" quality="0" count="1" enabled="true" enableGlobal1="true" enableGlobal2="true"/></Skill></SkillSet></Skills>
  <Items activeItemSet="1"><Item id="1">Rarity: RARE
Item
Withered Wand
Implicits: 0
30% increased Spell Damage</Item>
<Item id="2">Rarity: RARE
Item
Chiming Staff
Implicits: 0
45% increased Cast Speed</Item>
<Item id="3">Rarity: RARE
Old Steps
Straw Sandals
Implicits: 0
30% increased Movement Speed</Item>
<Item id="4">Rarity: RARE
Old Coat
Tattered Robe
Implicits: 0
+40% to Fire Resistance</Item>
<Item id="5">Rarity: RARE
Old Rope
Rawhide Belt
Implicits: 0
+25 to Strength</Item>
<Item id="6">Rarity: RARE
Old Helm
Wrapped Greathelm
Implicits: 0
+1 to maximum Mana</Item>
<Item id="7">Rarity: RARE
Old Charm
Amulet Never Made
Implicits: 0
+90 to maximum Life</Item>
<ItemSet id="1" useSecondWeaponSet="nil"><Slot name="Weapon 1" itemId="1"/><Slot name="Weapon 1 Swap" itemId="2"/><Slot name="Boots" itemId="3"/><Slot name="Body Armour" itemId="4"/><Slot name="Helmet" itemId="6"/><Slot name="Belt" itemId="5"/><Slot name="Amulet" itemId="7"/></ItemSet>
<ItemSet id="2" useSecondWeaponSet="nil"><Slot name="Weapon 1" itemId="1"/></ItemSet></Items>
</PathOfBuilding2>`
const build: Poe2Build = parsePob2Xml(BUILD, {
  kind: 'file',
  importedAt: '2026-12-24T00:00:00.000Z',
  fileName: 'mine.xml'
})

const copied = (itemClass: string, base: string, level: number, ...mods: string[]): string =>
  [
    `Item Class: ${itemClass}`,
    'Rarity: Rare',
    'New Thing',
    base,
    '--------',
    `Requires: Level ${level}`,
    '--------',
    'Item Level: 75',
    '--------',
    ...mods
  ].join('\r\n')

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
describe.runIf(process.platform === 'win32')('what a young character is told', () => {
  let folder: string
  let controller: PobEngineController
  /** From what the game copies to what the card says. */
  const judge = async (
    raw: string
  ): Promise<{ values: CopiedPiece; card: CopiedItemCard; result: CopiedResult }> => {
    let values: CopiedPiece | null = null
    const desk = createCopiedItemDesk({
      judge: async (text) => {
        values = await controller.read((send) => readCopiedPiece(send, text))
        return {
          reading: { status: 'calculated', phaseKey: phaseSelectionKey({}), values },
          // The person wears all that the build does, and nothing where it has nothing.
          kept: OWN_SLOTS.map((slot) => ({
            slot,
            name: build.sets.items[0]?.slots[slot]?.name ?? 'Nothing',
            kind: headOfItem(text).kind
          })),
          level: 40
        }
      },
      build: async () => build,
      inEnglish: itemInEnglish,
      changed: () => {}
    })
    desk.take(raw)
    await vi.waitFor(() => expect(desk.card()?.result).toBeTruthy(), { timeout: 30_000 })
    const card = desk.card()!
    return { values: values!, card, result: card.result! }
  }
  /** As the game copies what the person cannot use yet. */
  const unusable = (raw: string): string =>
    raw.replace(
      'Rarity: Rare',
      'Rarity: Rare\r\nYou cannot use this item. Its stats will be ignored\r\n--------'
    )

  beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'poe2-engine-other-set-'))
    const { pobRoot, harnessPath } = getPobEngineResourcePaths()
    const workerEntryPath = path.resolve(
      import.meta.dirname,
      '../engine/pob-engine-worker-entry.ts'
    )
    controller = new PobEngineController({
      spawnConfig: { pobRoot, harnessPath, isolatedDir: folder, workerEntryPath },
      idleTimeoutMs: 0
    })
    await controller.loadBuild(BUILD)
  }, 60_000)
  afterAll(async () => {
    await controller.close()
    await rm(folder, { recursive: true, force: true })
  })

  it.each([
    ['boots', copied('Boots', 'Straw Sandals', 90, '+150 to maximum Life'), 90],
    ['a body armour', copied('Body Armours', 'Tattered Robe', 65, '+200 to maximum Life'), 65]
  ])(
    'says the level first of %s that give one thing for another',
    async (_what, raw, asks) => {
      const { result } = await judge(raw)
      expect(result.answer).toBe('trade-off')
      expect(result.needs[0]).toEqual({ is: 'level', asks, has: 40 })
      const numbers = result.reasons.flatMap((one) => (one.is === 'number' ? [one.better] : []))
      expect(numbers).toContain(true)
      expect(numbers).toContain(false)
    },
    60_000
  )

  it.each([
    [
      'keep it for later',
      copied('Wands', 'Withered Wand', 72, '60% increased Spell Damage'),
      'better-later',
      { is: 'level', asks: 72, has: 40 }
    ],
    [
      'your call',
      copied('Boots', 'Straw Sandals', 1, '+150 to maximum Life'),
      'trade-off',
      { is: 'game' }
    ],
    [
      'a bad one',
      copied('Boots', 'Straw Sandals', 1, '+5 to maximum Mana'),
      'not-better',
      { is: 'game' }
    ],
    [
      'one the file of the build thinks can be used',
      copied('Wands', 'Withered Wand', 1, '60% increased Spell Damage'),
      'better-later',
      { is: 'game' }
    ]
  ])(
    'understands what the game says the person cannot use: %s',
    async (_what, raw, answer, need) => {
      const { card, result } = await judge(unusable(raw))
      expect(card.head).toMatchObject({ name: 'New Thing', unusable: true })
      expect(card.text).not.toContain('You cannot use')
      expect(result).toMatchObject({ answer, needs: [need], unread: null })
    },
    60_000
  )

  it.each([
    ['Waystones', 'Rare', 'Dire Route\r\nWaystone (Tier 5)'],
    ['Tablet', 'Magic', 'Breach Precursor Tablet of the Fox'],
    ['Stackable Currency', 'Currency', 'Exalted Orb'],
    ['Augment', 'Currency', 'Iron Rune'],
    ['Omen', 'Currency', 'Omen of Sinistral Alchemy'],
    ['Relics', 'Magic', 'Urn Relic of the Fox'],
    ['Map Fragments', 'Normal', 'Simulacrum']
  ])(
    'says of %s that nobody wears it, not that the text was cut',
    async (itemClass, rarity, name) => {
      const { result } = await judge(
        `Item Class: ${itemClass}\r\nRarity: ${rarity}\r\n${name}\r\n--------\r\nItem Level: 70`
      )
      expect(result).toMatchObject({ answer: 'cannot-tell', why: 'not-equipment' })
    }
  )

  it.each([
    ['Tower Shields', 'Splintered Tower Shield'],
    ['Targes', 'Hardwood Targe'],
    ['Crest Shields', 'Blazon Crest Shield']
  ])(
    'compares %s like the class they were before',
    async (itemClass, base) => {
      const mods = ['+60 to maximum Life', '+20% to Cold Resistance']
      const now = await judge(copied(itemClass, base, 1, ...mods))
      const before = await judge(copied('Shields', base, 1, ...mods))
      expect(now.values.judged.places[0]).toMatchObject({ slot: 'Weapon 2' })
      expect(now.values).toEqual(before.values)
      expect(now.result).toEqual(before.result)
      expect(now.card.head).toEqual(before.card.head)
    },
    60_000
  )

  it.each([
    ['Coin', "Prospero's Coin"],
    ['Transcendent Arm', 'Guarding Arm'],
    ['Transcendent Leg', 'Sturdy Leg'],
    ['A Class of Next Year', 'Guarding Arm']
  ])(
    'says of %s that its place is not known, not that it does not suit',
    async (itemClass, base) => {
      const { values, result } = await judge(copied(itemClass, base, 1, '+60 to maximum Life'))
      expect(values.judged.facts?.base).toBe(base)
      expect(result).toMatchObject({ answer: 'cannot-tell', why: 'unknown-place', place: null })
    },
    60_000
  )

  it('still says of a ring cut in the middle that the text may be cut', async () => {
    const { result } = await judge('Item Class: Rings\r\nRarity: Rare\r\nDoom Lo\r\n--------\r\nIt')
    expect(result).toMatchObject({ answer: 'cannot-tell', why: 'not-recognised' })
  })

  it('says of a belt without the Strength of the old one what is short, and not that it waits', async () => {
    const { result } = await judge(copied('Belts', 'Rawhide Belt', 1, '+90 to maximum Life'))
    expect(result.answer).toBe('better-later')
    expect(result.needs).toEqual([{ is: 'lack', what: 'str', missing: expect.any(Number) }])
  }, 60_000)

  it('does not compare with a piece of the build that the engine does not know', async () => {
    const { result } = await judge(copied('Amulets', 'Crimson Amulet', 1, '+20 to maximum Life'))
    expect(result).toMatchObject({
      answer: 'cannot-tell',
      why: 'worn-unknown',
      reasons: [],
      search: null
    })
    expect(result.wornUnknown).toContain('Old Charm')
  }, 60_000)

  it('does not know of a staff no skill uses in the second set, and of a bow it does', async () => {
    const staff = await judge(copied('Staves', 'Chiming Staff', 25, '60% increased Cast Speed'))
    expect(staff.result).toMatchObject({
      answer: 'cannot-tell',
      why: 'other-set',
      place: null,
      reasons: []
    })
    const bow = await judge(copied('Bows', 'Composite Bow', 20, '60% increased Physical Damage'))
    expect(bow.result.answer).toBe('other-build')
  }, 60_000)

  describe('with a skill of its own in each weapon set', () => {
    const skill = (name: string, id: string, sets: string): string =>
      `<Skill enabled="true" slot="" mainActiveSkill="1" includeInFullDPS="true" ${sets}><Gem nameSpec="${name}" gemId="Metadata/Items/Gem/SkillGem${id}" skillId="${id}Player" variantId="${id}" level="9" quality="0" count="1" enabled="true" enableGlobal1="true" enableGlobal2="true"/></Skill>`
    const withSkills = (second: string, swap: string): string =>
      BUILD.replace(
        /<SkillSet id="1">.*?<\/SkillSet>/,
        `<SkillSet id="1">${skill('Spark', 'Spark', 'set1="true" set2="false"')}${second}</SkillSet>`
      ).replace('name="Weapon 1 Swap" itemId="2"', `name="Weapon 1 Swap" itemId="${swap}"`)
    const arc = skill('Arc', 'Arc', 'set1="false" set2="true"')
    const damage = ({ reasons }: Pick<CopiedResult, 'reasons'>) =>
      reasons.flatMap((one) => (one.is === 'number' && one.what === 'damage' ? [one] : []))[0]

    afterAll(() => controller.loadBuild(BUILD))

    it('measures the staff of the second set by the skill of that set', async () => {
      await controller.loadBuild(withSkills(arc, '2'))
      const now = await controller.read(numbersWith(UNCHANGED_PLAN))
      const raw = copied('Staves', 'Chiming Staff', 25, '90% increased Cast Speed')
      const { result } = await judge(raw)
      expect(result).toMatchObject({
        answer: 'better',
        place: { slot: 'Weapon 1 Swap', skill: 'Arc' },
        also: null
      })
      const arcs = damage(result)!
      expect(arcs.better).toBe(true)
      expect(arcs.after).toBeGreaterThan(arcs.before * 1.05)
      // Not the damage of the main skill, and the build is as it was.
      expect(arcs.before).not.toBeCloseTo(now.damage!, 0)
      expect(await controller.read(numbersWith(UNCHANGED_PLAN))).toEqual(now)
      expect((await judge(raw)).result).toEqual(result)
    }, 60_000)

    it('tells of both weapon sets when it serves in both, each by its own skill', async () => {
      await controller.loadBuild(withSkills(arc, '1'))
      const { result } = await judge(
        copied('Wands', 'Withered Wand', 1, '90% increased Spell Damage')
      )
      const both = [result, result.also!]
      expect(both.map(({ answer }) => answer)).toEqual(['better', 'better'])
      expect(both.map(({ place }) => place)).toMatchObject([
        { slot: 'Weapon 1 Swap', skill: 'Arc' },
        { slot: 'Weapon 1', skill: null }
      ])
      const [first, second] = both.map((one) => damage(one)!)
      expect(first!.after).toBeGreaterThan(first!.before)
      expect(second!.after).toBeGreaterThan(second!.before)
      expect(first!.before).not.toBeCloseTo(second!.before, 0)
    }, 60_000)
  })

  const LINES = [
    ['Botas', 'Boots'],
    ['Sandálias de Palha', 'Straw Sandals'],
    ['Requer: Nível 1', 'Requires: Level 1'],
    ['+150 de vida máxima', '+150 to maximum Life'],
    ['Velocidade de movimento aumentada em 30%', '30% increased Movement Speed']
  ] as const
  const boots = (language: 0 | 1, ...more: string[]): string => {
    const [itemClass, base, asks, ...mods] = LINES.map((line) => line[language])
    const labels = [
      ['Classe do Item', 'Raridade: Raro', 'Nível do Item'],
      ['Item Class', 'Rarity: Rare', 'Item Level']
    ][language]!
    return [
      `${labels[0]}: ${itemClass}`,
      labels[1],
      'New Thing',
      base,
      '--------',
      asks,
      '--------',
      `${labels[2]}: 75`,
      '--------',
      ...mods,
      ...more
    ].join('\r\n')
  }

  it('says of an item of the game in Portuguese what it says of the same one in English', async () => {
    const english = await judge(boots(1))
    const portuguese = await judge(boots(0))
    expect(english.result).toMatchObject({ answer: 'better', missed: [] })
    expect(portuguese.values).toEqual(english.values)
    expect(portuguese.result).toEqual(english.result)
    // The AI reads this one; the person reads the names of their game.
    expect(portuguese.card.text).toBe(english.card.text.replaceAll('\r', ''))
    expect(portuguese.card.head).toEqual({
      ...english.card.head,
      said: { name: 'New Thing', base: 'Sandálias de Palha' }
    })
  }, 60_000)

  it('gives no verdict with a line it did not understand, and says which', async () => {
    const odd = 'Dança aumentada em 12%'
    const { result } = await judge(boots(0, odd))
    expect(result).toMatchObject({
      answer: 'cannot-tell',
      why: 'lines-missed',
      missed: [odd],
      reasons: [],
      withRunes: []
    })
  }, 60_000)

  it('says as always what does not depend on that line', async () => {
    const odd = 'Dança aumentada em 12%'
    const waystone = `Classe do Item: Pedras-guia\r\nRaridade: Raro\r\nRota\r\nPedra-guia (Nível 5)\r\n--------\r\n${odd}`
    expect((await judge(waystone)).result).toMatchObject({
      why: 'not-equipment',
      missed: [odd]
    })
  }, 60_000)
})

it('lets go of a copy still being read when another comes, or none is wanted', async () => {
  const waiting: ((said: { text: string; missed: string[] }) => void)[] = []
  const desk = createCopiedItemDesk({
    judge: async () => ({
      reading: { status: 'not-calculated', reason: 'engine-error' }
    }),
    build: async () => build,
    inEnglish: () => new Promise((resolve) => waiting.push(resolve)),
    changed: () => {}
  })
  const portuguese =
    'Classe do Item: Anéis\r\nRaridade: Raro\r\nA\r\nB\r\n--------\r\nNível do Item: 1'
  desk.take(portuguese)
  desk.take(copied('Rings', 'Sapphire Ring', 1))
  waiting[0]!({ text: 'Item Class: Boots\nRarity: Rare\nLate\nOne', missed: [] })
  await Promise.resolve()
  expect(desk.card()?.head.name).toBe('New Thing')
  desk.take(portuguese)
  desk.clear()
  waiting[1]!({ text: 'Item Class: Boots\nRarity: Rare\nLate\nOne', missed: [] })
  await Promise.resolve()
  expect(desk.card()).toBeNull()
})

it('brings the price of a unique only, by its name and base', async () => {
  const priceOf = vi.fn(() => ({ is: 'unknown' }) as const)
  const desk = createCopiedItemDesk({
    judge: async () => ({
      reading: { status: 'not-calculated', reason: 'engine-error' }
    }),
    build: async () => build,
    inEnglish: itemInEnglish,
    priceOf,
    changed: () => {}
  })
  const text = (rarity: string): string =>
    `Item Class: Rings\r\nRarity: ${rarity}\r\nPretend Loop\r\nSapphire Ring\r\n--------\r\nItem Level: 1`
  desk.take(text('Rare'))
  expect(desk.card()).not.toHaveProperty('price')
  expect(priceOf).not.toHaveBeenCalled()
  desk.take(text('Unique'))
  expect(desk.card()?.price).toEqual({ is: 'unknown' })
  await vi.waitFor(() => expect(desk.card()?.result).toBeTruthy())
  expect(desk.card()?.price).toEqual({ is: 'unknown' })
  expect(priceOf).toHaveBeenCalledExactlyOnceWith('Pretend Loop', 'Sapphire Ring')
  desk.clear()
})

it('takes the word of the game only for the character it was written of', async () => {
  const desk = createCopiedItemDesk({
    judge: async () => ({ reading: null, build }),
    build: async () => build,
    inEnglish: itemInEnglish,
    changed: () => {}
  })
  const text = copied('Rings', 'Sapphire Ring', 1).replace(
    'New Thing',
    'You cannot use this item. Its stats will be ignored\r\n--------\r\nNew Thing'
  )
  const needs = async (): Promise<unknown> => {
    await vi.waitFor(() => expect(desk.card()?.result).toBeTruthy())
    return desk.card()?.result?.needs
  }
  desk.playedChanged('rui')
  desk.take(text)
  expect(await needs()).toEqual([{ is: 'game' }])
  // The same one, with the build that did not open before.
  desk.playedChanged('rui')
  expect(await needs()).toEqual([{ is: 'game' }])
  desk.playedChanged('ana')
  expect(await needs()).toEqual([])
  // Of whoever copied it: a friend, in another program.
  desk.take(text, false)
  expect(await needs()).toEqual([])
  desk.clear()
})
