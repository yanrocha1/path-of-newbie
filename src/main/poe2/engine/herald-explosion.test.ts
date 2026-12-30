import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { HeraldPace, Poe2CalculatedStats } from '../../../shared/poe2/engine'
import {
  bothDamages,
  shownDamageSkill,
  shownNumbers
} from '../../../shared/poe2/engine/shown-numbers'
import { calculatedNumbersSummary } from '../../../shared/poe2/build/summary-numbers'
import { reasonsFor } from '../../../shared/poe2/copied-item/copied-reasons'
import { parsePob2Xml } from '../build/pob-parser'
import { measuredBeside, skillLeft } from '../build-tools/main-skill-said'
import type { MeasuredBuild } from '../build-tools/measure-build'
import { readCopiedPiece } from './build-copied-piece'
import { PobEngineController } from './pob-engine-controller'
import { getPobEngineResourcePaths } from './pob-engine-paths'

const gem = (name: string, level: number, id = name.replaceAll(' ', '')): string =>
  `<Gem nameSpec="${name}" gemId="Metadata/Items/Gems/SkillGem${id}" skillId="${id}Player" variantId="${id}" level="${level}" quality="0" enabled="true" enableGlobal1="true" enableGlobal2="true" count="1"/>`

/** The way to Chaos Inoculation and to the points of Decay, and the one that gives the Herald. */
const WAY =
  '44683,10364,55342,17248,53960,8975,61196,56045,11604,17088,16387,51741,57821,31765,59538,47976,14446,61403,56349,74,32771'
const DECAY = '53756,21377,45922,2226'
const HERALD = '34817'
const PLAIN = ['Adds 50 to 60 Physical Damage']

/** An invented Monk. */
const build = ({
  nodes = [WAY, DECAY, HERALD],
  gems = [gem('Whirling Assault', 18)],
  mods = [],
  weapon = 'Gothic Quarterstaff',
  isSummed = false
}: {
  readonly nodes?: readonly string[]
  readonly gems?: readonly string[]
  readonly mods?: readonly string[]
  readonly weapon?: string
  /** The person marked the skills in "Include in Full DPS". */
  readonly isSummed?: boolean
} = {}): string => `<?xml version="1.0"?>
<PathOfBuilding2>
<Build level="90" targetVersion="0_1" className="Monk" ascendClassName="Acolyte of Chayula" mainSocketGroup="1" viewMode="TREE"/>
<Tree activeSpec="1"><Spec title="Main" treeVersion="1_0" classId="10" ascendClassId="3" ascendancyInternalId="Monk3" nodes="${nodes.join(',')}"/></Tree>
<Skills activeSkillSet="1"><SkillSet id="1">${gems.map((one) => `<Skill enabled="true" includeInFullDPS="${isSummed}" mainActiveSkill="1">${one}</Skill>`).join('')}</SkillSet></Skills>
<Items activeItemSet="1"><Item id="1">Rarity: RARE
Test Weapon
${weapon}
Implicits: 0
${['50% increased Chaos Damage', '20% increased Attack Speed', ...mods].join('\n')}</Item><ItemSet id="1"><Slot name="Weapon 1" itemId="1"/></ItemSet></Items>
<Config activeConfigSet="1"><ConfigSet id="1" title="Default"></ConfigSet></Config>
</PathOfBuilding2>`

describe.runIf(process.platform === 'win32')('the explosion of Herald of Chayula', () => {
  let folder: string
  let controller: PobEngineController
  let pace: HeraldPace | null = null
  const measured = async (xml: string): Promise<Poe2CalculatedStats> =>
    (await controller.loadBuild(xml)).data.stats

  beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'poe2-herald-'))
    const { pobRoot, harnessPath } = getPobEngineResourcePaths()
    const workerEntryPath = path.resolve(import.meta.dirname, 'pob-engine-worker-entry.ts')
    controller = new PobEngineController({
      spawnConfig: { pobRoot, harnessPath, isolatedDir: folder, workerEntryPath },
      idleTimeoutMs: 0,
      heraldPace: () => pace
    })
  }, 60_000)
  afterAll(async () => {
    await controller.close()
    await rm(folder, { recursive: true, force: true })
  })

  it('is the damage of the build, as worked out by hand', async () => {
    pace = null
    const stats = await measured(build())
    const { herald } = stats.offence
    expect(shownDamageSkill(stats)).toBe('Herald of Chayula')
    expect(herald).toMatchObject({ source: 'Whirling Assault', level: 20, full: 1076, rest: 0.6 })
    // The gem applies 108 at level 20, and those four points give 92% increased Decay.
    const perHit = 108 * 1.92
    // 50% of the staff and 21% of the tree; 14% to crit, for twice the damage.
    const scale = (1 + 0.5 + 0.21) * (1 + 0.14 * (2 - 1))
    expect(herald!.decayPerHit).toBeCloseTo(perHit, 6)
    expect(herald!.scale).toBeCloseTo(scale, 4)
    // Measured the other way in the engine, with "Adds 1000 to 1000 Chaos Damage to Attacks" and with 11000.
    expect(herald!.scale).toBeCloseTo((21443.4 - 1949.4) / 10_000, 4)
    // The first tenth of a second by which 1,076 of Decay are there, and the explosion itself.
    const { hits, cycle } = herald!
    expect(cycle).toBeCloseTo(Math.ceil((1076 / (perHit * hits!) + 0.6) * 10) / 10, 6)
    const explosion = perHit * hits! * (cycle! - 0.6) * scale
    expect(herald!.explosion! / explosion).toBeCloseTo(1, 4)
    expect(shownNumbers(stats).damage).toBe(Math.round(explosion / cycle!))
  }, 60_000)

  it('goes by the cycle and the hits the person said, for the attack they said it of', async () => {
    pace = { skill: 'Whirling Assault', cycle: 6, hits: 4 }
    const said = await measured(build())
    // 207.36 x 4 x 5.4 = 4,478.976 of Decay; x 1.9494 / 6.
    expect(said.offence.herald!.stored).toBeCloseTo(4478.976, 2)
    expect(shownNumbers(said).damage).toBe(1455)
    pace = { skill: 'Ice Strike', cycle: 6, hits: 4 }
    expect((await measured(build())).offence.herald!.cycle).toBeCloseTo(14.7, 6)
    pace = null
  }, 60_000)

  it('counts neither flat damage of the weapon nor a Herald that is not there', async () => {
    const plain = (await measured(build())).offence.herald!
    const flat = await measured(build({ mods: ['Adds 1000 to 1000 Chaos Damage'] }))
    expect(flat.offence.herald!.scale).toBeCloseTo(plain.scale, 4)
    const without = await measured(build({ nodes: [WAY, DECAY] }))
    expect(without.offence.herald).toBeUndefined()
    expect(shownDamageSkill(without)).toBe('Whirling Assault')
  }, 60_000)

  it('never hides an attack that does more, and says the explosion beside it', async () => {
    const strong = ['Adds 2000 to 3000 Physical Damage']
    const [spark] = DECAY.split(',')
    const attack = shownNumbers(await measured(build({ nodes: [WAY, DECAY], mods: strong }))).damage
    expect(attack).toBeGreaterThan(1000)
    for (const points of ['', `${spark},`, `${DECAY},`]) {
      const stats = await measured(build({ nodes: [WAY, points + HERALD], mods: strong }))
      expect(shownNumbers(stats).damage).toBe(attack)
      expect(shownDamageSkill(stats)).toBe('Whirling Assault')
      expect(stats.offence.herald!.isShown).toBe(false)
      expect(stats.offence.herald!.damagePerSecond).toBeGreaterThan(10)
    }
    // The worst point of all really reads "30% reduced Damage": none takes nearly everything away.
    await measured(build({ nodes: [WAY, `${spark},${HERALD}`], mods: strong }))
    const { adds } = (await controller.read((send) =>
      send({ op: 'nodeValues', params: {} as never })
    )) as { readonly adds: readonly { readonly gain: { readonly damage: number } }[] }
    expect(Math.min(...adds.map(({ gain }) => gain.damage))).toBeGreaterThan(-0.4)
    expect(Math.max(...adds.map(({ gain }) => gain.damage))).toBeGreaterThan(0)
  }, 60_000)

  it('never calls better a weapon that raises one of the two and takes from the other unsaid', async () => {
    const lines = (physical: number, chaos: number): readonly string[] => [
      `Adds ${physical} to ${physical} Physical Damage`,
      '20% increased Attack Speed',
      '+3000 to Accuracy Rating',
      `${chaos}% increased Chaos Damage`
    ]
    await measured(build({ mods: ['Adds 249 to 249 Physical Damage', '+3000 to Accuracy Rating'] }))
    const ATTACK = 'Whirling Assault'
    const EXPLOSION = 'Herald of Chayula'
    // The attack does 180 today, and the explosion 179.
    for (const [physical, chaos, answer, said] of [
      [1, 60, 'not-better', [[ATTACK, 180, 10]]],
      [124, 65, 'not-better', [[ATTACK, 180, 70]]],
      [273, 1, 'not-better', [[EXPLOSION, 179, 128]]],
      [199, 60, 'not-better', [[ATTACK, 180, 129]]],
      [
        500,
        1,
        'trade-off',
        [
          [ATTACK, 180, 492],
          [EXPLOSION, 179, 128]
        ]
      ],
      [249, 90, 'better', [[EXPLOSION, 179, 221]]]
    ] as const) {
      const raw = [
        'Item Class: Quarterstaves',
        'Rarity: Rare',
        'New Staff',
        'Gothic Quarterstaff',
        '--------',
        'Item Level: 80',
        '--------',
        ...lines(physical, chaos)
      ].join('\n')
      const { judged, numbers } = await controller.read((send) => readCopiedPiece(send, raw))
      expect([physical, judged.answer]).toEqual([physical, answer])
      const { reasons } = reasonsFor(judged, null, numbers, null)
      expect(
        reasons.map((one) =>
          one.is === 'number' ? [one.skill, Math.round(one.before), Math.round(one.after)] : one
        )
      ).toEqual(said)
    }
  }, 90_000)

  it.each([
    ['the explosion becomes the bigger', [249, 0], [199, 10], [180, 129], [179, 190]],
    ['only the explosion grows', [249, 0], [249, 40], [180, 180], [179, 221]],
    ['the attack becomes the bigger', [238, 0], [249, 0], [168, 180], [179, 179]]
  ] as const)(
    'never says that the main skill left when %s',
    async (_, from, then, attack, explosion) => {
      const told = async ([physical, chaos]: readonly [number, number]) => {
        const xml = build({
          mods: [
            `Adds ${physical} to ${physical} Physical Damage`,
            '+3000 to Accuracy Rating',
            ...(chaos > 0 ? [`${chaos}% increased Chaos Damage`] : [])
          ]
        })
        const stats = await measured(xml)
        const read: MeasuredBuild = {
          stats,
          penalty: null,
          chaosImmune: false,
          worn: new Set(),
          emptyRunes: []
        }
        const text = { xml, build: parsePob2Xml(xml, { kind: 'code', importedAt: '' }) }
        return { text, read, both: bothDamages(stats)!, shown: shownDamageSkill(stats) }
      }
      const [was, is] = [await told(from), await told(then)]
      expect([was, is].map(({ both }) => Math.round(both.attack!))).toEqual(attack)
      expect([was, is].map(({ both }) => Math.round(both.explosion))).toEqual(explosion)
      expect(was.shown).not.toBe(is.shown)
      expect([was, is].map(({ read }) => read.stats.phase.mainSkill)).toEqual([
        'Whirling Assault',
        'Whirling Assault'
      ])
      const before = { from: was.text, before: was.read }
      expect(skillLeft(before, { chosen: is.text, measured: is.read })).toEqual([])
      const asked: (number | undefined)[] = []
      await measuredBeside(before, is.text, async (group) => (asked.push(group), is.read))
      expect(asked).toEqual([undefined])
    },
    60_000
  )

  it('gives a point of Decay its worth also to who hits much harder than the explosion', async () => {
    const strong = ['Adds 2000 to 3000 Physical Damage']
    await measured(build({ mods: strong }))
    const { removes } = (await controller.read((send) =>
      send({ op: 'nodeValues', params: {} as never })
    )) as {
      readonly removes: readonly {
        readonly name: string
        readonly gain: { readonly damage: number }
      }[]
    }
    const decay = removes.filter(({ name }) => name === 'Decay')
    expect(decay).not.toHaveLength(0)
    expect(decay.every(({ gain }) => gain.damage < -0.001 && gain.damage > -0.05)).toBe(true)
  }, 60_000)

  it('says the same of every build opened after the first, also in a sum the person chose', async () => {
    for (let opened = 0; opened < 3; opened += 1) {
      const stats = await measured(build({ isSummed: true }))
      expect(shownNumbers(stats).damage).toBe(143)
      expect(shownDamageSkill(stats)).toBe('Herald of Chayula')
    }
  }, 60_000)

  it('keeps the hit of a skill the engine only counts in part, and says so', async () => {
    for (const [name, id, weapon] of [
      ['Blood Hunt', 'BloodHunt', 'Hardwood Spear'],
      ['Vine Arrow', 'VineArrow', 'Crude Bow'],
      ['Toxic Growth', 'ToxicGrowth', 'Crude Bow']
    ] as const) {
      for (const isSummed of [false, true]) {
        const stats = await measured(
          build({ nodes: [WAY], gems: [gem(name, 15, id)], mods: PLAIN, weapon, isSummed })
        )
        expect(stats.offence).toMatchObject({ unknown: 'stored', unknownSkill: name })
        expect(shownNumbers(stats).damage).toBeGreaterThan(0)
        expect(JSON.stringify(calculatedNumbersSummary(stats))).toContain('Say it is a part')
      }
    }
  }, 60_000)

  it('misses no chaos resistance with Chaos Inoculation', async () => {
    const stats = await measured(build({ mods: ['-56% to Chaos Resistance'] }))
    expect(stats.resources.life).toBe(1)
    expect(stats.resistances.chaos).toMatchObject({ value: -56, max: 75 })
    expect(shownNumbers(stats)).not.toHaveProperty('chaos')
    expect(calculatedNumbersSummary(stats).resistances).toMatchObject({
      chaos: expect.stringContaining('immune')
    })
    const mods = (await controller.read((send) =>
      send({ op: 'modValues', params: { slot: 'Weapon 1', cursor: 0 } as never })
    )) as { readonly keep: { readonly resistances: Readonly<Record<string, number>> } }
    expect(mods.keep.resistances.chaos).toBe(0)
  }, 60_000)
})
