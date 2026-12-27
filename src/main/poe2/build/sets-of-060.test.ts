// A build with points of each set of weapons, kept by 0.6.0 before the app told the two apart.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { setPath } from '../../../shared/poe2/live/set-path'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import { openSavedData } from '../saved-data/open-saved-data'
import { POE2_APP_IDENTITY } from '../../../shared/poe2/app-identity'
import { Poe2BuildStore } from './build-store'

const folder = mkdtempSync(path.join(os.tmpdir(), 'poe2-sets-of-060-'))
afterEach(() => rmSync(folder, { recursive: true, force: true }))

it('opens with its two sets, without being brought again', async () => {
  const example = path.join(import.meta.dirname, '../saved-data/examples/0.4.0/poe2-build.json')
  const saved = JSON.parse(readFileSync(example, 'utf8'))
  const tree = JSON.parse(
    readFileSync(
      path.resolve(import.meta.dirname, '../../../../resources/poe2-trees/1_0.json'),
      'utf8'
    )
  ) as Poe2CompactTree
  const spec = saved.sets.trees.at(-1)
  const ends = (spec.nodes as number[]).filter((id) => {
    const node = tree.nodes[String(id)]
    return node?.kind === 'small' && !node.ascendancy
  })
  const [one, two] = [ends.slice(-6, -3), ends.slice(-3)]
  Object.assign(spec, { weaponSet1Nodes: one, weaponSet2Nodes: two })
  const specs = (saved.xml as string).split('<Spec ')
  const inFile = `<WeaponSet1 nodes="${one.join(',')}"/><WeaponSet2 nodes="${two.join(',')}"/>`
  specs.push(
    specs
      .pop()!
      .replace(/<WeaponSet[12]\b[^>]*\/>/g, '')
      .replace(
        /^([^>]*?)(\/?)>/,
        (_, head, isEmpty) => `${head}>${inFile}${isEmpty ? '</Spec>' : ''}`
      )
  )
  saved.xml = specs.join('<Spec ')
  writeFileSync(path.join(folder, 'poe2-build.json'), JSON.stringify(saved))

  const ask = async (): Promise<'close'> => 'close'
  expect(await openSavedData({ folder, version: POE2_APP_IDENTITY.version, ask })).toBe(true)
  const build = (await new Poe2BuildStore({ userDataDir: folder }).getSaved())!.build
  expect(build.sets.trees.at(-1)).toMatchObject({ weaponSet1Nodes: one, weaponSet2Nodes: two })
  const taken = build.sets.trees.at(-1)!.nodes
  const { counts } = setPath(build, tree, { level: 100, taken })!
  expect(counts).toMatchObject({ one: 3, two: 3, points: counts.every + 3 })
})
