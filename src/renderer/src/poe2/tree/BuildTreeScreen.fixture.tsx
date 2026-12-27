// The whole app around the two maps, with an invented build and the Atlas file the app ships.
import { defineFixture } from '../../component-fixtures/component-fixture'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import {
  pathTo,
  readAtlasPackage,
  type AtlasPackage,
  type AtlasPackageTree
} from '../../../../shared/poe2/atlas'
import treeAddress from '../../../../../resources/poe2-trees/1_0.json?url'
import atlasEnglish from '../../../../../resources/poe2-atlas/en.json?url'
import atlasPortuguese from '../../../../../resources/poe2-atlas/pt-BR.json?url'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { NO_PROFILE } from '../atlas/atlas-saved'
import { atlasOwner } from '../atlas/atlas-owner'
import { useCampaign } from '../atlas/campaign'
import { Poe2Shell } from '../shell/Poe2Shell'
import { useShellPlace } from '../shell/shell-place'
import type { TabId } from '../shell/tabs'
import { pretendMain } from '../playing/pretend-main.fixture-data'
import { inventedBuild, inventedWitch } from './invented-build.test-fixture'

/** The way to so many of a tree's named points, from the points already there. */
function walked(tree: AtlasPackageTree, placed: readonly number[], count: number): number[] {
  const all = [...placed]
  const named = Object.values(tree.nodes).filter(({ point }) => point === 'notable')
  for (let made = 0; made < count; made += 1) {
    const ways = named
      .filter(({ id }) => !all.includes(id))
      .map(({ id }) => pathTo(tree, all, id) ?? [])
      .filter(({ length }) => length > 0)
      .sort((a, b) => a.length - b.length)
    all.push(...(ways[0] ?? []))
  }
  return all.slice(placed.length)
}

function keptPoints(trees: readonly AtlasPackageTree[], owner: string): object {
  const kept = trees.slice(0, 3).map((tree, index) => {
    const placed = walked(tree, [], index === 0 ? 5 : index)
    const steps = walked(tree, placed, 3).map((point) => ({ point }))
    const name = { text: 'Invented route', safe: true }
    const plan = { tree: tree.id, name, origin: 'own', parts: [{ steps }] }
    return [tree.id, { placed, options: {}, passed: [], plan, past: [] }]
  })
  const answers = { profile: NO_PROFILE, goals: [] }
  const atlas = { label: 'Witch · Lich', trees: Object.fromEntries(kept), answers }
  return { atlases: { a: atlas }, of: { [owner]: 'a' }, guessed: {} }
}

function app(tab: TabId, buildOf = inventedBuild): ReturnType<typeof defineFixture> {
  return defineFixture({
    setup: () => {
      const asked = new URLSearchParams(window.location.search)
      const readTree = async (): Promise<Poe2CompactTree> => (await fetch(treeAddress)).json()
      const readAtlas = async (address: string): Promise<AtlasPackage> => {
        const read = readAtlasPackage(await (await fetch(address)).text())
        if (!read.ok) {
          throw new Error('The Atlas file of the app does not open')
        }
        return read.atlas
      }
      pretendMain({
        poe2Engine: { getTreeData: readTree },
        poe2Build: { getCurrent: async () => buildOf(await readTree()) },
        poe2Atlas: {
          getData: async () => ({
            en: await readAtlas(atlasEnglish),
            pt: await readAtlas(atlasPortuguese)
          }),
          readPoints: async () => ({
            text: JSON.stringify(
              keptPoints(
                (await readAtlas(atlasEnglish)).trees,
                atlasOwner(buildOf(await readTree())).exact[0] ?? ''
              )
            ),
            hasDamaged: false
          })
        }
      })
      Reflect.set(window.api, 'preflight', {
        ...window.api.preflight,
        refreshAgents: async () => ({ agents: ['opencode'] }),
        detectAgents: async () => ['opencode']
      })
      const nothing = (): Promise<never> => Promise.reject(new Error('ENOENT'))
      window.api.fs = { ...window.api.fs, readFile: nothing, stat: nothing }
      window.api.app = { ...window.api.app, getFloatingTerminalCwd: async () => '/invented' }
      usePoe2Preferences.setState({
        setupDone: true,
        readyToPlaySeen: true,
        language: asked.get('language') === 'en' ? 'en' : 'pt',
        gameLanguage: asked.get('game') === 'pt' ? 'pt' : 'en',
        character: 'build',
        build: 'invented'
      })
      useShellPlace.setState({ tab })
      useCampaign.setState({ answer: 'done' })
    },
    render: () => (
      <div style={{ position: 'fixed', inset: 0 }}>
        <Poe2Shell />
      </div>
    )
  })
}

export const tree = app('tree')
export const treeAtLevel2 = app('tree', (data) => inventedWitch(data, 2))
export const treeAtLevel12 = app('tree', (data) => inventedWitch(data, 12))
export const treeAtLevel45 = app('tree', (data) => inventedWitch(data, 45))
export const treeWithLongNames = app('tree', (data) => inventedWitch(data, 95, 'long'))
export const treeAtLevel95 = app('tree', (data) => inventedWitch(data, 95))
export const atlas = app('atlas')
