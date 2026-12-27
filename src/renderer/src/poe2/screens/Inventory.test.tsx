// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { stageKey, useCalculated } from '../build/calculated'
import { useBuild } from '../build/current-build'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Inventory } from './Inventory'

const SELECTION = { itemSetId: '1', weaponSet: 1, skillSetId: '1', treeIndex: 1 } as const
const piece = (name: string, lines: readonly string[] = []) => ({
  id: name,
  name,
  base: name,
  rarity: 'NORMAL',
  lines,
  runeLines: [],
  enchantLines: [],
  implicitLines: [],
  explicitLines: [],
  runes: []
})
const SLOTS = {
  Belt: piece('Rawhide Belt', ['Has 2 Charm Slots']),
  'Charm 1': piece('Ruby Charm'),
  'Charm 2': piece('Sapphire Charm'),
  'Charm 3': piece('Topaz Charm')
}

let root: Root
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  usePoe2Preferences.setState({ character: 'build' })
  document.body.innerHTML = '<div class="poe2"></div>'
  root = createRoot(document.body.firstElementChild!)
})
afterEach(() => {
  act(() => root.unmount())
  vi.unstubAllGlobals()
})

async function belt(
  language: 'pt' | 'en',
  limit: number | null,
  nodes: readonly number[]
): Promise<string> {
  usePoe2Preferences.setState({ language })
  const build = {
    source: { kind: 'code' },
    sets: { items: [{ id: '1', slots: SLOTS }], trees: [{ nodes }], skills: [], activeTreeIndex: 1 }
  }
  useBuild.setState({ build, told: { key: 'mine' }, selection: SELECTION } as never)
  useCalculated.setState({ of: stageKey('mine', SELECTION), stats: {} as never, working: false })
  const checkUp = vi.fn(async () =>
    limit === null
      ? { status: 'unavailable' }
      : { status: 'calculated', values: { facts: { charms: { worn: 3, limit } }, findings: [] } }
  )
  Object.assign(window, { api: { poe2Engine: { checkUp } } })
  await act(async () => root.render(<Inventory />))
  return document.querySelector('.flask-belt')?.textContent ?? ''
}

it.each(['pt', 'en'] as const)(
  'in %s, shows the charms the engine says that fit',
  async (language) => {
    const all = await belt(language, 3, [22820])
    expect(all).toContain('Topaz Charm')
    expect(all).not.toMatch(/no cinto|on the belt/)
  }
)

it.each([
  ['pt', [22820], 'Mais 1 na build, sem espaço no cinto.'],
  ['en', [22820], '1 more in the build, with no room on the belt.'],
  ['pt', [], 'Talvez não caiba no cinto'],
  ['en', [], 'It may not fit on the belt']
] as const)('in %s, with the points %j marked, says "%s"', async (language, nodes, says) => {
  const two = await belt(language, 2, nodes)
  expect(two).not.toContain('Topaz Charm')
  expect(two).toContain(says)
})

it('does not say that room is missing while the engine has not told', async () => {
  const unknown = await belt('en', null, [22820])
  expect(unknown).toContain('Topaz Charm')
  expect(unknown).not.toContain('on the belt')
})
