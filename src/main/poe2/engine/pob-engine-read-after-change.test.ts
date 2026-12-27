import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { deflateSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { Poe2BuildStore } from '../build/build-store'
import { getPobEngineResourcePaths } from './pob-engine-paths'
import { PobEngineService } from './pob-engine-service'

const codeOf = (level: number): string =>
  deflateSync(
    Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="${level}" targetVersion="0_1" className="Ranger" mainSocketGroup="1"/>
  <Tree activeSpec="1"><Spec title="R" treeVersion="1_0" classId="2" ascendClassId="1" nodes="50459,13828"/></Tree>
  <Skills activeSkillSet="1"><SkillSet id="1"><Skill enabled="true" mainActiveSkill="1" includeInFullDPS="true"><Gem nameSpec="Lightning Arrow" gemId="Metadata/Items/Gems/SkillGemLightningArrow" skillId="LightningArrowPlayer" level="12" enabled="true"/></Skill></SkillSet></Skills>
  <Items activeItemSet="1"><ItemSet id="1"/></Items>
  <Config activeConfigSet="1"><ConfigSet id="1" title="Default"/></Config>
</PathOfBuilding2>`)
  ).toString('base64url')

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
it.runIf(process.platform === 'win32')(
  'never gives the numbers of the build that was there before',
  async () => {
    const userDataDir = await mkdtemp(path.join(tmpdir(), 'poe2-engine-read-'))
    const store = new Poe2BuildStore({ userDataDir })
    const service = new PobEngineService({
      buildStore: store,
      resourcePaths: {
        ...getPobEngineResourcePaths(),
        workerEntryPath: path.resolve(import.meta.dirname, 'pob-engine-worker-entry.ts')
      },
      controllerOptions: { idleTimeoutMs: 0 }
    })
    const levelRead = async (): Promise<unknown> => {
      const read = await service.getCalculated()
      return read.status === 'calculated' ? read.stats.phase.level : read.reason
    }
    try {
      await store.importCode(codeOf(45))
      expect(await levelRead()).toBe(45)
      await store.importCode(codeOf(60))
      expect(await levelRead()).toBe(60)
    } finally {
      await service.close()
      await rm(userDataDir, { recursive: true, force: true })
    }
  },
  60_000
)
