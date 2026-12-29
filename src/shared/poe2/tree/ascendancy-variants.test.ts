import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'
import type { Poe2CompactTree } from './tree-types'
import { ABYSSAL_LICH, differsByLich, hasAbyssalLich, treeFor } from './ascendancy-variants'

const RESOURCES = path.resolve(__dirname, '../../../../resources')
const DATA = path.join(RESOURCES, 'pob-engine/pob/src/TreeData')

type Said = { readonly name: string | undefined; readonly stats: readonly string[] }

/** Path of Building writes one key in each line, with a tab for each table it is inside of. */
function saidAt(block: string, depth: number): Said {
  const tabs = '\t'.repeat(depth)
  const stats = block.split(`\n${tabs}stats={\n`)[1]?.split(`\n${tabs}}`)[0] ?? ''
  return {
    name: block.match(new RegExp(`\\n${tabs}name="(.*)"`))?.[1],
    stats: [...stats.matchAll(/\[\d+\]="(.*)"/g)].map(([, line]) => line!)
  }
}

it('gives the Abyssal Lich the points Path of Building gives it, in every tree', () => {
  const versions = readdirSync(DATA).filter((name) => /^\d+_\d+$/.test(name))
  expect(versions.length).toBeGreaterThan(5)
  for (const version of versions) {
    const lua = readFileSync(path.join(DATA, version, 'tree.lua'), 'utf8').replaceAll('\r\n', '\n')
    const tree = JSON.parse(
      readFileSync(path.join(RESOURCES, `poe2-trees/${version}.json`), 'utf8')
    ) as Poe2CompactTree
    const own = treeFor(tree, ABYSSAL_LICH)
    expect(hasAbyssalLich(tree), version).toBe(lua.includes('internalId="Witch3b"'))
    const variants = lua.split(/\n\t\t(?=\[\d+\]=\{\n)/).flatMap((block) => {
      const id = Number(block.match(/^\[(\d+)\]/)?.[1])
      const variant = block.split('\n\t\t\t\t["Abyssal Lich"]={')[1]?.split('\n\t\t\t\t}')[0]
      const said = variant && saidAt(variant, 5)
      const base = said && saidAt(block, 3)
      return said && base && said.name && JSON.stringify(said) !== JSON.stringify(base)
        ? [{ id, ...said }]
        : []
    })
    expect(variants.length, version).toBe(hasAbyssalLich(tree) ? 6 : 0)
    for (const { id, name, stats } of variants) {
      expect(own.nodes[id], `${version} ${id}`).toMatchObject({ name, stats })
      expect(differsByLich(id)).toBe(true)
    }
  }
})
