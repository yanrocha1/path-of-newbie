import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { UNCHANGED_PLAN } from '../../../shared/poe2/engine'
import type { OwnSlot, WornPiece } from '../../../shared/poe2/live'
import type { WeaponSet } from '../../../shared/poe2/live'
import { Poe2BuildStore } from '../build/build-store'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { PobEngineService } from '../engine/pob-engine-service'
import { dressedAs } from './dress-engine'
import type { SaidAttributes } from './own-attributes'
import { ownNumbers } from './own-numbers'
import { loadPassivePoints, type PassivePoints } from './passive-points'

/** Another copy of the engine, for where the one of Windows does not open. */
const ELSEWHERE = process.env.POE2_TEST_POB_ROOT
const MONK = 44683

const FALLING_THUNDER = `<Gem nameSpec="Falling Thunder" gemId="Metadata/Items/Gems/SkillGemFallingThunder" variantId="FallingThunder" level="15" quality="0" enabled="true" enableGlobal1="true" enableGlobal2="true" count="1"/>`

const build = (tree = `nodes="${MONK}"/>`, gem = FALLING_THUNDER): string => `<PathOfBuilding2>
  <Build level="90" targetVersion="0_1" className="Monk" ascendClassName="None" mainSocketGroup="1"/>
  <Tree activeSpec="1"><Spec title="Main" treeVersion="1_0" classId="10" ascendClassId="0" ${tree}</Tree>
  <Skills activeSkillSet="1"><SkillSet id="1"><Skill enabled="true" mainActiveSkill="1">${gem}</Skill></SkillSet></Skills>
  <Items activeItemSet="1"><ItemSet id="1"/></Items>
</PathOfBuilding2>`

const piece = (slot: OwnSlot, kind: string, base: string, ...lines: string[]): WornPiece => ({
  slot,
  text: `Item Class: ${kind}\nRarity: Rare\nDoom Loop\n${base}\n--------\nItem Level: 80\n--------\n${['+20 to maximum Life', ...lines].join('\n')}`
})
const STAFF = piece('Weapon 1', 'Quarterstaves', 'Warding Quarterstaff')
const SWORD = piece('Weapon 1', 'Two Hand Swords', 'Cursed Blade')
const MACE = piece('Weapon 1 Swap', 'Two Hand Maces', 'Aberrant Sledge')
const STAGE = { spec: 1, itemSet: 1, skillSet: 1, configSet: 1 }

describe.runIf(process.platform === 'win32' || ELSEWHERE)('the attributes of the person', () => {
  let folder: string
  let points: PassivePoints
  /** The nearest to where the monk begins, each one next to another. */
  let tree: readonly number[]
  let service: PobEngineService
  let withoutGems: PobEngineService
  const services: PobEngineService[] = []
  const paths = getPobEngineResourcePaths()

  const opened = async (xml: string): Promise<PobEngineService> => {
    const buildStore = new Poe2BuildStore({ userDataDir: path.join(folder, `${services.length}`) })
    await buildStore.importText(xml, 'monk.xml')
    const one = new PobEngineService({
      buildStore,
      ...(ELSEWHERE && { enabled: true }),
      resourcePaths: {
        ...paths,
        ...(ELSEWHERE && { pobRoot: ELSEWHERE }),
        workerEntryPath: path.resolve(import.meta.dirname, '../engine/pob-engine-worker-entry.ts')
      },
      controllerOptions: { idleTimeoutMs: 0 }
    })
    services.push(one)
    return one
  }
  const isAttribute = (id: number): boolean => points.byId.get(id)?.isAttribute === true

  beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'poe2-own-attributes-'))
    points = await loadPassivePoints(paths.pobRoot)
    const near = new Set([MONK])
    for (const id of near) {
      for (const next of points.byId.get(id)?.near ?? []) {
        const point = points.byId.get(next)
        if (point && !point.ascendancy && !point.isReward && near.size < 110) {
          near.add(next)
        }
      }
    }
    tree = [...near]
    service = await opened(build())
    withoutGems = await opened(build(undefined, ''))
  }, 30_000)
  afterAll(async () => {
    await Promise.all(services.map((one) => one.close()))
    await rm(folder, { recursive: true, force: true })
  })

  const own = async (
    pieces: readonly WornPiece[],
    more: {
      readonly taken?: readonly number[]
      readonly weaponSet?: WeaponSet
      readonly said?: SaidAttributes
      readonly of?: PobEngineService
    } = {}
  ) => {
    const found = await ownNumbers(more.of ?? service)(
      { ...STAGE, weaponSet: more.weaponSet ?? 1 },
      {
        level: 90,
        taken: more.taken ?? tree,
        className: 'monk',
        pieces,
        points,
        said: more.said ?? null
      }
    )
    if (found.status !== 'calculated') {
      throw new Error(found.reason)
    }
    const { str, dex, int, reqStr, reqDex, reqInt } = found.stats.attributes
    return {
      str: str!,
      dex: dex!,
      int: int!,
      mana: found.stats.resources.mana,
      asked: { str: reqStr ?? 0, dex: reqDex ?? 0, int: reqInt ?? 0 },
      ...found.attributes!
    }
  }
  type Own = Awaited<ReturnType<typeof own>>
  const isMet = ({ str, dex, int, asked }: Own): boolean =>
    str >= asked.str && dex >= asked.dex && int >= asked.int

  it('count every point of any attribute, where what they use asks for it', async () => {
    const free = tree.filter(isAttribute).length
    expect(free).toBeGreaterThan(20)
    const mine = await own([STAFF])
    expect(mine.free).toBe(free)
    expect(mine.fixed.str).toBeGreaterThanOrEqual(7)
    const { fixed } = mine
    // None of them is lost: they are all in one of the three.
    expect(mine.str + mine.dex + mine.int - fixed.str - fixed.dex - fixed.int).toBe(5 * free)
    expect(mine.asked).toMatchObject({ dex: 127 })
    expect(isMet(mine)).toBe(true)
  }, 60_000)

  it('are not thrown away by one point the game’s log lost', async () => {
    const [, first, second] = tree
    const whole = await own([STAFF])
    const cut = await own([STAFF], { taken: tree.filter((id) => id !== first && id !== second) })
    expect(cut.free).toBeGreaterThanOrEqual(whole.free - 2)
    expect(cut.fixed.dex + cut.fixed.int).toBeGreaterThan(22)
  }, 60_000)

  it.each([
    ['Two Hand Axes', 'Vile Greataxe'],
    ['Bows', 'Heartwood Shortbow'],
    ['Claws', 'Talon Claw'],
    ['Crossbows', 'Conscripted Instrument'],
    ['Daggers', 'Winged Dagger'],
    ['Flails', 'Abyssal Flail'],
    ['One Hand Maces', 'Akoyan Club'],
    ['Two Hand Maces', 'Aberrant Sledge'],
    ['Quarterstaves', 'Warding Quarterstaff'],
    ['Spears', 'Temple Spear'],
    ['Two Hand Swords', 'Cursed Blade'],
    ['Talismans', 'Jade Talisman']
  ])(
    'never are short for the weapon in hand: %s',
    async (kind, base) => {
      const weapon = piece('Weapon 1', kind, base)
      const many = await own([weapon], { of: withoutGems })
      expect(Math.max(...Object.values(many.asked))).toBeGreaterThan(60)
      expect(isMet(many)).toBe(true)
      // With no tree to pay for it the game still let them wear it.
      expect(isMet(await own([weapon], { taken: [MONK], of: withoutGems }))).toBe(true)
    },
    60_000
  )

  it('serve both sets of weapons at once', async () => {
    const [first, second] = [
      await own([STAFF, MACE], { weaponSet: 1 }),
      await own([STAFF, MACE], { weaponSet: 2 })
    ]
    for (const { str, dex } of [first, second]) {
      expect(str).toBeGreaterThanOrEqual(163)
      expect(dex).toBeGreaterThanOrEqual(127)
    }
  }, 60_000)

  it('keep the choices a code brings', async () => {
    const free = tree.filter(isAttribute)
    const chosen = await opened(
      build(
        `nodes="${tree.join(',')}"><Overrides><AttributeOverride strNodes="${free.join(',')}" dexNodes="" intNodes=""/></Overrides></Spec>`
      )
    )
    const mine = await own([STAFF], { of: chosen })
    expect(mine.free).toBe(0)
    expect(mine.str).toBe(mine.fixed.str)
    expect(mine.str).toBeGreaterThanOrEqual(7 + 5 * free.length)
  }, 60_000)

  it('of a planner’s file without choices are not nothing either', async () => {
    const plain = await opened(build(`nodes="${tree.join(',')}"/>`))
    const read = await plain.selectPhase({ ...STAGE, level: 90 })
    const { str, dex, int } = read.status === 'calculated' ? read.stats.attributes : {}
    const free = tree.filter(isAttribute).length
    expect((str ?? 0) + (dex ?? 0) + (int ?? 0)).toBeGreaterThanOrEqual(29 + 5 * free)
  }, 60_000)

  it('go by what the person read, and count another piece on top of it', async () => {
    const ring = piece('Ring 1', 'Rings', 'Ruby Ring', '+30 to Strength')
    const bare = await own([STAFF, ring])
    const said: SaidAttributes = {
      beyond: {
        str: 90 - bare.fixed.str,
        dex: 200 - bare.fixed.dex,
        int: 150 - bare.fixed.int
      },
      counted: tree.filter(isAttribute)
    }
    expect(await own([STAFF, ring], { said })).toMatchObject({ str: 90, dex: 200, int: 150 })
    const other = piece('Ring 1', 'Rings', 'Ruby Ring', '+12 to Dexterity')
    expect(await own([STAFF, other], { said })).toMatchObject({ str: 60, dex: 212, int: 150 })
  }, 60_000)

  it('are what the person typed, whatever a gem of the build asks', async () => {
    const plain = piece('Weapon 1', 'Quarterstaves', 'Wrapped Quarterstaff')
    const typed = { str: 7, dex: 41, int: 34 }
    const measured = async (of: PobEngineService) => {
      const { fixed } = await own([plain], { taken: [MONK], of })
      return own([plain], {
        taken: [MONK],
        of,
        said: {
          beyond: {
            str: typed.str - fixed.str,
            dex: typed.dex - fixed.dex,
            int: typed.int - fixed.int
          },
          counted: []
        }
      })
    }
    const mine = await measured(service)
    expect(mine).toMatchObject({ ...typed, asked: { dex: 62, int: 62 } })
    expect(mine.mana).toBe((await measured(withoutGems)).mana)
    // The staff they wear is still proof, and the gem still is not.
    const worn = await own([STAFF], { taken: [MONK] })
    expect(worn.dex).toBe(127)
    expect(worn.int).toBeLessThan(worn.asked.int)
  }, 60_000)

  it('say how much is missing only when no way of placing the points reaches it', async () => {
    const lacking = async (taken: readonly number[], pieces: readonly WornPiece[], raw: string) => {
      const found = await service.borrowAs(
        dressedAs({ stage: STAGE, level: 90, points: { taken, all: points }, pieces, lent: false }),
        new AbortController().signal,
        async (engine) => {
          const before = (await engine.read((send) => send({ op: 'checkUp' }))) as Facts
          await engine.swapItem({ slot: 'Weapon 1', raw })
          return { before, after: (await engine.read((send) => send({ op: 'checkUp' }))) as Facts }
        }
      )
      if ('reason' in found) {
        throw new Error(found.reason)
      }
      return found
    }
    type Facts = { readonly attributes: { readonly str: { now: number; need?: number } } }
    const sword = SWORD.text
    const rich = await lacking(tree, [STAFF], sword)
    expect(rich.after.attributes.str.need).toBe(79)
    expect(rich.after.attributes.str.now).toBeGreaterThanOrEqual(79)
    const poor = await lacking([MONK], [STAFF], sword)
    expect(poor.before.attributes.str.need ?? 0).toBeLessThanOrEqual(poor.before.attributes.str.now)
    expect((poor.after.attributes.str.need ?? 0) - poor.after.attributes.str.now).toBe(72)
  }, 60_000)

  it('miss what a piece gave, once it comes off', async () => {
    const ring = piece('Ring 1', 'Rings', 'Ruby Ring', '+60 to Strength')
    const lacks = async (taken: readonly number[]) => {
      const dressed = dressedAs({
        stage: STAGE,
        level: 90,
        points: { taken, all: points },
        pieces: [SWORD, ring],
        lent: false
      })
      const found = await service.borrowAs(dressed, new AbortController().signal, (engine) =>
        engine.read((send) =>
          send({
            op: 'measurePlans',
            params: {
              plans: [
                {
                  ...UNCHANGED_PLAN,
                  items: [{ slot: 'Ring 1', raw: piece('Ring 1', 'Rings', 'Ruby Ring').text }]
                }
              ]
            }
          })
        )
      )
      return found as {
        readonly results?: readonly { readonly lacks?: { readonly str?: number } }[]
      }
    }
    // With the tree there are points to put there instead; with none there is nothing to do.
    expect((await lacks(tree)).results?.[0]?.lacks?.str ?? 0).toBe(0)
    expect((await lacks([MONK])).results?.[0]?.lacks?.str).toBe(60)
  }, 60_000)
})
