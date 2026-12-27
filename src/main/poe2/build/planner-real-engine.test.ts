import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, it } from 'vitest'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { PobEngineService } from '../engine/pob-engine-service'
import { Poe2BuildStore } from './build-store'
import { plannerGameDataReader } from './planner-game-data'

const paths = getPobEngineResourcePaths()

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
it.runIf(process.platform === 'win32')(
  'reads the game’s ids and is calculated by the engine, each stage at its last level',
  async () => {
    const plannerData = plannerGameDataReader(paths.pobRoot)
    const game = await plannerData()
    expect(game.ascendancies.get('Witch3')).toMatchObject({
      className: 'Witch',
      ascendancy: 'Lich'
    })
    expect(game.nodes.size).toBeGreaterThan(5_000)
    expect(game.uniques.get('abyssus')?.base).toBe('Goliath Greathelm')

    // An invented path: each point next to the one before, from where the witch begins.
    const witch = [...game.starts].find(([, names]) => names.includes('Witch'))?.[0] ?? 0
    const byId = new Map(
      [...game.nodes].map(([stringId, node]) => [node.id, { stringId, ...node }])
    )
    const taken = new Set([witch])
    const way: string[] = []
    let attributes = 0
    for (const from of taken) {
      for (const node of byId.values()) {
        if (
          way.length < 24 &&
          node.links.includes(from) &&
          !taken.has(node.id) &&
          !game.starts.has(node.id)
        ) {
          taken.add(node.id)
          way.push(node.stringId)
          attributes += node.isAttribute ? 1 : 0
        }
      }
    }
    const text = JSON.stringify({
      name: 'Invented',
      ascendancy: 'Witch3',
      passives: way.map((id, index) => ({
        id,
        level_interval: [index < 10 ? 1 : 30, 100],
        additional_text: 'Allocate Intelligence'
      })),
      skills: [
        {
          id: 'Metadata/Items/Gems/SkillGemContagion',
          support_skills: ['Metadata/Items/Gems/SupportGemSwiftAffliction']
        }
      ],
      inventory_slots: [{ inventory_id: 'Helm1', unique_name: 'Abyssus' }]
    })

    const userDataDir = await mkdtemp(path.join(tmpdir(), 'poe2-planner-'))
    const store = new Poe2BuildStore({ userDataDir, plannerData })
    const service = new PobEngineService({
      buildStore: store,
      resourcePaths: {
        ...paths,
        workerEntryPath: path.resolve(import.meta.dirname, '../engine/pob-engine-worker-entry.ts')
      },
      controllerOptions: { idleTimeoutMs: 0 }
    })
    try {
      const build = await store.importText(text, 'Invented.build')
      expect(build.sets.trees.map(({ title }) => title)).toEqual(['Level 1-29', 'Level 30-100'])
      expect(build.sets.trees[1]?.attributeOverrides.int).toHaveLength(attributes)
      const whole = await service.getCalculated()
      const early = await service.selectPhase({
        spec: 1,
        itemSet: 1,
        skillSet: 1,
        configSet: 1,
        level: 29
      })
      if (whole.status !== 'calculated' || early.status !== 'calculated') {
        throw new Error('not calculated')
      }
      expect(whole.stats.phase).toMatchObject({
        className: 'Witch',
        ascendancy: 'Lich',
        level: 100
      })
      expect(early.stats.phase.level).toBe(29)
      expect(whole.stats.resources.life ?? 0).toBeGreaterThan(early.stats.resources.life ?? 0)
      expect(whole.stats.defences.armour ?? 0).toBeGreaterThan(0)
      expect(
        whole.stats.offence.skills.length + (whole.stats.offence.combinedDps ?? 0)
      ).toBeGreaterThan(0)
      // Kept with the build: the second screen reads the order from here, also after a restart.
      const again = await new Poe2BuildStore({ userDataDir }).getCurrent()
      expect(again?.source.kind === 'planner' && again.source.plan.points).toHaveLength(way.length)
    } finally {
      await service.close()
      await rm(userDataDir, { recursive: true, force: true })
    }
  },
  60_000
)
