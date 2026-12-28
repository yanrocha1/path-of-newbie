import type { Poe2Build } from '../../../shared/poe2/build'
import type { Poe2EnginePhaseSnapshot } from '../../../shared/poe2/engine'
import type { Poe2CompactTree, Poe2TreeNode } from '../../../shared/poe2/tree'
import { parsePob2Xml } from '../build/pob-parser'
import { normalizeEngineSnapshot } from '../engine/pob-engine-stats-normalize'
import type { SupportGem, SupportGems } from './support-gems'
import type { SwapEngine, SwapStep } from './swap-engine'
import type { SwapWatched } from './swap-watch'

/** For the tests: an invented build, an invented corner of the tree and an engine that only counts. */
export const PRETEND_XML = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="42" className="Witch" ascendClassName="Lich" mainSocketGroup="1" targetVersion="0_1">
    <PlayerStat stat="Life" value="1"/>
    <PlayerStat stat="Mana" value="77"/>
  </Build>
  <!-- <Items activeItemSet="9"> kept as it is -->
  <Items activeItemSet="1" note="a &amp; b">
    <Item id="3">
Rarity: RARE
Old Loop
Sapphire Ring
+10 to maximum Life</Item>
    <Item id="7">
Rarity: RARE
Old Focus
Twig Focus</Item>
    <ItemSet id="1" weaponSet="1"><Slot name="Ring 1" itemId="3"/><Slot itemId="7" name="Weapon 2"/></ItemSet>
  </Items>
  <Skills activeSkillSet="2">
    <SkillSet id="1"><Skill enabled="true"/></SkillSet>
    <SkillSet id="2">
      <Skill enabled="true" removed="true"><Gem nameSpec="Despair" gemId="Metadata/Items/Gems/SkillGemDespair"/></Skill>
      <Skill enabled="true" includeInFullDPS="false" label='nodes="1" itemId="2"'>
        <Gem nameSpec="Contagion" level="14" quality="5" enabled="true" gemId="Metadata/Items/Gems/SkillGemContagion" skillId="ContagionPlayer"/>
        <Gem nameSpec="Swift Affliction I" level="1" quality="0" enabled="true" gemId="Metadata/Items/Gem/SupportGemSwift" skillId="SupportSwift"/>
      </Skill>
      <Skill enabled="false"><Gem nameSpec="Essence Drain" gemId="Metadata/Items/Gems/SkillGemEssenceDrain"/></Skill>
    </SkillSet>
  </Skills>
  <Tree activeSpec="2">
    <Spec treeVersion="0_4" nodes="1,2"/>
    <Spec treeVersion="0_4" title="nodes='9'" nodes="1,2,3,4,5"><WeaponSet1 nodes="5"/><Overrides><AttributeOverride strNodes="2" dexNodes="" intNodes=""/></Overrides></Spec>
  </Tree>
  <Notes>As &lt;they&gt; wrote it</Notes>
</PathOfBuilding2>
`

const node = (
  id: number,
  name: string,
  kind: Poe2TreeNode['kind'],
  edges: readonly number[],
  ascendancy?: string
): Poe2TreeNode => ({
  id,
  x: 0,
  y: 0,
  name,
  kind,
  stats: [],
  edges,
  ...(ascendancy ? { ascendancy } : {})
})

const NODES = [
  node(1, 'WITCH', 'class-start', [2, 6]),
  node(2, 'Attribute', 'small', [1, 3]),
  node(3, 'Old Branch', 'notable', [2, 4]),
  node(4, 'Mana', 'small', [3, 5]),
  node(5, 'Old Leaf', 'notable', [4]),
  node(6, 'Attribute', 'small', [1, 7, 9]),
  node(7, 'Attribute', 'small', [6, 8]),
  node(8, 'New Power', 'notable', [7, 10]),
  node(9, 'Big Change', 'keystone', [6, 10]),
  node(10, 'Life', 'small', [8, 9, 11]),
  node(11, 'Twice', 'notable', [10]),
  node(12, 'Twice', 'notable', [10]),
  node(13, 'Titan Power', 'notable', [], 'Titan'),
  node(14, 'Island', 'notable', [])
]
export const PRETEND_TREE: Poe2CompactTree = {
  schemaVersion: 1,
  version: '0_4',
  source: 'pretend',
  bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
  nodes: Object.fromEntries(NODES.map((one) => [String(one.id), one]))
}

const support = (name: string, id: string): [string, SupportGem] => [
  name.toLowerCase(),
  {
    gemId: `Metadata/Items/Gems/SkillGem${id}Support`,
    name,
    gameId: `Metadata/Items/Gems/SupportGem${id}`,
    variantId: `${id}Support`,
    skillId: `Support${id}Player`
  }
]
export const PRETEND_SUPPORTS: SupportGems = new Map([
  support('Swift Affliction I', 'Swift'),
  support('Magnified Area II', 'Magnified')
])

/** What the pretend engine keeps of a build: enough for two different builds to read differently. */
type Counted = {
  nodes: Set<number>
  attributes: { str: number[]; dex: number[]; int: number[] }
  groups: string[][]
  worn: Record<string, string>
  ids: Record<string, number>
}

function counted(xml: string): Counted {
  const build: Poe2Build = parsePob2Xml(xml, { kind: 'code', importedAt: '' })
  const { sets } = build
  const spec = sets.trees[sets.activeTreeIndex - 1]!
  const { str, dex, int } = spec.attributeOverrides
  const slots = sets.items.find(({ id }) => id === sets.activeItemSetId)!.slots
  return {
    nodes: new Set(spec.nodes),
    attributes: { str: [...str], dex: [...dex], int: [...int] },
    // The first group of the pretend build is one the engine leaves out.
    groups: sets.skills
      .find(({ id }) => id === sets.activeSkillSetId)!
      .groups.slice(1)
      .map(({ gems }) => gems.map(({ name }) => name)),
    worn: Object.fromEntries(
      Object.entries(slots).map(([slot, item]) => [slot, item.lines.join()])
    ),
    ids: Object.fromEntries(Object.entries(slots).map(([slot, item]) => [slot, Number(item.id)]))
  }
}

function snapshot(build: Counted): Poe2EnginePhaseSnapshot {
  const lines = Object.values(build.worn).join()
  const life = 1000 + Number(/\+(\d+) to maximum Life/.exec(lines)?.[1] ?? 0)
  const { str, dex, int } = build.attributes
  return normalizeEngineSnapshot({
    stats: {
      phase: {
        mainSkill: 'Contagion',
        mainSocketGroup: 1,
        allocatedNodeCount: build.nodes.size
      },
      resources: {
        life: life + str.length * 10,
        energyShield: int.length * 7,
        spiritUnreserved: 0
      },
      attributes: {
        str: str.length * 5,
        dex: dex.length * 5,
        int: int.length * 5,
        reqStr: 0,
        reqDex: 0,
        reqInt: 12
      },
      resistances: { fire: { value: 40 }, cold: { value: -12 } },
      offence: {
        damageSource: 'player',
        fullDps: 0,
        combinedDps: 500.4 + build.groups.flat().join().length
      }
    },
    equipped: Object.fromEntries(
      Object.entries(build.ids).map(([slot, id]) => [slot, { id, name: '', base: '', rarity: '' }])
    ),
    undoDepth: 0
  })
}

/** Each point of Intelligence slows the pretend character; Magnified Area cuts the duration. */
function watched(build: Counted): SwapWatched {
  const speed = 1.3 - build.attributes.int.length * 0.1
  const isShort = build.groups.flat().includes('Magnified Area II')
  const now = { '=EffectiveMovementSpeedMod': speed, '=DurationMod': isShort ? 0.8 : 1 }
  const floors = Object.fromEntries(
    Object.entries(now).map(([name, value]) => [name, value * 0.99])
  )
  return { now, floors, chaosImmune: false }
}

function take(build: Counted, step: SwapStep): void {
  if (step.op === 'node') {
    const { nodeId, action } = step.params
    if (action === 'alloc') {
      build.nodes.add(nodeId)
      if (PRETEND_TREE.nodes[String(nodeId)]?.name === 'Attribute') {
        build.attributes.str.push(nodeId)
      }
      return
    }
    // All that hangs from it in the pretend tree has a bigger number, up to the leaf.
    for (const id of build.nodes) {
      if (id >= nodeId && id <= 5) {
        build.nodes.delete(id)
        build.attributes.str = build.attributes.str.filter((one) => one !== id)
      }
    }
  } else if (step.op === 'item') {
    const { slot, raw } = step.params
    build.worn[slot] = raw.split('\n').slice(3).join()
    build.ids[slot] = 99
    if (raw.includes('Staff')) {
      delete build.worn['Weapon 2']
      delete build.ids['Weapon 2']
    }
  } else {
    const { group, index, gemId } = step.params
    const name = [...PRETEND_SUPPORTS.values()].find((gem) => gem.gemId === gemId)?.name
    build.groups[group - 1]!.splice(index - 1, 1, ...(name ? [name] : []))
  }
}

export type PretendEngine = SwapEngine & { asked: SwapStep[]; readings: number }

export function pretendEngine(change: Partial<SwapEngine> = {}): PretendEngine {
  const engine: PretendEngine = {
    asked: [],
    readings: 0,
    measure: async (xml, _phase, { steps }) => {
      const build = counted(xml)
      const [before, watchedBefore] = [snapshot(build), watched(build)]
      engine.asked.push(...steps)
      steps.forEach((step) => take(build, step))
      return {
        before,
        after: snapshot(build),
        unseen: { manaCost: null, unread: [] },
        watched: { before: watchedBefore, after: watched(build) },
        own: []
      }
    },
    read: async (_saved, xml) => {
      engine.readings += 1
      return snapshot(counted(xml))
    },
    readWatched: async (_saved, xml) => {
      engine.readings += 1
      const build = counted(xml)
      return { reading: snapshot(build), watched: watched(build) }
    },
    ...change
  }
  return engine
}
