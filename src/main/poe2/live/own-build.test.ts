import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { CAMPAIGN } from '../../../shared/poe2/leveling'
import { personRewards, type PersonRewards } from '../../../shared/poe2/leveling/person-rewards'
import type { LiveState, OwnNumbers, WornPiece } from '../../../shared/poe2/live'
import { plannerGameDataReader } from '../build/planner-game-data'
import { parsePob2Xml } from '../build/pob-parser'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { Poe2BuildStore } from '../build/build-store'
import { PobEngineService } from '../engine/pob-engine-service'
import { ownBuildXml } from './own-build-xml'
import { ownCopied, type OwnForCopied } from './own-copied'
import { measuredOnce, ownNumbers } from './own-numbers'
import { ownOnlyXml } from './own-only-xml'
import { loadPassivePoints, type PassivePoints } from './passive-points'

const RING =
  'Item Class: Rings\nRarity: Rare\nPretend Loop\nSapphire Ring\n--------\n+500 to maximum Life'
const FIRST = [54447]
const gameData = plannerGameDataReader(getPobEngineResourcePaths().pobRoot)
let points: PassivePoints
/** Points of the real tree next to each other, from where the Witch begins. */
let way: number[]
let lich: number

beforeAll(async () => {
  points = await loadPassivePoints(getPobEngineResourcePaths().pobRoot)
  way = [...FIRST]
  while (way.length < 8) {
    const next = way
      .flatMap((id) => [...points.byId.get(id)!.near])
      .find((id) => !way.includes(id) && points.byId.get(id)?.ascendancy === null)
    way.push(next!)
  }
  way = way.slice(1)
  lich = [...points.byId.values()].find(
    ({ ascendancy, isAscendancyStart }) => ascendancy === 'lich' && !isAscendancyStart
  )!.id
})

const build = (second = ''): string => `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
<Build level="80" targetVersion="0_1" className="Witch" ascendClassName="None" mainSocketGroup="1"/>
<Tree activeSpec="2"><Spec title="a" treeVersion="1_0" classId="1" ascendClassId="0" nodes="${[...FIRST, way[0], way[1], way[6]].join(',')}"><WeaponSet1 nodes="${way[6]}"/></Spec>
<Spec title="b" treeVersion="1_0" classId="1" ascendClassId="3" nodes="${[...FIRST, ...way].join(',')}${second}"/></Tree>
<Skills activeSkillSet="1"><SkillSet id="1"/></Skills>
<Items activeItemSet="1"><ItemSet id="1"/><ItemSet id="2" title="two"/></Items>
<Config activeConfigSet="1"><ConfigSet id="1" title="Default"/></Config>
</PathOfBuilding2>`

describe('the build with what the person really has', () => {
  it('puts the points in the stage on the screen, and leaves the rest', () => {
    const taken = way.slice(0, 4)
    const { xml, withoutAscendancy } = ownBuildXml(build(), { spec: 1, itemSet: 2 }, taken, points)
    const { sets } = parsePob2Xml(xml, { kind: 'code', importedAt: '' })
    expect(withoutAscendancy).toBe(false)
    expect(sets).toMatchObject({ activeTreeIndex: 1, activeItemSetId: '2' })
    expect([...sets.trees[0]!.nodes].sort()).toEqual([...FIRST, ...taken].sort())
    expect(sets.trees[0]!.weaponSet1Nodes).toEqual([])
    expect(sets.trees[1]!.nodes).toHaveLength(8)
  })

  it('gives each point the attribute of their stage, or of the nearest stage that says one', () => {
    const [one, two, three] = way
    const chosen = (str = '', dex = ''): string =>
      `<Overrides><AttributeOverride strNodes="${str}" dexNodes="${dex}" intNodes=""/></Overrides>`
    const text = build()
      .replace('</Spec>', `${chosen(String(one))}</Spec>`)
      .replace(/(<Spec title="b"[^>]*)\/>/, `$1>${chosen(String(three), `${one},${two}`)}</Spec>`)
    const { xml } = ownBuildXml(text, { spec: 1 }, [one!, two!], points)
    const { sets } = parsePob2Xml(xml, { kind: 'code', importedAt: '' })
    // The third is not theirs, so it gives nothing yet.
    expect(sets.trees[0]!.attributeOverrides).toEqual({ str: [one], dex: [two], int: [] })
  })

  it('takes the ascendancy from another stage, or says it could not', () => {
    const taken = [way[0]!, lich]
    const with3 = ownBuildXml(build(`,${lich}`), { spec: 1 }, taken, points)
    const first = parsePob2Xml(with3.xml, { kind: 'code', importedAt: '' }).sets.trees[0]!
    expect(with3.withoutAscendancy).toBe(false)
    expect(first).toMatchObject({ ascendClassId: 3 })
    expect(first.nodes).toContain(lich)
    const without = ownBuildXml(build(), { spec: 1 }, taken, points)
    expect(without.withoutAscendancy).toBe(true)
    expect(without.xml).not.toContain(String(lich))
  })

  it('lends nothing of the build but the skills their level allows', async () => {
    const game = await gameData()
    const gem = (name: string, level: number): string => {
      const { gameId } = [...game.gems.values()].find((one) => one.name === name)!
      return `<Gem nameSpec="${name}" gemId="${gameId}" level="${level}"/>`
    }
    const whole = build()
      .replace(
        '<SkillSet id="1"/>',
        `<SkillSet id="1"><Skill>${gem('Lightning Arrow', 20)}${gem('Herald of Ice', 20)}</Skill></SkillSet>`
      )
      .replace('<ItemSet id="1"/>', `<Item id="7">${RING}</Item><ItemSet id="1"/>`)
      .replace(
        'title="Default"/>',
        'title="Default"><Input name="useFrenzy" boolean="true"/></ConfigSet>'
      )
    const own = { taken: way.slice(0, 2), points, className: 'witch', pieces: [] } as const
    const at = (level: number, withSkills = true): string =>
      ownOnlyXml(whole, { spec: 1 }, { ...own, level }, game, withSkills).xml
    const early = at(2)
    expect(early).not.toMatch(/Pretend Loop|useFrenzy|Herald of Ice/)
    expect(early).toMatch(/nameSpec="Lightning Arrow" gemId="[^"]+" level="1"/)
    expect(early).toContain('name="resistancePenalty" number="0"')
    expect(at(12)).toContain('nameSpec="Herald of Ice"')
    expect(at(12, false)).not.toContain('<Gem')
    expect(at(90)).toContain('name="resistancePenalty" number="-60"')
    // Theirs is another class: neither its skills nor the place where it begins.
    const monk = { ...own, level: 12, className: 'monk' } as const
    const other = ownOnlyXml(whole, { spec: 1 }, monk, game, true).xml
    expect(other).not.toContain('<Gem')
    const [spec] = parsePob2Xml(other, { kind: 'code', importedAt: '' }).sets.trees
    expect(spec!.nodes).toContain(points.startOf.get('monk'))
    expect(spec!.nodes).not.toContain(FIRST[0])
  })

  it('has no number of them before their first piece', async () => {
    const own = { taken: [], level: 2, pieces: [], points, className: null }
    const measure = ownNumbers({ borrowShown: () => Promise.reject(new Error('asked')) }, gameData)
    expect(await measure({}, own)).toEqual({ status: 'not-calculated', reason: 'no-pieces' })
  })

  // The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
  it.runIf(process.platform === 'win32')(
    'gives other numbers in the real engine',
    async () => {
      const root = await mkdtemp(path.join(tmpdir(), 'poe2-own-numbers-'))
      const buildStore = new Poe2BuildStore({ userDataDir: root })
      await buildStore.importText(build(), 'invented.xml')
      const service = new PobEngineService({
        buildStore,
        resourcePaths: {
          ...getPobEngineResourcePaths(),
          workerEntryPath: path.resolve(import.meta.dirname, '../engine/pob-engine-worker-entry.ts')
        },
        controllerOptions: { idleTimeoutMs: 0 }
      })
      try {
        const measure = ownNumbers(service, gameData)
        const taken = way.slice(0, 2)
        const NONE = { has: [], left: {} }
        let rewards: PersonRewards | undefined
        const every = {
          rewards: CAMPAIGN.rewards.map(({ id }) => id)
        } as unknown as LiveState['campaign']
        // Those with a choice give nothing while nobody knows which one.
        const ALL = personRewards({ campaign: every, character: null }, null)
        expect(ALL.left).toMatchObject({ fire: 5, cold: 5, lightning: 5 })
        expect(ALL.left.spirit ?? 0).toBe(0)
        const measured = (pieces: readonly WornPiece[], level: number) =>
          measure(
            { spec: 1, itemSet: 1 },
            { taken, level, pieces, points, className: 'witch', ...(rewards && { rewards }) }
          )
        const life = async (pieces: readonly WornPiece[], level: number) => {
          const found = await measured(pieces, level)
          return found.status === 'calculated'
            ? {
                life: found.stats.resources.life ?? 0,
                pieces: found.ownPieces,
                unread: found.unread
              }
            : found.reason
        }
        const least = { slot: 'Ring 1', text: RING.replace('+500', '+20') } as const
        const bare = await life([least], 20)
        expect(bare).toMatchObject({ pieces: 1, unread: [] })
        const { life: lowest } = bare as { life: number }
        const ringed = await life([{ slot: 'Ring 1', text: RING }], 20)
        expect(ringed).toEqual({ life: lowest + 480, pieces: 1, unread: [] })
        const unknown = RING.replace('Sapphire Ring', 'Invented Ring')
        const strangeRing = { slot: 'Ring 2', text: unknown } as const
        expect(await life([least, strangeRing], 20)).toEqual({
          life: lowest,
          pieces: 1,
          unread: ['Ring 2']
        })
        expect(((await life([least], 40)) as { life: number }).life).toBeGreaterThan(lowest)
        // The penalty where the level tells it, and the Spirit where every bonus that gives it is known.
        for (const [level, fire, spirit, known] of [
          [1, 0, null],
          [2, 0, null],
          [12, 0, null],
          [40, null, null],
          // At the end what the app counted shows, with the note that it may be more.
          [90, -60, 0],
          // Nobody has a bonus at level 1: known to have none, zero is their Spirit and no doubt.
          [1, 0, 0, NONE],
          [2, 0, 0, NONE],
          [12, 0, 0, NONE],
          [40, null, 0, NONE],
          [90, -60, 0, NONE],
          [90, -45, 110, ALL]
        ] as const) {
          rewards = known
          const found = (await measured([least], level)) as OwnNumbers & { status: 'calculated' }
          const { stats, rewardsUnknown } = found
          // Of all of them, those with a choice are still in doubt.
          expect(rewardsUnknown).toBe(known === NONE ? undefined : true)
          expect([level, stats.resistances.fire.value, stats.resources.spiritUnreserved]).toEqual([
            level,
            fire,
            spirit
          ])
        }
        rewards = undefined
        // Only the last one asked is worth the engine's time.
        expect(await Promise.all([life([least], 20), life([least], 20)])).toEqual([
          'replaced',
          bare
        ])
        // A copied ring against the one they kept, in their own place, with their own level.
        const kept = [{ slot: 'Ring 1', text: RING }] as const
        const own = { stage: { spec: 1, itemSet: 1 }, level: 20, points: null, pieces: kept }
        const still = new AbortController().signal
        const judge = (text: string, signal: AbortSignal, has: OwnForCopied = own) =>
          ownCopied(service)(text, signal, has)
        const small = RING.replace('Pretend', 'Small').replace('+500', '+20')
        const worse = await judge(small, still)
        const found = worse?.reading.status === 'calculated' ? worse.reading.values.judged : null
        expect(worse?.mine).toEqual(['Ring 1'])
        expect(found?.facts?.characterLevel).toBe(20)
        expect(found?.places.find(({ slot }) => slot === 'Ring 1')).toMatchObject({
          out: expect.stringContaining('Pretend Loop'),
          answer: 'not-better'
        })
        const same = await judge(RING, still)
        expect(same?.reading).toMatchObject({ values: { judged: { answer: 'same' } } })
        const walked = { ...own, points: { taken: way.slice(0, 2), all: points } }
        expect((await judge(small, still, walked))?.mine).toHaveLength(1)
        // None of theirs where a belt goes, or none the engine knows: nothing is compared.
        expect(await judge(RING.replace('Rings', 'Belts'), still)).toBeNull()
        const strange = [{ slot: 'Ring 1', text: unknown }] as const
        expect(await judge(small, still, { ...own, pieces: strange })).toBeNull()
        // The build itself stays as it was.
        expect(await buildStore.getCurrentXml()).toBe(build())
      } finally {
        await service.close()
        await rm(root, { recursive: true, force: true })
      }
    },
    60_000
  )

  it('measures once while nothing changes, and again after a failure', async () => {
    const answers = ['not-calculated', 'calculated', 'calculated'] as const
    let asked = 0
    const measure = measuredOnce(async () => ({ status: answers[asked++], reason: 'x' }) as never)
    const own = { level: 5, taken: [1], pieces: [], points, className: null }
    await measure(1, { spec: 1 }, own)
    await measure(1, { spec: 1 }, own)
    await Promise.all([measure(1, { spec: 1 }, own), measure(1, { spec: 1 }, own)])
    expect(asked).toBe(2)
    await measure(1, { spec: 1 }, { ...own, taken: [1, 2] })
    expect(asked).toBe(3)
  })
})
