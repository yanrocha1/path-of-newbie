import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { numbersIn, offerIn, type NumbersTable } from '../../../shared/poe2/build-tools'
import type { ItemSlot } from '../../../shared/poe2/highlight-targets'
import { Poe2BuildStore } from '../build/build-store'
import { decodePobCode } from '../build/pob-decode'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { spawnNodeForkEngineProcess, type PobEngineProcess } from '../engine/pob-engine-process'
import { PobEngineService } from '../engine/pob-engine-service'
import { supportGemReader } from '../swap/support-gems'
import { SwapDesk } from '../swap/swap-desk'
import { swapEngine } from '../swap/swap-engine'
import { toolsWith, type Workshop } from './build-tools-pretend.test-support'
import { tableValues } from './told-numbers'

const NODES = [50459, 13828, 1140, 15507, 48401, 10909, 16489, 3492]
const BUILD = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="60" targetVersion="0_1" className="Ranger" mainSocketGroup="1" viewMode="TREE"><PlayerStat stat="Life" value="1"/></Build>
  <Tree activeSpec="1"><Spec title="R" treeVersion="1_0" classId="2" ascendClassId="1" nodes="${NODES.join(',')}"/></Tree>
  <Skills activeSkillSet="1"><SkillSet id="1"><Skill enabled="true" mainActiveSkill="1" includeInFullDPS="true"><Gem nameSpec="Lightning Arrow" gemId="Metadata/Items/Gems/SkillGemLightningArrow" skillId="LightningArrowPlayer" variantId="LightningArrow" level="12" quality="0" count="1" enabled="true" enableGlobal1="true" enableGlobal2="true"/></Skill></SkillSet></Skills>
  <Items activeItemSet="1"><Item id="1">Rarity: RARE
Storm Song
Composite Bow
Implicits: 0
45% increased Physical Damage</Item><Item id="2">Rarity: RARE
Full Quiver
Broadhead Quiver
Implicits: 0
Adds 10 to 20 Lightning Damage to Attacks</Item><ItemSet id="1"><Slot name="Weapon 1" itemId="1"/><Slot name="Weapon 2" itemId="2"/></ItemSet></Items>
  <Config activeConfigSet="1"><ConfigSet id="1" title="Default"/></Config>
</PathOfBuilding2>`

/** Three invented pieces, as they are copied in the game. */
const PIECES: readonly (readonly [ItemSlot, string, string])[] = [
  [
    'ring1',
    'Ring 1',
    'Item Class: Rings\nRarity: Rare\nNew Loop\nSapphire Ring\n--------\n+55 to maximum Life\n+30% to Fire Resistance'
  ],
  [
    'boots',
    'Boots',
    'Item Class: Boots\nRarity: Rare\nSlow Step\nRawhide Boots\n--------\n+40 to maximum Life\n+20 to Dexterity'
  ],
  [
    'weapon',
    'Weapon 1',
    'Item Class: Bows\nRarity: Rare\nLoud Song\nComposite Bow\n--------\n90% increased Physical Damage\nAdds 10 to 20 Physical Damage'
  ]
]
const CHANGES = PIECES.map(([, slot, text]) => ({ kind: 'item', slot, text }))

type Bench = Pick<Workshop, 'store' | 'offers' | 'ask' | 'tools'> & {
  readonly service: PobEngineService
  /** Its process ends at once, as when Windows ends it. */
  readonly fall: () => Promise<number> | undefined
}

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
describe.runIf(process.platform === 'win32')('the tools of the AI with the real engine', () => {
  it('gives the numbers of three pieces swapped one by one by the cards of the app', () =>
    withBench(async ({ store, service, ask, offers }) => {
      const tried = await ask('try_changes', { options: [{ name: 'Pieces', changes: CHANGES }] })
      expect(tried.ok, tried.text).toBe(true)
      const { now, options } = tableIn(tried.text)
      expect(now.values).toEqual(await calculated(service))
      const draft = options[0]?.draft
      const id = offerIn((await ask('offer_build', { build: draft, name: 'Pieces' })).text) ?? ''
      expect(await store.getCurrentXml()).toBe(BUILD)

      const { pobRoot } = getPobEngineResourcePaths()
      const desk = new SwapDesk({
        store,
        engine: swapEngine(service),
        readSupports: supportGemReader(pobRoot),
        readTree: (version) => service.getTreeData(version)
      })
      for (const [slot, , itemText] of PIECES) {
        const checked = await desk.check({
          id: slot,
          suggestion: { kind: 'item', slot },
          itemText,
          attribute: null,
          calculate: true
        })
        expect(checked).toMatchObject({ status: 'ready' })
        expect(await desk.accept(slot)).toMatchObject({ status: 'accepted' })
      }
      const byCards = await calculated(service)
      expect(options[0]?.values).toEqual(byCards)
      expect(byCards.life).toBeGreaterThan(now.values.life ?? 0)
      expect(byCards.main_skill_dps).toBeGreaterThan(now.values.main_skill_dps ?? 0)

      // The code it gives is of that same build.
      await store.importText(decodePobCode((await offers.code(id))!), 'offered.xml')
      expect(await calculated(service)).toEqual(byCards)
    }))

  it('lets who copied an item go first, and still answers', () =>
    withBench(async ({ service, ask }) => {
      await ask('see_build', {})
      const ended: string[] = []
      const asked = ask('try_changes', {
        options: [61, 62, 63, 64].map((value) => ({ changes: [{ kind: 'level', value }] }))
      }).then((answer) => (ended.push('AI'), answer))
      await new Promise((done) => setTimeout(done, 50))
      await service.borrow(async () => null).then(() => ended.push('item'))
      const { ok, text } = await asked
      expect(ok, text).toBe(true)
      expect(ended).toEqual(['item', 'AI'])
    }))

  it('answers after its engine falls half way', () =>
    withBench(async ({ service, ask, fall }) => {
      await ask('see_build', {})
      let loans = 0
      const lend = service.borrowAside
      Object.assign(service, {
        borrowAside: ((loan, ...rest) =>
          lend(
            (engine, ...given) => {
              loans += 1
              if (loans === 1) {
                void fall()
              }
              return loan(engine, ...given)
            },
            ...rest
          )) as typeof lend
      })
      const { ok, text } = await ask('try_changes', { changes: CHANGES })
      expect(ok, text).toBe(true)
      expect(loans).toBeGreaterThan(1)
      expect(tableIn(text).options[0]?.values.life).toBeGreaterThan(0)
    }))

  it('ends at once with Stop, and the engine serves the next one who asks', () =>
    withBench(async ({ service, ask, tools }) => {
      await ask('see_build', {})
      const asked = ask('try_changes', {
        options: [71, 72, 73, 74].map((value) => ({ changes: [{ kind: 'level', value }] }))
      })
      await new Promise((done) => setTimeout(done, 100))
      const pressed = performance.now()
      tools.stop('chat')
      expect((await asked).text).toContain('pressed Stop')
      expect(performance.now() - pressed).toBeLessThan(200)
      await service.borrow(async () => null)
      expect((await ask('see_build', {})).ok).toBe(true)
      expect(tableIn((await ask('see_build', {})).text).now.values).toEqual(
        await calculated(service)
      )
    }))

  it('refuses an item that does not exist, and changes nothing', () =>
    withBench(async ({ store, ask }) => {
      const text = 'Rarity: Rare\nGhost\nMoonlit Doughnut\n--------\n+5 to maximum Life'
      const refused = await ask('try_changes', { changes: [{ kind: 'item', slot: 'Belt', text }] })
      expect(refused).toMatchObject({
        ok: false,
        text: expect.stringContaining('not an item the engine knows')
      })
      expect(await store.getCurrentXml()).toBe(BUILD)
    }))

  it('begins a build from nothing, goes on with it, and keeps and takes it back by the click', () =>
    withBench(async ({ store, ask, offers }) => {
      const made = await ask('new_build', {
        class: 'Ranger',
        ascendancy: 'Deadeye',
        main_skill: 'Lightning Arrow',
        level: 60
      })
      expect(made.ok, made.text).toBe(true)
      const [first = ''] = /draft-\d+/.exec(made.text) ?? []
      const next = await ask('try_changes', { build: first, changes: CHANGES })
      expect(next.ok, next.text).toBe(true)
      const { now, options } = tableIn(next.text)
      expect(now).toMatchObject({ of: 'new', level: 60, skill: 'Lightning Arrow' })
      expect(options[0]?.values.main_skill_dps).toBeGreaterThan(0)
      const draft = options[0]?.draft
      const id = offerIn((await ask('offer_build', { build: draft, name: 'Begun' })).text) ?? ''
      // Of the same class, it is a path of the build in use.
      const [{ id: build } = { id: '' }] = await store.listKept()
      expect(await offers.keep(id)).toEqual({ ok: true })
      expect(await offers.list(build)).toHaveLength(2)
      expect(await store.getCurrentXml()).toBe(BUILD)
      expect(await offers.remove(build, id)).toEqual({ ok: true })
      expect(await offers.list(build)).toHaveLength(1)
    }))
})

const tableIn = (text: string): NumbersTable => {
  const table = numbersIn(text)
  if (!table) {
    throw new Error(`no table in: ${text}`)
  }
  return table
}

async function calculated(service: PobEngineService): Promise<ReturnType<typeof tableValues>> {
  const found = await service.getCalculated()
  if (found.status !== 'calculated') {
    throw new Error(`not calculated: ${JSON.stringify(found)}`)
  }
  return tableValues(found.stats)
}

async function withBench(run: (bench: Bench) => Promise<void>): Promise<void> {
  const root = await mkdtemp(path.join(tmpdir(), 'poe2-tools-engine-'))
  const store = new Poe2BuildStore({ userDataDir: root })
  await store.importText(BUILD, 'invented.xml')
  let engine: PobEngineProcess | null = null
  const service = new PobEngineService({
    buildStore: store,
    resourcePaths: {
      ...getPobEngineResourcePaths(),
      workerEntryPath: path.resolve(import.meta.dirname, '../engine/pob-engine-worker-entry.ts')
    },
    controllerOptions: { idleTimeoutMs: 0 },
    spawnProcess: (config) => (engine = spawnNodeForkEngineProcess(config))
  })
  const { tools, offers } = toolsWith({
    store,
    engine: { borrowAside: (...asked) => service.borrowAside(...asked) },
    readTree: (version) => service.getTreeData(version)
  })
  try {
    await run({
      fall: () => engine?.terminate(),
      store,
      service,
      offers,
      tools,
      ask: async (tool, args, chat = 'chat') => {
        const began = performance.now()
        const answer = await tools.run(tool, args, chat)
        console.info(`${tool}: ${Math.round(performance.now() - began)} ms`)
        return answer
      }
    })
  } finally {
    await service.close()
    await rm(root, { recursive: true, force: true })
  }
}
