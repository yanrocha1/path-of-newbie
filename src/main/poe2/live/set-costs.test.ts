import { expect, it } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import { parsePob2Xml } from '../build/pob-parser'
import { countSets, placedIn } from '../../../shared/poe2/live/weapon-sets'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import { pretendLog, PRETEND_POINTS } from './live-pretend.test-support'
import { readLogLines } from './log-lines'
import { rebuildCharacters } from './rebuild-characters'
import { treePointsOf } from './said-count'
import { withSets } from './set-costs'

const buildOf = (weaponSet1Nodes: number[], weaponSet2Nodes: number[]): Poe2Build =>
  ({
    source: { kind: 'file', importedAt: '' },
    character: { level: 1 },
    sets: {
      trees: [
        { index: 1, title: '', nodes: [101, 102, 103, 104], weaponSet1Nodes, weaponSet2Nodes }
      ],
      items: [],
      skills: [],
      configs: [],
      activeTreeIndex: 1
    }
  }) as unknown as Poe2Build

it('does not count again a point the log tells once for each set', () => {
  const log = pretendLog().opened().entered().level('Ana', 'Witch', 2).take('w1')
  log.level('Ana', 'Witch', 3).take('w2').take('w2').level('Ana', 'Witch', 4).take('w3', 'w4')
  const events = readLogLines(log.text(), (name) => `id-${name}`).filter(
    (event) => event.kind !== 'odd' && event.kind !== 'death' && event.kind !== 'area'
  )
  const read = rebuildCharacters(events, PRETEND_POINTS, { characters: {}, owners: {} })
  expect(read).toMatchObject({ doubt: null, characters: [{ taken: [101, 102, 103, 104] }] })
  const [ana] = read.characters
  expect(treePointsOf(ana!, PRETEND_POINTS)).toBe(4)
  expect(treePointsOf(ana!, withSets(PRETEND_POINTS, buildOf([103], [104]), 4))).toBe(3)
  expect(withSets(PRETEND_POINTS, buildOf([], []), 4)).toBe(PRETEND_POINTS)
})

it('reads the two sets of a file of Path of Building, and their cost', () => {
  const ids = Array.from({ length: 64 }, (_, at) => at + 101)
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
<Build level="42" targetVersion="0_1" className="Witch" ascendClassName="None" mainSocketGroup="1"/>
<Tree activeSpec="1"><Spec title="a" treeVersion="1_0" classId="1" ascendClassId="0" nodes="${ids.join(',')}"><WeaponSet1 nodes="${ids.slice(42, 53).join(',')}"/><WeaponSet2 nodes="${ids.slice(53).join(',')}"/></Spec></Tree>
<Skills activeSkillSet="1"><SkillSet id="1"/></Skills>
<Items activeItemSet="1"><ItemSet id="1"/></Items>
<Config activeConfigSet="1"><ConfigSet id="1" title="Default"/></Config>
</PathOfBuilding2>`
  const build = parsePob2Xml(xml, { kind: 'file', importedAt: '', fileName: 'invented.xml' })
  const nodes = ids.map((id) => [
    id,
    { id, x: 0, y: 0, kind: 'small', name: '', stats: [], edges: [] }
  ])
  const tree = { nodes: Object.fromEntries(nodes) } as Poe2CompactTree
  expect(countSets(placedIn(tree, build.sets.trees[0]!))).toEqual({
    every: 42,
    one: 11,
    two: 11,
    points: 53
  })
})
